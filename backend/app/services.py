import asyncio
import json
import re
from collections import defaultdict
from datetime import date, datetime, timedelta

from sqlalchemy import and_, func, select
from sqlalchemy.orm import aliased, selectinload

from . import srs
from .config import settings
from .db import AsyncSession, Card, Deck, Note, ReviewLog, User, utcnow

INBOX_TITLE = "📥 Входящие"

# One writer per user at a time (single process): stops double taps / parallel bot messages from
# inserting the same phrase twice or rating one card twice. Take it BEFORE any write in the request,
# otherwise an open SQLite write transaction and this lock can wait on each other.
_user_locks: defaultdict[int, asyncio.Lock] = defaultdict(asyncio.Lock)


def user_lock(user_id: int) -> asyncio.Lock:
    return _user_locks[user_id]


def local_day_start(user: User, now: datetime | None = None) -> datetime:
    """Start of the user's current local day, in UTC."""
    now = now or utcnow()
    offset = timedelta(minutes=user.utc_offset_minutes)
    local = now + offset
    start_local = local.replace(hour=0, minute=0, second=0, microsecond=0)
    return start_local - offset


def local_date(user: User, dt: datetime) -> date:
    return (dt + timedelta(minutes=user.utc_offset_minutes)).date()


def norm_phrase(text: str) -> str:
    t = text.lower().replace("’", "'").replace("‘", "'")
    t = re.sub(r"[^\w' ]+", " ", t)
    return " ".join(t.split())


async def user_phrases(session: AsyncSession, user: User, limit: int = 400) -> list[str]:
    """The user's English phrases across all decks, newest first."""
    rows = await session.scalars(
        select(Note.en).join(Deck).where(Deck.user_id == user.id).order_by(Note.id.desc()).limit(limit)
    )
    return list(rows)


async def add_notes(session: AsyncSession, user: User, deck: Deck, notes: list[dict]) -> list[Note]:
    """Adds notes, silently skipping phrases the user already has in any deck."""
    existing = set(
        await session.scalars(select(Note.en).join(Deck).where(Deck.user_id == user.id))
    )
    seen = {norm_phrase(e) for e in existing}
    created = []
    for n in notes:
        key = norm_phrase(n["en"])
        if not key or key in seen:
            continue
        seen.add(key)
        note = Note(
            deck_id=deck.id,
            en=n["en"].strip(),
            ru=n["ru"].strip(),
            example_en=(n.get("example_en") or "").strip(),
            example_ru=(n.get("example_ru") or "").strip(),
            tip=(n.get("tip") or "").strip(),
        )
        session.add(note)
        await session.flush()
        session.add(srs.new_card(note.id, user.id, "recog"))
        session.add(srs.new_card(note.id, user.id, "prod"))
        created.append(note)
    await session.commit()
    return created


async def practice_candidates(session: AsyncSession, user: User, deck_id: int | None, limit: int = 40) -> list[str]:
    """Phrases for a speaking task: ones already met in reviews first (most recently introduced first),
    then not-yet-studied ones from the deck, so the task practises what is being learned right now."""
    q = (
        select(Note.en, func.max(Card.first_reviewed_at))
        .join(Deck, Deck.id == Note.deck_id)
        .join(Card, Card.note_id == Note.id)
        .where(Deck.user_id == user.id)
        .group_by(Note.id)
    )
    if deck_id:
        q = q.where(Note.deck_id == deck_id)
    rows = (await session.execute(q)).all()
    seen = sorted((r for r in rows if r[1] is not None), key=lambda r: r[1], reverse=True)
    unseen = [r for r in rows if r[1] is None] if deck_id else []
    return [r[0] for r in seen + unseen][:limit]


async def inbox_deck(session: AsyncSession, user: User) -> Deck:
    deck = await session.scalar(
        select(Deck).where(Deck.user_id == user.id, Deck.title == INBOX_TITLE)
    )
    if deck is None:
        deck = Deck(user_id=user.id, title=INBOX_TITLE, topic="Фразы, которые я сохранил сам")
        session.add(deck)
        await session.flush()
    return deck


async def add_to_inbox(session: AsyncSession, user: User, note: dict) -> tuple[Deck, list[Note]]:
    async with user_lock(user.id):
        deck = await inbox_deck(session, user)
        return deck, await add_notes(session, user, deck, [note])


async def new_introduced_today(session: AsyncSession, user: User) -> int:
    """New phrases started today (recognition cards seen for the first time)."""
    return await session.scalar(
        select(func.count(Card.id)).where(
            Card.user_id == user.id,
            Card.direction == "recog",
            Card.first_reviewed_at >= local_day_start(user),
        )
    ) or 0


def _eligible_new_cards(user: User, day_start: datetime, deck_id: int | None, direction: str):
    """New cards. A production card (RU→EN) unlocks the day after its recognition card was first seen,
    so you meet the phrase passively first and then have to produce it yourself.
    Production cards aren't limited separately: there are never more than yesterday's new phrases."""
    sibling = aliased(Card)
    q = (
        select(Card)
        .join(Note, Note.id == Card.note_id)
        .outerjoin(
            sibling,
            and_(sibling.note_id == Card.note_id, sibling.direction == "recog"),
        )
        .where(Card.user_id == user.id, Card.reps == 0, Card.direction == direction)
    )
    if direction == "prod":
        q = q.where((sibling.reps > 0) & (sibling.first_reviewed_at < day_start))
    if deck_id:
        q = q.where(Note.deck_id == deck_id)
    return q.order_by(Note.id)


QUICK_LIMIT = 15  # "minimum day": a few minutes of the most overdue reviews, no new phrases


async def review_queue(
    session: AsyncSession, user: User, deck_id: int | None, limit: int = 100, quick: bool = False
) -> list[Card]:
    if quick:
        limit = QUICK_LIMIT
    now = utcnow()
    ahead = now + timedelta(minutes=settings.learn_ahead_minutes)
    day_start = local_day_start(user, now)

    base = (
        select(Card)
        .join(Note, Note.id == Card.note_id)
        .options(selectinload(Card.note).selectinload(Note.deck))
        .where(Card.user_id == user.id, Card.reps > 0)
    )
    if deck_id:
        base = base.where(Note.deck_id == deck_id)

    due_now = (await session.scalars(base.where(Card.due <= now).order_by(Card.due).limit(limit))).all()

    opts = selectinload(Card.note).selectinload(Note.deck)
    room = 0 if quick else limit - len(due_now)
    new_cards = []
    if room > 0:
        prod = (await session.scalars(_eligible_new_cards(user, day_start, deck_id, "prod").options(opts).limit(room))).all()
        new_cards.extend(prod)
        room -= len(prod)
    new_left = max(settings.new_phrases_per_day - await new_introduced_today(session, user), 0)
    if room > 0 and new_left:
        q = _eligible_new_cards(user, day_start, deck_id, "recog").options(opts)
        new_cards.extend((await session.scalars(q.limit(min(new_left, room)))).all())

    learn_ahead = []
    if not due_now and not new_cards and not quick:
        learn_ahead = (
            await session.scalars(
                base.where(Card.due > now, Card.due <= ahead).order_by(Card.due).limit(limit)
            )
        ).all()

    # Interleave new cards into reviews so a session isn't "all hard, then all new"
    out, step = [], max(len(due_now) // max(len(new_cards), 1), 1)
    ni = 0
    for i, c in enumerate(due_now):
        out.append(c)
        if (i + 1) % step == 0 and ni < len(new_cards):
            out.append(new_cards[ni])
            ni += 1
    out.extend(new_cards[ni:])
    out.extend(learn_ahead)
    return out


async def counts(session: AsyncSession, user: User, deck_id: int | None = None) -> dict:
    now = utcnow()
    day_start = local_day_start(user, now)
    q = select(func.count(Card.id)).join(Note, Note.id == Card.note_id).where(Card.user_id == user.id)
    if deck_id:
        q = q.where(Note.deck_id == deck_id)
    # cards in learning steps due within the learn-ahead window count as due: they're in the queue
    ahead = now + timedelta(minutes=settings.learn_ahead_minutes)
    due = await session.scalar(q.where(Card.reps > 0, Card.due <= ahead)) or 0

    async def count_new(direction: str) -> int:
        sub = _eligible_new_cards(user, day_start, deck_id, direction).subquery()
        return await session.scalar(select(func.count()).select_from(sub)) or 0

    new_prod = await count_new("prod")
    new_recog = await count_new("recog")
    new_left = max(settings.new_phrases_per_day - await new_introduced_today(session, user), 0)
    return {"due": due, "new": new_prod + min(new_recog, new_left), "new_total": new_prod + new_recog}


async def stats(session: AsyncSession, user: User) -> dict:
    now = utcnow()
    since = now - timedelta(days=400)
    rows = (
        await session.execute(
            select(ReviewLog.reviewed_at, ReviewLog.rating).where(
                ReviewLog.user_id == user.id, ReviewLog.reviewed_at >= since
            )
        )
    ).all()
    days = {local_date(user, r[0]) for r in rows}
    today = local_date(user, now)
    streak, rest_used = streak_with_rest_days(days, today)
    day_start = local_day_start(user, now)
    today_rows = [r for r in rows if r[0] >= day_start]
    correct = sum(1 for r in today_rows if r[1] >= 3)

    total_notes = await session.scalar(
        select(func.count(Note.id)).join(Deck).where(Deck.user_id == user.id)
    ) or 0
    # a phrase counts as "learned" when its production card (RU→EN) has FSRS stability >= 21 days
    prod_cards = (
        await session.scalars(select(Card).where(Card.user_id == user.id, Card.direction == "prod", Card.reps > 0))
    ).all()
    learned = sum(1 for c in prod_cards if (json.loads(c.fsrs_json).get("stability") or 0) >= 21)
    return {
        "streak": streak,
        "reviewed_today": len(today_rows),
        "accuracy_today": round(100 * correct / len(today_rows)) if today_rows else None,
        "total_phrases": total_notes,
        "learned_phrases": learned,
        "studied_today": today in days,
        "active_days": len(days),
        "rest_days_left": max(REST_DAYS_PER_WEEK - rest_used.get(today.isocalendar()[:2], 0), 0),
    }


REST_DAYS_PER_WEEK = 2


def streak_with_rest_days(days: set[date], today: date) -> tuple[int, dict]:
    """Streak of study days where up to REST_DAYS_PER_WEEK missed days per calendar week don't break it
    (they don't add to it either). A single missed day shouldn't wipe out weeks of work: habit research
    finds one miss doesn't hurt the habit, but a broken streak makes people quit."""
    if not days:
        return 0, {}
    first = min(days)
    streak, used = 0, defaultdict(int)
    d = today if today in days else today - timedelta(days=1)
    while d >= first:
        if d in days:
            streak += 1
        else:
            week = d.isocalendar()[:2]
            if used[week] >= REST_DAYS_PER_WEEK:
                break
            used[week] += 1
        d -= timedelta(days=1)
    return streak, used


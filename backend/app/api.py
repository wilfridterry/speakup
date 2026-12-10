from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
import json
from datetime import timedelta
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from . import ai, analytics, drafts, limits, services, speech, srs, tts
from .config import settings
from .auth import current_user
from .db import AsyncSession, Card, Deck, Note, ReviewLog, User, get_session, utcnow

router = APIRouter(prefix="/api")

LEVELS = {"A1", "A2", "B1", "B2", "C1", "C2"}


# ---------- schemas ----------


def Text(max_len: int, min_len: int = 0):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_len, max_length=max_len)]


class NoteIn(BaseModel):
    en: Text(300, 1)
    ru: Text(300, 1)
    example_en: Text(400) = ""
    example_ru: Text(500) = ""
    tip: Text(300) = ""


class SettingsIn(BaseModel):
    level: str | None = None
    reminder_hour: int | None = Field(default=None, ge=-1, le=23)  # -1 = off
    utc_offset_minutes: int | None = Field(default=None, ge=-720, le=840)


class GenerateIn(BaseModel):
    topic: str = Field(min_length=2, max_length=500)
    count: int = Field(default=30, ge=3, le=40)
    level: str | None = None


class DeckIn(BaseModel):
    title: Text(200, 1)
    topic: Text(500) = ""
    notes: list[NoteIn] = Field(default=[], max_length=100)


class NotesIn(BaseModel):
    notes: list[NoteIn] = Field(max_length=100)


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=4)
    duration_ms: int | None = Field(default=None, ge=0, le=3_600_000)
    reps: int | None = None  # what the client saw; a mismatch means this answer was already counted


class ChatMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(max_length=2000)


class ScenarioIn(BaseModel):
    title_ru: Text(400) = ""
    situation_ru: Text(400) = ""
    goal_ru: Text(400) = ""
    ai_role: Text(400) = ""
    target_phrases: list[Text(300)] = Field(default=[], max_length=10)
    opening_line: Text(400) = ""


class PracticeIn(BaseModel):
    deck_id: int | None = None
    topic: str | None = Field(default=None, max_length=500)
    history: list[ChatMessage] = Field(default=[], max_length=400)  # only the last 30 are used
    scenario: ScenarioIn | None = None
    strictness: str = Field(default="normal", pattern="^(gentle|normal|strict)$")
    retry: bool = False  # the last message is a second attempt after a hint


class ScenarioRequest(BaseModel):
    deck_id: int | None = None
    topic: str | None = Field(default=None, max_length=500)
    avoid_titles: list[Text(400)] = Field(default=[], max_length=10)


class FromTextIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)


def note_out(n: Note) -> dict:
    return {
        "id": n.id,
        "en": n.en,
        "ru": n.ru,
        "example_en": n.example_en,
        "example_ru": n.example_ru,
        "tip": n.tip,
    }


async def own_deck(session: AsyncSession, user: User, deck_id: int) -> Deck:
    deck = await session.get(Deck, deck_id, options=[selectinload(Deck.notes).selectinload(Note.cards)])
    if deck is None or deck.user_id != user.id:
        raise HTTPException(404, "deck not found")
    return deck


def ai_call_error(e: ai.AIError) -> HTTPException:
    return HTTPException(502, str(e))


async def before_slow_call(session: AsyncSession, user: User, kind: str) -> None:
    """Check the daily cap and give the DB connection back to the pool while we wait on Claude/Whisper."""
    try:
        limits.hit(kind, user.id)
    except limits.LimitExceeded:
        raise HTTPException(429, "дневной лимит исчерпан, продолжим завтра")
    await session.commit()


# ---------- me ----------


@router.get("/me")
async def me(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return {
        "id": user.id,
        "first_name": user.first_name,
        "level": user.level,
        "reminder_hour": user.reminder_hour,
        "utc_offset_minutes": user.utc_offset_minutes,
        "counts": await services.counts(session, user),
        "stats": await services.stats(session, user),
    }


@router.patch("/me")
async def update_me(
    body: SettingsIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    if body.level is not None:
        if body.level not in LEVELS:
            raise HTTPException(400, "bad level")
        user.level = body.level
    if body.reminder_hour is not None:
        user.reminder_hour = None if body.reminder_hour < 0 else body.reminder_hour
    if body.utc_offset_minutes is not None:
        user.utc_offset_minutes = body.utc_offset_minutes
    await session.commit()
    return {"ok": True}


# ---------- decks ----------


@router.get("/decks")
async def list_decks(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    decks = (
        await session.scalars(
            select(Deck)
            .where(Deck.user_id == user.id)
            .options(selectinload(Deck.notes))
            .order_by(Deck.created_at.desc())
        )
    ).all()
    out = []
    for d in decks:
        c = await services.counts(session, user, d.id)
        out.append({"id": d.id, "title": d.title, "topic": d.topic, "size": len(d.notes), **c})
    return out


@router.post("/decks/generate")
async def generate(body: GenerateIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    current = drafts.get(user.id)
    if current and current.status == "running":
        return drafts.state(current)
    avoid = await services.user_phrases(session, user)
    await before_slow_call(session, user, "ai")
    topic, level, count = body.topic.strip(), body.level or user.level, body.count
    draft = drafts.start(user.id, topic, count, lambda: ai.generate_deck(topic, level, count, avoid=avoid))
    return drafts.state(draft)


@router.get("/decks/draft")
async def get_draft(user: User = Depends(current_user)):
    return drafts.state(drafts.get(user.id))


@router.delete("/decks/draft")
async def delete_draft(user: User = Depends(current_user)):
    return {"ok": drafts.discard(user.id)}


@router.post("/decks")
async def create_deck(body: DeckIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    async with services.user_lock(user.id):
        deck = Deck(user_id=user.id, title=body.title, topic=body.topic)
        session.add(deck)
        await session.flush()
        added = await services.add_notes(session, user, deck, [n.model_dump() for n in body.notes])
    current = drafts.get(user.id)
    if current and current.status != "running":
        drafts.discard(user.id)
    return {"id": deck.id, "added": len(added), "skipped_duplicates": len(body.notes) - len(added)}


@router.get("/decks/{deck_id}")
async def get_deck(deck_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    deck = await own_deck(session, user, deck_id)
    now = utcnow()
    notes = []
    for n in deck.notes:
        cards = {c.direction: c for c in n.cards}
        progress = {}
        for direction, c in cards.items():
            r = srs.retrievability(c, now)
            progress[direction] = None if r is None else round(r * 100)
        notes.append({**note_out(n), "progress": progress})
    return {
        "id": deck.id,
        "title": deck.title,
        "topic": deck.topic,
        "notes": notes,
        **await services.counts(session, user, deck.id),
    }


@router.delete("/decks/{deck_id}")
async def delete_deck(deck_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    deck = await own_deck(session, user, deck_id)
    await session.delete(deck)
    await session.commit()
    return {"ok": True}


@router.post("/decks/{deck_id}/notes")
async def add_notes(
    deck_id: int, body: NotesIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    deck = await own_deck(session, user, deck_id)
    async with services.user_lock(user.id):
        notes = await services.add_notes(session, user, deck, [n.model_dump() for n in body.notes])
    return {"added": len(notes), "skipped_duplicates": len(body.notes) - len(notes)}


@router.post("/decks/{deck_id}/generate-more")
async def generate_more(
    deck_id: int,
    count: int = 10,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
):
    deck = await own_deck(session, user, deck_id)
    topic, existing = deck.topic or deck.title, [n.en for n in reversed(deck.notes)]
    existing += await services.user_phrases(session, user)
    await before_slow_call(session, user, "ai")
    try:
        gen = await ai.generate_deck(
            topic,
            user.level,
            max(3, min(count, 40)),
            avoid=existing,
        )
    except ai.AIError as e:
        raise ai_call_error(e)
    return gen.model_dump()


@router.put("/notes/{note_id}")
async def update_note(
    note_id: int, body: NoteIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    note = await session.get(Note, note_id, options=[selectinload(Note.deck)])
    if note is None or note.deck.user_id != user.id:
        raise HTTPException(404)
    for k, v in body.model_dump().items():
        setattr(note, k, v)
    await session.commit()
    return note_out(note)


@router.delete("/notes/{note_id}")
async def delete_note(note_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    note = await session.get(Note, note_id, options=[selectinload(Note.deck)])
    if note is None or note.deck.user_id != user.id:
        raise HTTPException(404)
    await session.delete(note)
    await session.commit()
    return {"ok": True}


@router.post("/cards/from-text")
async def from_text(body: FromTextIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    await before_slow_call(session, user, "ai")
    try:
        gen = await ai.card_from_text(body.text, user.level)
    except ai.AIError as e:
        raise ai_call_error(e)
    deck, added = await services.add_to_inbox(session, user, gen.model_dump())
    return {"deck_id": deck.id, "note": gen.model_dump(), "duplicate": not added}


# ---------- review ----------


def queue_item(c: Card, now) -> dict:
    return {
        "card_id": c.id,
        "direction": c.direction,
        "is_new": c.reps == 0,
        "reps": c.reps,
        "deck_title": c.note.deck.title,
        "note": note_out(c.note),
        "intervals": srs.preview_intervals(c, now),
    }


@router.get("/review/queue")
async def queue(
    deck_id: int | None = None,
    quick: bool = False,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
):
    now = utcnow()
    cards = await services.review_queue(session, user, deck_id, quick=quick)
    return [queue_item(c, now) for c in cards]


@router.post("/review/{card_id}")
async def answer(
    card_id: int, body: ReviewIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    async with services.user_lock(user.id):
        card = await session.get(Card, card_id, options=[selectinload(Card.note).selectinload(Note.deck)])
        if card is None or card.user_id != user.id:
            raise HTTPException(404)
        if body.reps is not None and body.reps != card.reps:
            # a retried/duplicated request: the answer is already counted, don't move FSRS twice
            return {"due": card.due.isoformat(), "duplicate": True, "again": None}
        snap = analytics.review_snapshot(card)
        srs.review(card, body.rating)
        analytics.log(session, user.id, "review", rating=body.rating, **snap)
        session.add(ReviewLog(card_id=card.id, user_id=user.id, rating=body.rating, duration_ms=body.duration_ms))
        await session.commit()
        now = utcnow()
        # still in learning steps (due within minutes): the client puts it back a few cards later
        soon = card.due <= now + timedelta(minutes=settings.learn_ahead_minutes)
        return {"due": card.due.isoformat(), "again": queue_item(card, now) if soon else None}


# ---------- practice ----------


async def practice_topic(session: AsyncSession, user: User, deck_id: int | None, topic: str | None):
    if deck_id:
        deck = await own_deck(session, user, deck_id)
        return deck.topic or deck.title, [n.en for n in deck.notes]
    return topic or "Free everyday conversation", []


@router.post("/practice")
async def practice(body: PracticeIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    topic, phrases = await practice_topic(session, user, body.deck_id, body.topic)
    scenario = body.scenario.model_dump() if body.scenario else None
    if scenario and scenario["target_phrases"]:
        phrases = scenario["target_phrases"]  # a role-play focuses on its few phrases
    await before_slow_call(session, user, "ai")
    try:
        turn = await ai.tutor_turn(
            topic,
            user.level,
            phrases,
            [m.model_dump() for m in body.history],
            scenario=scenario,
            strictness=body.strictness,
            retry=body.retry,
        )
    except ai.AIError as e:
        raise ai_call_error(e)
    last = body.history[-1] if body.history else None
    if last is not None and last.role == "user":
        await analytics.log_now(
            session,
            user.id,
            "chat_turn",
            words=len(last.content.split()),
            corrections=len(turn.corrections),
            cats=[c.category for c in turn.corrections],
            hint=bool(turn.hint_ru),
            retry=body.retry,
            used=len(turn.used_target_phrases),
            scenario=bool(scenario),
        )
    return turn.model_dump()


@router.post("/practice/scenario")
async def practice_scenario(
    body: ScenarioRequest, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    topic, _ = await practice_topic(session, user, body.deck_id, body.topic)
    candidates = await services.practice_candidates(session, user, body.deck_id)
    await before_slow_call(session, user, "ai")
    try:
        sc = await ai.make_scenario(topic, user.level, candidates, body.avoid_titles)
    except ai.AIError as e:
        raise ai_call_error(e)
    return sc.model_dump()


@router.post("/practice/summary")
async def practice_summary(
    body: PracticeIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    if not any(m.role == "user" for m in body.history):
        raise HTTPException(400, "в разговоре ещё нет твоих сообщений")
    topic, phrases = await practice_topic(session, user, body.deck_id, body.topic)
    scenario = body.scenario.model_dump() if body.scenario else None
    if scenario and scenario["target_phrases"]:
        phrases = scenario["target_phrases"]
    await before_slow_call(session, user, "ai")
    try:
        summary = await ai.session_summary(
            topic, user.level, phrases, [m.model_dump() for m in body.history], scenario
        )
    except ai.AIError as e:
        raise ai_call_error(e)
    await analytics.log_now(
        session,
        user.id,
        "chat_session",
        goal=summary.goal_achieved if scenario else None,
        turns=sum(1 for m in body.history if m.role == "user"),
        used=len(summary.used_phrases),
        missed=len(summary.missed_phrases),
        cats=[c.category for c in summary.mistakes],
    )
    return summary.model_dump()


# ---------- audio ----------


@router.get("/tts")
async def speak(
    text: str,
    slow: bool = False,
    voice: str = "us",
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
):
    if not text or len(text) > 500 or voice not in tts.VOICES:
        raise HTTPException(400)
    await session.commit()
    try:
        audio = await tts.synthesize(text, voice, slow)
    except Exception:
        raise HTTPException(502, "tts unavailable")
    return Response(audio, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=604800"})


# ---------- speech ----------

MAX_AUDIO_BYTES = 2 * 1024 * 1024


async def read_audio(audio: UploadFile) -> bytes:
    if not settings.speech_enabled:
        raise HTTPException(503, "speech recognition is disabled")
    data = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "recording too long")
    if len(data) < 500:
        raise HTTPException(400, "recording is empty")
    return data


async def recognize(data: bytes) -> list[speech.Word]:
    try:
        return await speech.transcribe(data)
    except speech.TooLong:
        raise HTTPException(413, "запись длиннее минуты")
    except Exception:
        raise HTTPException(422, "не удалось распознать запись")


@router.post("/speech/check")
async def speech_check(
    audio: UploadFile = File(...),
    card_id: int | None = Form(default=None),
    text: str | None = Form(default=None),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
):
    """Compare what the user said with the card's English phrase (or arbitrary `text`)."""
    if card_id is not None:
        card = await session.get(Card, card_id, options=[selectinload(Card.note)])
        if card is None or card.user_id != user.id:
            raise HTTPException(404)
        expected = card.note.en
    elif text:
        expected = text[:400]
    else:
        raise HTTPException(400, "card_id or text required")
    data = await read_audio(audio)
    direction = card.direction if card_id is not None else "free"
    await before_slow_call(session, user, "speech")
    words = await recognize(data)
    result = speech.compare(expected, words).as_dict()
    await analytics.log_now(session, user.id, "speech", score=result["score"], dir=direction)
    return result


@router.post("/speech/transcribe")
async def speech_transcribe(
    audio: UploadFile = File(...),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
):
    data = await read_audio(audio)
    await before_slow_call(session, user, "speech")
    words = await recognize(data)
    return {"text": " ".join(w.text for w in words).strip()}


MAX_PHRASES_JSON = 4000


@router.post("/speech/fluency")
async def speech_fluency(
    audio: UploadFile = File(...),
    phrases: str = Form(default="[]"),
    round: int = Form(default=0, ge=0, le=10),
    seconds: int = Form(default=60, ge=1, le=120),
    session_id: str = Form(default="", max_length=40),
    topic: str = Form(default="", max_length=200),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
):
    """A timed monologue: speech rate, pauses, and which target phrases were used."""
    try:
        targets = json.loads(phrases[:MAX_PHRASES_JSON])
        targets = [str(p)[:300] for p in targets if p][:10] if isinstance(targets, list) else []
    except ValueError:
        targets = []
    data = await read_audio(audio)
    await before_slow_call(session, user, "speech")
    words = await recognize(data)
    result = speech.fluency(words, targets)
    await analytics.log_now(
        session,
        user.id,
        "monologue",
        session=session_id,
        round=round,
        seconds=seconds,
        topic=topic,
        wpm=result["wpm"],
        long_pauses=result["long_pauses"],
        speaking_seconds=result["speaking_seconds"],
        mean_run=result["mean_run"],
        used=len(result["used_phrases"]),
        targets=len(targets),
    )
    return result


@router.get("/practice/monologue")
async def monologue_task(
    deck_id: int | None = None, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    """A topic and 3–4 phrases to work into a 60/45/30 s monologue. No AI needed."""
    if deck_id:
        deck = await own_deck(session, user, deck_id)
        topic = deck.title
    else:
        topic = "Мой день"
    candidates = await services.practice_candidates(session, user, deck_id)
    return {"topic": topic, "phrases": candidates[:4]}


# ---------- analytics ----------


class SoundsIn(BaseModel):
    # contrast id -> [right, total] for one listening session
    results: dict[Text(20, 1), list[int]] = Field(max_length=20)


@router.post("/analytics/sounds")
async def log_sounds(body: SoundsIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    clean = {
        k: [max(0, min(v[0], v[1])), max(0, min(v[1], 200))]
        for k, v in body.results.items()
        if len(v) == 2 and v[1] > 0
    }
    if clean:
        await analytics.log_now(session, user.id, "sounds", results=clean)
    return {"ok": True}


@router.get("/analytics")
async def progress(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await analytics.report(session, user)

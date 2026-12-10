"""Spaced repetition on top of FSRS (the algorithm modern Anki uses)."""

from datetime import datetime, timedelta

import fsrs

from .config import settings
from .db import Card, utcnow

# Three short learning steps: a new phrase is recalled ~3 times on its first day (now, +5 min, +15 min),
# with other cards in between; several early retrievals beat a single one (Nakata 2017).
scheduler = fsrs.Scheduler(
    desired_retention=settings.desired_retention,
    learning_steps=(timedelta(minutes=1), timedelta(minutes=5), timedelta(minutes=15)),
)

RATINGS = {1: fsrs.Rating.Again, 2: fsrs.Rating.Hard, 3: fsrs.Rating.Good, 4: fsrs.Rating.Easy}


def new_card(note_id: int, user_id: int, direction: str, due: datetime | None = None) -> Card:
    fc = fsrs.Card()
    due = due or utcnow()
    fc.due = due
    return Card(
        note_id=note_id,
        user_id=user_id,
        direction=direction,
        fsrs_json=fc.to_json(),
        due=due,
    )


def review(card: Card, rating: int, now: datetime | None = None) -> None:
    now = now or utcnow()
    fc = fsrs.Card.from_json(card.fsrs_json)
    fc, _ = scheduler.review_card(fc, RATINGS[rating], review_datetime=now)
    card.fsrs_json = fc.to_json()
    card.due = fc.due
    card.reps += 1
    if rating == 1 and card.reps > 1:
        card.lapses += 1
    if card.first_reviewed_at is None:
        card.first_reviewed_at = now


def preview_intervals(card: Card, now: datetime | None = None) -> dict[int, str]:
    """What each answer button would schedule — shown on the buttons like in Anki."""
    now = now or utcnow()
    fc = fsrs.Card.from_json(card.fsrs_json)
    out = {}
    for value, rating in RATINGS.items():
        nxt, _ = scheduler.review_card(fc, rating, review_datetime=now)
        out[value] = format_interval(nxt.due - now)
    return out


def format_interval(delta: timedelta) -> str:
    s = max(delta.total_seconds(), 0)
    if s < 3600:
        return f"{max(round(s / 60), 1)} мин"
    if s < 86400:
        return f"{round(s / 3600)} ч"
    days = s / 86400
    if days < 30:
        return f"{round(days)} д"
    if days < 365:
        return f"{days / 30:.1f} мес".replace(".0 ", " ")
    return f"{days / 365:.1f} г".replace(".0 ", " ")


def retrievability(card: Card, now: datetime | None = None) -> float | None:
    if card.reps == 0:
        return None
    fc = fsrs.Card.from_json(card.fsrs_json)
    return scheduler.get_card_retrievability(fc, current_datetime=now or utcnow())

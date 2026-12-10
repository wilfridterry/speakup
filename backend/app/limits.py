"""Per-user daily caps on paid/heavy operations (in memory; resets on restart and at UTC midnight)."""

from collections import defaultdict
from datetime import UTC, datetime

from .config import settings

_counts: dict[tuple[str, int, str], int] = defaultdict(int)


class LimitExceeded(Exception):
    pass


def hit(kind: str, user_id: int) -> None:
    cap = {"ai": settings.ai_calls_per_day, "speech": settings.speech_calls_per_day}[kind]
    today = datetime.now(UTC).date().isoformat()
    for key in [k for k in _counts if k[2] != today]:
        del _counts[key]
    key = (kind, user_id, today)
    if _counts[key] >= cap:
        raise LimitExceeded(kind)
    _counts[key] += 1

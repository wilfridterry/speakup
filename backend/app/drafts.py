import asyncio
import logging
import time
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field

from .ai import AIError, GeneratedDeck

log = logging.getLogger(__name__)

OVERHEAD_SECONDS = 12.0
DEFAULT_PACE = 1.6
KEEP_SECONDS = 24 * 3600


@dataclass
class Draft:
    id: str
    user_id: int
    topic: str
    count: int
    started: float
    expected: float
    status: str = "running"
    finished: float | None = None
    title: str = ""
    notes: list[dict] = field(default_factory=list)
    error: str = ""
    task: asyncio.Task | None = None


_drafts: dict[int, Draft] = {}
_pace = {"value": DEFAULT_PACE}


def expected_seconds(count: int) -> float:
    return OVERHEAD_SECONDS + _pace["value"] * count


def learn_pace(count: int, seconds: float) -> None:
    if count <= 0 or seconds <= OVERHEAD_SECONDS:
        return
    observed = (seconds - OVERHEAD_SECONDS) / count
    _pace["value"] = round(0.7 * _pace["value"] + 0.3 * observed, 3)


def state(draft: Draft | None, now: float | None = None) -> dict | None:
    if draft is None:
        return None
    now = time.time() if now is None else now
    end = draft.finished if draft.finished is not None else now
    return {
        "id": draft.id,
        "topic": draft.topic,
        "count": draft.count,
        "status": draft.status,
        "elapsed": round(end - draft.started, 1),
        "expected": round(draft.expected, 1),
        "title": draft.title,
        "notes": draft.notes,
        "error": draft.error,
    }


def get(user_id: int, now: float | None = None) -> Draft | None:
    draft = _drafts.get(user_id)
    now = time.time() if now is None else now
    if draft and draft.finished is not None and now - draft.finished > KEEP_SECONDS:
        _drafts.pop(user_id, None)
        return None
    return draft


def discard(user_id: int) -> bool:
    draft = _drafts.pop(user_id, None)
    if draft is None:
        return False
    if draft.task and not draft.task.done():
        draft.task.cancel()
    return True


async def _run(draft: Draft, make: Callable[[], Awaitable[GeneratedDeck]]) -> None:
    try:
        deck = await make()
    except asyncio.CancelledError:
        raise
    except AIError as e:
        draft.status, draft.error = "error", str(e)
    except Exception:
        log.exception("deck draft failed")
        draft.status, draft.error = "error", "что-то пошло не так, попробуй ещё раз"
    else:
        draft.title = deck.title
        draft.notes = [n.model_dump() for n in deck.notes]
        draft.status = "done"
        learn_pace(draft.count, time.time() - draft.started)
    finally:
        draft.finished = time.time()


def start(user_id: int, topic: str, count: int, make: Callable[[], Awaitable[GeneratedDeck]]) -> Draft:
    current = get(user_id)
    if current and current.status == "running":
        return current
    discard(user_id)
    draft = Draft(
        id=uuid.uuid4().hex,
        user_id=user_id,
        topic=topic,
        count=count,
        started=time.time(),
        expected=expected_seconds(count),
    )
    _drafts[user_id] = draft
    draft.task = asyncio.create_task(_run(draft, make))
    return draft

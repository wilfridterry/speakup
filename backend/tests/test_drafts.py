import asyncio

import pytest

from app import drafts
from app.ai import AIError, GeneratedDeck, GeneratedNote


def note(en):
    return GeneratedNote(en=en, ru="перевод", example_en=f"{en}.", example_ru="пример", tip="")


def deck(*phrases):
    return GeneratedDeck(title="☕ Кофе", notes=[note(p) for p in phrases])


@pytest.fixture(autouse=True)
def clean():
    drafts._drafts.clear()
    drafts._pace["value"] = drafts.DEFAULT_PACE
    yield
    drafts._drafts.clear()
    drafts._pace["value"] = drafts.DEFAULT_PACE


def test_expected_grows_with_count():
    assert drafts.expected_seconds(30) > drafts.expected_seconds(10) > drafts.OVERHEAD_SECONDS


def test_learn_pace_moves_towards_observed():
    drafts.learn_pace(10, drafts.OVERHEAD_SECONDS + 50)
    assert drafts.DEFAULT_PACE < drafts._pace["value"] < 5


def test_learn_pace_ignores_nonsense():
    drafts.learn_pace(0, 100)
    drafts.learn_pace(10, 1)
    assert drafts._pace["value"] == drafts.DEFAULT_PACE


def test_state_of_nothing_is_none():
    assert drafts.state(None) is None


async def test_draft_finishes_with_notes():
    async def make():
        return deck("grab a coffee", "for here or to go")

    draft = drafts.start(1, "кофе", 10, make)
    assert drafts.state(draft)["status"] == "running"
    await draft.task
    s = drafts.state(drafts.get(1))
    assert s["status"] == "done"
    assert s["title"] == "☕ Кофе"
    assert [n["en"] for n in s["notes"]] == ["grab a coffee", "for here or to go"]
    assert s["elapsed"] >= 0


async def test_second_start_while_running_returns_same_draft():
    gate = asyncio.Event()

    async def make():
        await gate.wait()
        return deck("a")

    first = drafts.start(1, "кофе", 10, make)
    second = drafts.start(1, "другое", 20, make)
    assert second is first
    gate.set()
    await first.task


async def test_ai_error_is_kept_as_message():
    async def make():
        raise AIError("ИИ устал")

    draft = drafts.start(1, "кофе", 10, make)
    await draft.task
    assert drafts.state(draft)["status"] == "error"
    assert drafts.state(draft)["error"] == "ИИ устал"


async def test_unexpected_error_does_not_leak_details():
    async def make():
        raise RuntimeError("secret stack")

    draft = drafts.start(1, "кофе", 10, make)
    await draft.task
    assert draft.status == "error"
    assert "secret" not in draft.error


async def test_discard_cancels_running_task():
    async def make():
        await asyncio.sleep(60)
        return deck("a")

    draft = drafts.start(1, "кофе", 10, make)
    assert drafts.discard(1) is True
    with pytest.raises(asyncio.CancelledError):
        await draft.task
    assert drafts.get(1) is None
    assert drafts.discard(1) is False


async def test_finished_draft_expires():
    async def make():
        return deck("a")

    draft = drafts.start(1, "кофе", 10, make)
    await draft.task
    assert drafts.get(1, now=draft.finished + drafts.KEEP_SECONDS + 1) is None


async def test_new_start_after_done_replaces_draft():
    async def make():
        return deck("a")

    first = drafts.start(1, "кофе", 10, make)
    await first.task
    second = drafts.start(1, "чай", 10, make)
    assert second is not first
    assert drafts.get(1).topic == "чай"
    await second.task


async def test_users_do_not_share_drafts():
    async def make():
        return deck("a")

    mine = drafts.start(1, "кофе", 10, make)
    await mine.task
    assert drafts.get(2) is None

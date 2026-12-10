import time

import pytest
from fastapi.testclient import TestClient

from app import ai, drafts
from app.main import app
from app.ai import GeneratedDeck, GeneratedNote


def fake_deck(phrases):
    return GeneratedDeck(
        title="☕ Кофе",
        notes=[GeneratedNote(en=p, ru="перевод", example_en=f"{p}.", example_ru="пример", tip="") for p in phrases],
    )


@pytest.fixture
def client(monkeypatch):
    calls = []

    async def generate_deck(topic, level, count, avoid=None):
        calls.append({"topic": topic, "count": count, "avoid": list(avoid or [])})
        return fake_deck(["grab a coffee", "for here or to go"])

    monkeypatch.setattr(ai, "generate_deck", generate_deck)
    drafts._drafts.clear()
    with TestClient(app) as c:
        c.calls = calls
        yield c
    drafts._drafts.clear()


def wait_done(client):
    for _ in range(100):
        d = client.get("/api/decks/draft").json()
        if d and d["status"] != "running":
            return d
        time.sleep(0.02)
    raise AssertionError("draft never finished")


def test_no_draft_by_default(client):
    assert client.get("/api/decks/draft").json() is None


def test_generate_returns_running_draft_then_result(client):
    r = client.post("/api/decks/generate", json={"topic": "  кофе  ", "count": 10})
    assert r.status_code == 200
    assert r.json()["topic"] == "кофе"
    assert r.json()["expected"] > 0
    d = wait_done(client)
    assert d["status"] == "done"
    assert d["title"] == "☕ Кофе"
    assert len(d["notes"]) == 2


def test_draft_survives_leaving_the_screen(client):
    client.post("/api/decks/generate", json={"topic": "кофе", "count": 10})
    wait_done(client)
    assert client.get("/api/decks/draft").json()["status"] == "done"


def test_saving_deck_clears_finished_draft(client):
    client.post("/api/decks/generate", json={"topic": "кофе", "count": 10})
    d = wait_done(client)
    r = client.post("/api/decks", json={"title": d["title"], "topic": d["topic"], "notes": d["notes"]})
    assert r.status_code == 200
    assert r.json()["added"] == 2
    assert client.get("/api/decks/draft").json() is None


def test_delete_draft(client):
    client.post("/api/decks/generate", json={"topic": "кофе", "count": 10})
    wait_done(client)
    assert client.delete("/api/decks/draft").json() == {"ok": True}
    assert client.get("/api/decks/draft").json() is None
    assert client.delete("/api/decks/draft").json() == {"ok": False}


def test_same_phrases_are_not_saved_twice(client):
    client.post("/api/decks/generate", json={"topic": "кофе", "count": 10})
    d = wait_done(client)
    client.post("/api/decks", json={"title": d["title"], "topic": d["topic"], "notes": d["notes"]})
    client.post("/api/decks/generate", json={"topic": "кофе", "count": 10})
    assert "grab a coffee" in client.calls[-1]["avoid"]
    d2 = wait_done(client)
    r = client.post("/api/decks", json={"title": d2["title"], "topic": d2["topic"], "notes": d2["notes"]})
    assert r.json()["added"] == 0
    assert r.json()["skipped_duplicates"] == 2


def test_draft_route_does_not_clash_with_deck_id(client):
    assert client.get("/api/decks/draft").status_code == 200
    assert client.get("/api/decks/999999").status_code == 404

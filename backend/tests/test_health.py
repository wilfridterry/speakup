from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


def test_healthz_answers_without_auth():
    client = TestClient(app)
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json() == {"ok": True}


def test_healthz_is_not_swallowed_by_spa():
    client = TestClient(app)
    response = client.get("/healthz")
    assert response.headers["content-type"].startswith("application/json")


def test_api_still_requires_auth(monkeypatch):
    monkeypatch.setattr(settings, "dev_user_id", None)
    client = TestClient(app)
    assert client.get("/api/me").status_code in (401, 403)

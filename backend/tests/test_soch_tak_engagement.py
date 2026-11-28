import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ["DATABASE_URL"] = "sqlite:///./test_sochtak_eng.db"
os.environ["LOCAL_STORAGE_DIR"] = "./test_storage"
os.environ["DEMO_MODE"] = "true"
os.environ["USE_CELERY_WORKER"] = "false"

from app.core.config import get_settings  # noqa: E402
from app.db.session import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services.seed_demo import seed_initial_data  # noqa: E402

get_settings.cache_clear()


@pytest.fixture(scope="module")
def client():
    db_path = Path("test_sochtak_eng.db")
    if db_path.exists():
        db_path.unlink()

    engine = create_engine("sqlite:///./test_sochtak_eng.db", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    seed_initial_data(db)
    db.close()

    def override_get_db():
        s = TestingSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    engine.dispose()
    if db_path.exists():
        try:
            db_path.unlink()
        except PermissionError:
            pass


def _login(client: TestClient, ident: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email_or_username": ident, "password": password})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_soch_tak_branding_live_tv_search_and_engagement(client: TestClient):
    user_headers = _login(client, "user@fnn24x7.local", "User1234!")
    editor_headers = _login(client, "editor@fnn24x7.local", "Editor1234!")

    home = client.get("/api/public/homepage").json()
    assert "SOCH TAK" in home["channel_name"]
    assert len(home["polls"]) >= 1
    assert len(home["published_reports"]) >= 1

    story_id = home["published_reports"][0]["id"]

    # Real view tracking
    r1 = client.get(f"/api/public/reports/{story_id}").json()
    r2 = client.get(f"/api/public/reports/{story_id}").json()
    assert r2["view_count"] >= r1["view_count"] + 1

    # Reactions, bookmarks, comments
    react = client.post(
        f"/api/engagement/stories/{story_id}/react",
        headers=user_headers,
        json={"reaction_type": "funny"},
    )
    assert react.status_code == 200
    assert react.json()["reactions"]["funny"] == 1

    bm = client.post(f"/api/engagement/stories/{story_id}/bookmark", headers=user_headers)
    assert bm.status_code == 200
    assert bm.json()["bookmarked"] is True

    bms = client.get("/api/engagement/bookmarks", headers=user_headers).json()
    assert any(b["id"] == story_id for b in bms)

    cmt = client.post(
        f"/api/engagement/stories/{story_id}/comments",
        headers=user_headers,
        json={"body": "Classic SOCH TAK headline!"},
    )
    assert cmt.status_code == 201
    cid = cmt.json()["id"]

    # Editor can moderate/hide comment
    assert client.delete(f"/api/engagement/comments/{cid}", headers=editor_headers).status_code == 200

    # Poll voting
    poll = home["polls"][0]
    vote = client.post(
        f"/api/engagement/polls/{poll['id']}/vote",
        headers=user_headers,
        json={"option_id": poll["options"][0]["id"]},
    )
    assert vote.status_code == 200
    assert vote.json()["total_votes"] >= poll["total_votes"] + 1

    # Honest Live TV status
    live = client.get("/api/public/live").json()
    assert live["is_live"] is False
    assert live["status_label"] == "Live Broadcast Currently Unavailable"
    assert live["fallback_label"] == "Latest Broadcast"

    # Search covers reports + archive
    search = client.get("/api/public/search?q=Rahul").json()
    assert len(search["reports"]) >= 1
    assert len(search["archive"]) >= 1

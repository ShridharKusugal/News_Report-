import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ["DATABASE_URL"] = "sqlite:///./test_three_step.db"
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
    db_path = Path("test_three_step.db")
    if db_path.exists():
        db_path.unlink()

    engine = create_engine("sqlite:///./test_three_step.db", connect_args={"check_same_thread": False})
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


def test_three_step_instant_publishing_workflow(client: TestClient):
    user_headers = _login(client, "user@fnn24x7.local", "User1234!")
    editor_headers = _login(client, "editor@fnn24x7.local", "Editor1234!")

    # STEP 1 + STEP 2: User submits news -> AI prepares complete package -> status READY_FOR_REVIEW
    submit_res = client.post(
        "/api/stories",
        headers=user_headers,
        json={
            "title": "Kaif Reaches Two Hours Late",
            "friend_display_name": "Mhamad Kaif",
            "incident_description": "Kaif promised his friends that he would reach college at 9:00 AM, but arrived at 11:00 AM saying 'I was just getting ready.'",
            "category_slug": "breaking-news",
            "department": "breaking_news",
            "broadcast_format": "full_bulletin",
            "location_description": "College Gate",
            "media_permission_confirmed": True,
            "comedy_fiction_acknowledged": True,
            "non_defamatory_confirmed": True,
        },
    )
    assert submit_res.status_code == 201
    story = submit_res.json()
    story_id = story["id"]
    assert story["workflow_stage"] == "READY_FOR_REVIEW"
    assert story["timeline"]["current_stage"] == "READY_FOR_REVIEW"
    assert len(story["timeline"]["stages"]) == 3

    sc = story["latest_script"]
    assert sc is not None
    assert sc["headline"]
    assert sc["secondary_headline"]
    assert sc["full_article"]
    assert sc["anchor_1_dialogue"]
    assert sc["anchor_2_dialogue"]
    assert sc["reporter_dialogue"]
    assert sc["newsroom_discussion"]
    assert len(sc["interview_questions"]) >= 3
    assert sc["breaking_ticker"]
    assert len(sc["broadcast_graphics_text"]) >= 3

    # Non-editor cannot publish
    assert client.post(f"/api/stories/{story_id}/approve-and-publish", headers=user_headers).status_code == 403

    # STEP 3: Senior Newsroom Editor clicks APPROVE & PUBLISH -> PUBLISHED immediately without video rendering
    pub_res = client.post(f"/api/stories/{story_id}/approve-and-publish", headers=editor_headers)
    assert pub_res.status_code == 200
    published = pub_res.json()
    assert published["workflow_stage"] == "PUBLISHED"
    assert published["published_by_id"] is not None
    assert "Maya Verma" in (published["published_by_name"] or "")
    assert published["published_at"] is not None

    # Public website immediately exposes the published report
    home = client.get("/api/public/homepage").json()
    assert any(r["id"] == story_id for r in home["published_reports"])

    public_rep = client.get(f"/api/public/reports/{story_id}")
    assert public_rep.status_code == 200
    assert public_rep.json()["workflow_stage"] == "PUBLISHED"

    # Submitter was notified
    notifs = client.get("/api/notifications", headers=user_headers).json()["items"]
    assert any(n["event_type"] == "story_published" for n in notifs)

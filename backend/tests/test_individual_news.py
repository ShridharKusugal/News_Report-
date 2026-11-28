import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

os.environ["DATABASE_URL"] = "sqlite:///./test_individual_fnn.db"
os.environ["LOCAL_STORAGE_DIR"] = "./test_storage"
os.environ["DEMO_MODE"] = "true"
os.environ["USE_CELERY_WORKER"] = "false"

from app.core.config import get_settings  # noqa: E402
from app.db.session import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.individual_news import IndividualNews, Student  # noqa: E402
from app.services.individual_news_generator import STUDENT_DIRECTORY_NAMES  # noqa: E402
from app.services.seed_demo import seed_initial_data  # noqa: E402

get_settings.cache_clear()


@pytest.fixture(scope="module")
def client():
    db_path = Path("test_individual_fnn.db")
    if db_path.exists():
        db_path.unlink()

    engine = create_engine("sqlite:///./test_individual_fnn.db", connect_args={"check_same_thread": False})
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
        yield c, engine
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


def test_56_students_imported_and_unique_reports(client):
    c, engine = client

    # 1. Verify schema has no phone number columns
    inspector = inspect(engine)
    student_cols = {col["name"] for col in inspector.get_columns("students")}
    news_cols = {col["name"] for col in inspector.get_columns("individual_news")}
    assert not any("phone" in col.lower() for col in student_cols)
    assert not any("phone" in col.lower() for col in news_cols)

    # 2. Verify all 56 names imported and 56 independent news records exist
    res = c.get("/api/individual-news?sort=code")
    assert res.status_code == 200
    data = res.json()
    assert data["total_students"] == len(STUDENT_DIRECTORY_NAMES) == 56
    assert data["filtered_count"] == 56

    items = data["items"]
    names = [it["student_name"] for it in items]
    assert set(names) == set(STUDENT_DIRECTORY_NAMES)

    # 3 & 4. Unique headlines, unique articles, ~150-250 words each
    headlines = [it["headline"] for it in items]
    articles = [it["article"] for it in items]
    incidents = [it["incident_description"] for it in items]
    assert len(set(headlines)) == 56
    assert len(set(articles)) == 56
    assert len(set(incidents)) == 56
    for art in articles:
        wc = len(art.split())
        assert 120 <= wc <= 260, f"Unexpected word count {wc}"


def test_individual_search_filter_regenerate_and_production_bridge(client):
    c, _engine = client
    editor_headers = _login(c, "editor@fnn24x7.local", "Editor1234!")

    # Search individually by student name
    search_res = c.get("/api/individual-news?q=Shridhar%20Kusugal")
    assert search_res.status_code == 200
    assert search_res.json()["filtered_count"] == 1
    shridhar_item = search_res.json()["items"][0]
    assert shridhar_item["student_name"] == "Shridhar Kusugal"

    # Snapshot another student's report before regeneration
    other_item = c.get("/api/individual-news?q=Mahesha%20Gouda%20Patil").json()["items"][0]

    # Detail endpoint works
    detail = c.get(f"/api/individual-news/{shridhar_item['id']}")
    assert detail.status_code == 200
    assert detail.json()["news_code"] == shridhar_item["news_code"]

    # Regenerate ONLY Shridhar's story and verify other student is untouched
    regen = c.post(f"/api/individual-news/{shridhar_item['id']}/regenerate", headers=editor_headers)
    assert regen.status_code == 200
    assert regen.json()["headline"] != shridhar_item["headline"]
    assert regen.json()["generation_variant"] == 1

    other_after = c.get(f"/api/individual-news/{other_item['id']}").json()
    assert other_after["headline"] == other_item["headline"]
    assert other_after["article"] == other_item["article"]

    # Connect to existing FNN 24x7 human presenter production workflow
    presenters = c.get("/api/presenters?available_only=true&approved_only=true").json()
    anchor_p = presenters[0]
    reporter_p = presenters[1]

    assign_res = c.post(
        f"/api/individual-news/{shridhar_item['id']}/assign-presenters",
        headers=editor_headers,
        json={
            "anchor_1_presenter_id": anchor_p["id"],
            "reporter_presenter_id": reporter_p["id"],
        },
    )
    assert assign_res.status_code == 200
    assigned = assign_res.json()
    assert assigned["linked_programme_id"] is not None
    assert assigned["production_status"] == "recording"
    assert len(assigned["assignments_summary"]) >= 2

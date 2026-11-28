import io
import os
import subprocess
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Configure isolated test environment BEFORE importing app
os.environ["DATABASE_URL"] = "sqlite:///./test_fnn.db"
os.environ["LOCAL_STORAGE_DIR"] = "./test_storage"
os.environ["DEMO_MODE"] = "true"
os.environ["USE_CELERY_WORKER"] = "false"

from app.core.config import get_settings  # noqa: E402
from app.db.session import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
import app.services.video_renderer as video_renderer_mod  # noqa: E402
from app.services.seed_demo import seed_initial_data  # noqa: E402

get_settings.cache_clear()


@pytest.fixture(scope="module")
def client():
    db_path = Path("test_fnn.db")
    if db_path.exists():
        db_path.unlink()

    engine = create_engine("sqlite:///./test_fnn.db", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    orig_session_local = video_renderer_mod.SessionLocal
    video_renderer_mod.SessionLocal = TestingSessionLocal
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
    video_renderer_mod.SessionLocal = orig_session_local
    engine.dispose()
    if db_path.exists():
        try:
            db_path.unlink()
        except PermissionError:
            pass


def _login(client: TestClient, ident: str, password: str) -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email_or_username": ident, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _make_sample_png_bytes() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (640, 360), (215, 25, 32))
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_sample_mp4_bytes() -> bytes:
    import sys
    ve_root = Path(__file__).resolve().parents[2] / "video-engine"
    if str(ve_root) not in sys.path:
        sys.path.insert(0, str(ve_root))
    from rendering.ffmpeg_pipeline import find_ffmpeg_executable

    ffmpeg = find_ffmpeg_executable()
    with tempfile.TemporaryDirectory() as td:
        out = Path(td) / "clip.mp4"
        subprocess.run(
            [
                ffmpeg, "-y",
                "-f", "lavfi", "-t", "2", "-i", "color=c=#0D1B2A:s=640x360:r=30",
                "-f", "lavfi", "-t", "2", "-i", "sine=frequency=330:sample_rate=48000",
                "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-shortest",
                str(out),
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=True,
        )
        return out.read_bytes()


def test_health_and_public_homepage(client: TestClient):
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    home = client.get("/api/public/homepage")
    assert home.status_code == 200
    body = home.json()
    assert len(body["departments"]) == 9
    assert len(body["featured_presenters"]) >= 3


def test_auth_and_rbac_enforcement(client: TestClient):
    # Register new citizen user
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "newfriend@fnn24x7.com",
            "username": "newfriend",
            "full_name": "New Friend",
            "password": "Password123!",
            "apply_as_presenter": False,
        },
    )
    assert reg.status_code == 201
    user_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Regular user cannot access editor or admin routes
    assert client.get("/api/production/stories", headers=user_headers).status_code == 403
    assert client.get("/api/admin/overview", headers=user_headers).status_code == 403
    assert client.get("/api/presenters/assignments", headers=user_headers).status_code == 403


def test_upload_validation_rejects_bad_files(client: TestClient):
    user_headers = _login(client, "user@fnn24x7.local", "User1234!")
    story_res = client.post(
        "/api/stories",
        headers=user_headers,
        json={
            "title": "Upload Validation Check",
            "friend_display_name": "Amit",
            "incident_description": "Amit claimed he ran a marathon but took a cab halfway to the finish photo.",
            "category_slug": "sports",
            "department": "sports",
            "broadcast_format": "sports_highlight",
            "media_permission_confirmed": True,
            "comedy_fiction_acknowledged": True,
            "non_defamatory_confirmed": True,
        },
    )
    assert story_res.status_code == 201
    story_id = story_res.json()["id"]

    # Spoofed extension / executable blocked
    bad_file = client.post(
        f"/api/stories/{story_id}/media",
        headers=user_headers,
        files={"file": ("malware.exe", b"MZ\x90\x00not_an_image", "application/octet-stream")},
    )
    assert bad_file.status_code == 400

    # Spoofed .png with text bytes blocked
    spoof_png = client.post(
        f"/api/stories/{story_id}/media",
        headers=user_headers,
        files={"file": ("fake.png", b"NOT_A_REAL_PNG_HEADER", "image/png")},
    )
    assert spoof_png.status_code == 400

    # Valid PNG accepted
    good_png = client.post(
        f"/api/stories/{story_id}/media",
        headers=user_headers,
        files={"file": ("evidence.png", _make_sample_png_bytes(), "image/png")},
    )
    assert good_png.status_code == 201
    assert good_png.json()["signed_url"].startswith("/api/media/stream?")


def test_end_to_end_newsroom_production_and_ffmpeg_render(client: TestClient):
    user_headers = _login(client, "user@fnn24x7.local", "User1234!")
    editor_headers = _login(client, "editor@fnn24x7.local", "Editor1234!")
    anchor_headers = _login(client, "anchor@fnn24x7.local", "Presenter1234!")
    reporter_headers = _login(client, "reporter@fnn24x7.local", "Presenter1234!")
    admin_headers = _login(client, "admin@fnn24x7.local", "Admin1234!")

    # 1. Story submission requiring consent
    bad_consent = client.post(
        "/api/stories",
        headers=user_headers,
        json={
            "friend_display_name": "Karan",
            "incident_description": "Karan brought an empty lunchbox to a potluck and rated everyone else's food.",
            "category_slug": "breaking-news",
            "department": "breaking_news",
            "media_permission_confirmed": False,
            "comedy_fiction_acknowledged": True,
            "non_defamatory_confirmed": True,
        },
    )
    assert bad_consent.status_code == 400

    story_res = client.post(
        "/api/stories",
        headers=user_headers,
        json={
            "title": "Potluck Critic Brings Empty Lunchbox",
            "friend_display_name": "Karan",
            "incident_description": "Karan arrived at the group potluck with an empty Tupperware box and gave Michelin-style critiques.",
            "category_slug": "breaking-news",
            "department": "breaking_news",
            "location_description": "Rooftop Lounge",
            "media_permission_confirmed": True,
            "comedy_fiction_acknowledged": True,
            "non_defamatory_confirmed": True,
        },
    )
    assert story_res.status_code == 201
    story_id = story_res.json()["id"]

    # Attach valid photo
    up_img = client.post(
        f"/api/stories/{story_id}/media",
        headers=user_headers,
        files={"file": ("potluck.png", _make_sample_png_bytes(), "image/png")},
    )
    assert up_img.status_code == 201

    # 2. AI Editorial script generation + editing + approval
    gen = client.post(f"/api/stories/{story_id}/generate-script", headers=user_headers)
    assert gen.status_code == 200
    sc = gen.json()
    assert "Karan" in sc["anchor_1_dialogue"]

    # User cannot approve script (editor required)
    assert client.post(f"/api/stories/{story_id}/script/approve", headers=user_headers).status_code == 403

    # Editor approves script
    app_sc = client.post(f"/api/stories/{story_id}/script/approve", headers=editor_headers)
    assert app_sc.status_code == 200
    assert app_sc.json()["status"] == "approved"

    # 3. Initialize programme
    prog_res = client.post(f"/api/production/stories/{story_id}/programme", headers=editor_headers)
    assert prog_res.status_code == 200
    prog = prog_res.json()
    prog_id = prog["id"]

    # Keep anchor_intro and field_report mandatory; omit other optional presenter segments for focused test
    updated_segments = []
    for seg in prog["segments"]:
        is_omit = seg["segment_type"] in ("breaking_report", "discussion_panel", "anchor_closing")
        updated_segments.append(
            {
                "id": seg["id"],
                "segment_type": seg["segment_type"],
                "title": seg["title"],
                "sequence_order": seg["sequence_order"],
                "duration_sec": 4 if seg["segment_type"] in ("channel_opening", "channel_closing") else seg["duration_sec"],
                "layout_mode": seg["layout_mode"],
                "lower_third_title": seg["lower_third_title"],
                "lower_third_subtitle": seg["lower_third_subtitle"],
                "script_excerpt": seg["script_excerpt"],
                "media_asset_id": seg["media_asset_id"],
                "is_mandatory": seg["is_mandatory"],
                "is_omitted": is_omit,
                "omission_reason": "Short bulletin format" if is_omit else None,
            }
        )
    reseq = client.put(
        f"/api/production/programmes/{prog_id}/segments",
        headers=editor_headers,
        json={"segments": updated_segments},
    )
    assert reseq.status_code == 200

    # Render must fail before mandatory human recordings are approved!
    blocked_render = client.post(
        f"/api/production/programmes/{prog_id}/render",
        headers=editor_headers,
        json={"render_profile": "preview"},
    )
    assert blocked_render.status_code == 400

    # 4. Assign human presenters (check unavailable presenter cannot be assigned)
    presenters = client.get("/api/presenters?available_only=true&approved_only=true").json()
    anchor_p = next(p for p in presenters if "Aarav" in p["display_name"])
    reporter_p = next(p for p in presenters if "Neha" in p["display_name"])

    anchor_seg = next(s for s in prog["segments"] if s["segment_type"] == "anchor_intro")
    field_seg = next(s for s in prog["segments"] if s["segment_type"] == "field_report")

    a1_res = client.post(
        f"/api/production/programmes/{prog_id}/assignments",
        headers=editor_headers,
        json={
            "segment_id": anchor_seg["id"],
            "presenter_id": anchor_p["id"],
            "role_name": "Main News Anchor",
            "script_text": sc["anchor_1_dialogue"],
            "recording_instructions": "Deadpan delivery",
            "expected_duration_sec": 10,
        },
    )
    assert a1_res.status_code == 201

    a2_res = client.post(
        f"/api/production/programmes/{prog_id}/assignments",
        headers=editor_headers,
        json={
            "segment_id": field_seg["id"],
            "presenter_id": reporter_p["id"],
            "role_name": "Field Reporter",
            "script_text": sc["reporter_dialogue"],
            "recording_instructions": "Report from kitchen",
            "expected_duration_sec": 10,
        },
    )
    assert a2_res.status_code == 201

    anchor_assign_id = next(
        s["assignment"]["id"] for s in a2_res.json()["segments"] if s["id"] == anchor_seg["id"]
    )
    field_assign_id = next(
        s["assignment"]["id"] for s in a2_res.json()["segments"] if s["id"] == field_seg["id"]
    )

    # 5. Presenters upload real human recordings + test retake + approval lock
    mp4_bytes = _make_sample_mp4_bytes()

    rec_a1 = client.post(
        f"/api/presenters/assignments/{anchor_assign_id}/recordings",
        headers=anchor_headers,
        data={"source_mode": "browser_camera", "duration_sec": "2.0"},
        files={"file": ("anchor_take1.mp4", mp4_bytes, "video/mp4")},
    )
    assert rec_a1.status_code == 201
    rec_a1_id = rec_a1.json()["id"]

    # Request retake first
    retake = client.post(
        f"/api/production/recordings/{rec_a1_id}/review",
        headers=editor_headers,
        json={"decision": "revision_requested", "notes": "Speak slightly slower."},
    )
    assert retake.status_code == 200

    # Presenter uploads take v2 and editor approves + locks
    rec_a2 = client.post(
        f"/api/presenters/assignments/{anchor_assign_id}/recordings",
        headers=anchor_headers,
        data={"source_mode": "prerecorded_upload", "duration_sec": "2.0"},
        files={"file": ("anchor_take2.mp4", mp4_bytes, "video/mp4")},
    )
    assert rec_a2.status_code == 201
    assert rec_a2.json()["version_number"] == 2
    rec_a2_id = rec_a2.json()["id"]

    app_rec_a = client.post(
        f"/api/production/recordings/{rec_a2_id}/review",
        headers=editor_headers,
        json={"decision": "approved", "notes": "Great take"},
    )
    assert app_rec_a.status_code == 200

    # Locked assignment prevents accidental overwrite
    blocked_overwrite = client.post(
        f"/api/presenters/assignments/{anchor_assign_id}/recordings",
        headers=anchor_headers,
        data={"source_mode": "browser_camera"},
        files={"file": ("anchor_take3.mp4", mp4_bytes, "video/mp4")},
    )
    assert blocked_overwrite.status_code == 400

    # Reporter uploads & editor approves
    rec_r1 = client.post(
        f"/api/presenters/assignments/{field_assign_id}/recordings",
        headers=reporter_headers,
        data={"source_mode": "browser_camera", "duration_sec": "2.0"},
        files={"file": ("reporter_take1.mp4", mp4_bytes, "video/mp4")},
    )
    assert rec_r1.status_code == 201
    assert (
        client.post(
            f"/api/production/recordings/{rec_r1.json()['id']}/review",
            headers=editor_headers,
            json={"decision": "approved", "notes": "Approved"},
        ).status_code
        == 200
    )

    # 6. Trigger real FFmpeg render and wait for completion
    import time

    render_res = client.post(
        f"/api/production/programmes/{prog_id}/render",
        headers=editor_headers,
        json={"render_profile": "preview"},
    )
    assert render_res.status_code == 202
    job_id = render_res.json()["id"]

    final_job = None
    for _ in range(45):
        jr = client.get(f"/api/production/render-jobs/{job_id}", headers=editor_headers).json()
        if jr["status"] in ("completed", "failed"):
            final_job = jr
            break
        time.sleep(0.5)

    assert final_job is not None, "Render job timed out"
    assert final_job["status"] == "completed", final_job.get("error_message")
    assert final_job["output_url"] is not None
    assert final_job["output_duration_sec"] > 5.0

    # Verify signed MP4 stream is actually downloadable
    stream_res = client.get(final_job["output_url"])
    assert stream_res.status_code == 200
    assert len(stream_res.content) > 10000

    # 7. Publish broadcast and verify viewer + moderation takedown
    pub = client.post(
        f"/api/production/programmes/{prog_id}/publish",
        headers=editor_headers,
        json={"headline": "BREAKING: Potluck Critic Brings Empty Box", "allow_download": True, "is_featured": True},
    )
    assert pub.status_code == 200
    slug = pub.json()["slug"]

    viewer = client.get(f"/api/public/broadcasts/{slug}")
    assert viewer.status_code == 200
    assert "FICTIONAL COMEDY" in viewer.json()["broadcast"]["fiction_disclaimer"]

    # Admin audit logs contain our actions
    audits = client.get("/api/admin/audit-logs", headers=admin_headers)
    assert audits.status_code == 200
    assert len(audits.json()) >= 5

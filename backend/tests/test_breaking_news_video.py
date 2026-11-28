import io
import math
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import time
import wave

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

os.environ["DATABASE_URL"] = "sqlite:///./test_breaking_news.db"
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
    db_path = Path("test_breaking_news.db")
    if db_path.exists():
        db_path.unlink()

    engine = create_engine("sqlite:///./test_breaking_news.db", connect_args={"check_same_thread": False})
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
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _make_wav_bytes(duration_sec: float = 2.0, freq_hz: float = 320.0) -> bytes:
    sample_rate = 16000
    n_frames = int(sample_rate * duration_sec)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(n_frames):
            env = 0.4 + 0.3 * math.sin(2.0 * math.pi * 2.5 * i / sample_rate)
            sample = int(12000 * env * math.sin(2.0 * math.pi * freq_hz * i / sample_rate))
            frames.extend(struct.pack("<h", sample))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


def _make_mp3_bytes(duration_sec: float = 2.0, freq_hz: float = 290.0) -> bytes:
    ve_root = Path(__file__).resolve().parents[2] / "video-engine"
    if str(ve_root) not in sys.path:
        sys.path.insert(0, str(ve_root))
    from rendering.ffmpeg_pipeline import find_ffmpeg_executable

    ffmpeg = find_ffmpeg_executable(get_settings().FFMPEG_PATH)
    with tempfile.TemporaryDirectory() as td:
        wav_p = Path(td) / "in.wav"
        mp3_p = Path(td) / "out.mp3"
        wav_p.write_bytes(_make_wav_bytes(duration_sec, freq_hz))
        subprocess.run([ffmpeg, "-y", "-i", str(wav_p), "-c:a", "libmp3lame", "-q:a", "4", str(mp3_p)], check=True, capture_output=True)
        return mp3_p.read_bytes()


def _make_png_bytes() -> bytes:
    img = Image.new("RGB", (800, 500), (25, 45, 75))
    draw = ImageDraw.Draw(img)
    draw.rectangle([40, 40, 760, 460], outline=(244, 197, 66), width=6)
    draw.text((80, 220), "SOCH TAK EVIDENCE PHOTO", fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_mp4_bytes(duration_sec: float = 2.0) -> bytes:
    ve_root = Path(__file__).resolve().parents[2] / "video-engine"
    if str(ve_root) not in sys.path:
        sys.path.insert(0, str(ve_root))
    from rendering.ffmpeg_pipeline import find_ffmpeg_executable

    ffmpeg = find_ffmpeg_executable(get_settings().FFMPEG_PATH)
    with tempfile.TemporaryDirectory() as td:
        out = Path(td) / "clip.mp4"
        subprocess.run(
            [
                ffmpeg,
                "-y",
                "-f",
                "lavfi",
                "-i",
                f"color=c=#1D3557:s=640x360:d={duration_sec}:r=24",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(out),
            ],
            check=True,
            capture_output=True,
            timeout=30,
        )
        return out.read_bytes()


def test_real_human_female_anchor_breaking_news_video_flow(client: TestClient):
    user_h = _login(client, "user@fnn24x7.local", "User1234!")
    anchor_h = _login(client, "female_anchor@fnn24x7.local", "Anchor1234!")
    editor_h = _login(client, "editor@fnn24x7.local", "Editor1234!")

    # 1. Submit dedicated Breaking News story in Kannada-English
    sub = client.post(
        "/api/breaking-news/submit",
        headers=user_h,
        json={
            "friend_display_name": "Shridhar Kusugal",
            "title": "Coffee Shop Reunion Turns Into Two-Hour Hostel Debate",
            "incident_description": (
                "Shridhar went out to buy one filter coffee for ten minutes and returned two hours later "
                "claiming he got stuck solving hostel Wi-Fi DNS politics with four friends."
            ),
            "category_slug": "breaking-news",
            "location_description": "Hubballi Campus Gate",
            "preferred_language": "kn-en",
            "urgency_level": "flash",
            "additional_context": "Two eyewitnesses still holding empty teacups.",
            "media_permission_confirmed": True,
            "comedy_fiction_acknowledged": True,
            "non_defamatory_confirmed": True,
        },
    )
    assert sub.status_code == 201, sub.text
    story = sub.json()
    story_id = story["id"]
    assert story["workflow_stage"] == "READY_FOR_REVIEW"
    assert story["breaking_package"]["production_status"] == "VOICE_RECORDING_PENDING"
    assert story["breaking_package"]["has_genuine_human_audio"] is False
    assert len(story["breaking_package"]["voice_segments"]) == 5

    # 2. Upload photo + video evidence
    up_img = client.post(
        f"/api/stories/{story_id}/media",
        headers=user_h,
        files={"file": ("campus_evidence.png", _make_png_bytes(), "image/png")},
        data={"caption": "Campus gate photo", "consent_confirmed": "true"},
    )
    assert up_img.status_code == 201, up_img.text

    up_vid = client.post(
        f"/api/stories/{story_id}/media",
        headers=user_h,
        files={"file": ("campus_clip.mp4", _make_mp4_bytes(1.8), "video/mp4")},
        data={"caption": "Gate clip", "consent_confirmed": "true"},
    )
    assert up_vid.status_code == 201, up_vid.text

    # 3. Verify video assembly is STRICTLY blocked before genuine human voice exists
    blocked = client.post(f"/api/breaking-news/stories/{story_id}/assemble", headers=editor_h)
    assert blocked.status_code == 400
    assert "VOICE RECORDING PENDING" in blocked.json()["detail"]

    # 4. Upload and approve a reusable intro clip in the Female Anchor Voice Library
    lib_up = client.post(
        "/api/breaking-news/voice-library",
        headers=anchor_h,
        files={"file": ("kn_breaking_intro.wav", _make_wav_bytes(1.5, 440.0), "audio/wav")},
        data={
            "title": "Kannada Breaking Bulletin Intro",
            "language": "kn-en",
            "category": "breaking_intro",
            "anchor_name": "Ananya Rao",
        },
    )
    assert lib_up.status_code == 201, lib_up.text
    intro_id = lib_up.json()["id"]

    lib_app = client.put(
        f"/api/breaking-news/voice-library/{intro_id}/approval",
        headers=editor_h,
        json={"approval_status": "approved"},
    )
    assert lib_app.status_code == 200

    attach = client.put(
        f"/api/breaking-news/stories/{story_id}/library-audio",
        headers=editor_h,
        json={"intro_library_audio_id": intro_id, "closing_library_audio_id": None},
    )
    assert attach.status_code == 200

    # 5. Female anchor uploads story-level audio & editor approves -> 720p render still works cleanly
    aud_up = client.post(
        f"/api/breaking-news/stories/{story_id}/audio",
        headers=anchor_h,
        files={"file": ("anchor_shridhar.wav", _make_wav_bytes(3.0, 290.0), "audio/wav")},
        data={"anchor_name": "Ananya Rao"},
    )
    assert aud_up.status_code == 201, aud_up.text

    rev = client.post(
        f"/api/breaking-news/stories/{story_id}/audio/review",
        headers=editor_h,
        json={"decision": "approved", "notes": "Crisp delivery!", "auto_assemble": True},
    )
    assert rev.status_code == 200, rev.text
    assert rev.json()["has_genuine_human_audio"] is True

    final_pkg = None
    for _ in range(90):
        detail = client.get(f"/api/breaking-news/stories/{story_id}", headers=editor_h)
        assert detail.status_code == 200
        bp = detail.json()["breaking_package"]
        assert not bp.get("render_error_message"), f"Render failed: {bp.get('render_error_message')}"
        if bp["production_status"] in {"VIDEO_READY_FOR_REVIEW", "PUBLISHED"}:
            final_pkg = bp
            break
        time.sleep(0.5)

    assert final_pkg is not None
    assert final_pkg["production_status"] == "VIDEO_READY_FOR_REVIEW"
    assert final_pkg["assembled_video_url"]

    pub_btn = client.post(f"/api/stories/{story_id}/approve-and-publish", headers=editor_h)
    assert pub_btn.status_code == 200, pub_btn.text
    assert pub_btn.json()["breaking_package"]["production_status"] == "PUBLISHED"

    pub_after = client.get("/api/breaking-news/public")
    assert pub_after.status_code == 200
    assert any(row["id"] == story_id for row in pub_after.json())


def test_five_segment_studio_voice_bgm_isolation_trim_and_1080p_mp4(client: TestClient):
    user_h = _login(client, "user@fnn24x7.local", "User1234!")
    anchor_h = _login(client, "female_anchor@fnn24x7.local", "Anchor1234!")
    editor_h = _login(client, "editor@fnn24x7.local", "Editor1234!")

    sub = client.post(
        "/api/breaking-news/submit",
        headers=user_h,
        json={
            "friend_display_name": "Vinayak Kittur",
            "title": "Late Night Biryani Mission Caught on Security Canteen CCTV",
            "incident_description": (
                "Vinayak claimed he was studying for embedded systems while sneaking a massive canteen biryani parcel "
                "across three hostel corridors at 1:30 AM."
            ),
            "category_slug": "breaking-news",
            "location_description": "Hostel Corridor Block B",
            "preferred_language": "kn-en",
            "urgency_level": "urgent",
            "media_permission_confirmed": True,
            "comedy_fiction_acknowledged": True,
            "non_defamatory_confirmed": True,
        },
    )
    assert sub.status_code == 201
    story_id = sub.json()["id"]

    # Attach photo + video footage
    assert (
        client.post(
            f"/api/stories/{story_id}/media",
            headers=user_h,
            files={"file": ("evidence.png", _make_png_bytes(), "image/png")},
            data={"caption": "Corridor sighting"},
        ).status_code
        == 201
    )

    # Record Seg 1 (Main Anchor mic), retake it once, and trim start/end
    r1 = client.post(
        f"/api/breaking-news/stories/{story_id}/segments/anchor_intro/audio",
        headers=anchor_h,
        files={"file": ("seg1_take1.wav", _make_wav_bytes(2.2, 340.0), "audio/wav")},
        data={"source_mode": "mic_recording", "voice_role": "Main Female Anchor", "presenter_name": "Ananya Rao"},
    )
    assert r1.status_code == 201
    assert r1.json()["production_status"] == "VOICE_RECORDING_IN_PROGRESS"

    r1_retake = client.post(
        f"/api/breaking-news/stories/{story_id}/segments/anchor_intro/audio",
        headers=anchor_h,
        files={"file": ("seg1_retake.wav", _make_wav_bytes(2.5, 360.0), "audio/wav")},
        data={"source_mode": "mic_recording", "voice_role": "Main Female Anchor", "presenter_name": "Ananya Rao"},
    )
    assert r1_retake.status_code == 201

    trim_upd = client.put(
        f"/api/breaking-news/stories/{story_id}/segments/anchor_intro",
        headers=anchor_h,
        json={"trim_start_sec": 0.2, "trim_end_sec": 2.3, "script_kn": "ನಮಸ್ಕಾರ! ಇಂದಿನ ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ!"},
    )
    assert trim_upd.status_code == 200
    assert trim_upd.json()["trim_start_sec"] == 0.2

    # Upload real MP3 file for Seg 2 (Breaking Incident)
    mp3_bytes = _make_mp3_bytes(2.0, 290.0)
    r2 = client.post(
        f"/api/breaking-news/stories/{story_id}/segments/breaking_incident/audio",
        headers=user_h,
        files={"file": ("incident_voice.mp3", mp3_bytes, "audio/mpeg")},
        data={"source_mode": "uploaded_file", "voice_role": "Main Female Anchor", "presenter_name": "Ananya Rao"},
    )
    assert r2.status_code == 201

    # Upload separate Field Reporter voice + MP4 footage on Seg 3
    r3_voice = client.post(
        f"/api/breaking-news/stories/{story_id}/segments/field_reporter/audio",
        headers=anchor_h,
        files={"file": ("reporter_voice.wav", _make_wav_bytes(2.0, 410.0), "audio/wav")},
        data={"source_mode": "mic_recording", "voice_role": "Field Reporter", "presenter_name": "Kavya Shetty"},
    )
    assert r3_voice.status_code == 201

    r3_foot = client.post(
        f"/api/breaking-news/stories/{story_id}/segments/field_reporter/footage",
        headers=anchor_h,
        files={"file": ("reporter_standup.mp4", _make_mp4_bytes(2.0), "video/mp4")},
    )
    assert r3_foot.status_code == 201

    # Record Seg 4 (SOCH TAK intro) and Seg 5 (Final Voice-over)
    assert (
        client.post(
            f"/api/breaking-news/stories/{story_id}/segments/platform_intro/audio",
            headers=anchor_h,
            files={"file": ("seg4.wav", _make_wav_bytes(1.8, 330.0), "audio/wav")},
            data={"source_mode": "mic_recording", "voice_role": "Main Female Anchor", "presenter_name": "Ananya Rao"},
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/api/breaking-news/stories/{story_id}/segments/final_voiceover/audio",
            headers=anchor_h,
            files={"file": ("seg5.wav", _make_wav_bytes(1.8, 300.0), "audio/wav")},
            data={"source_mode": "mic_recording", "voice_role": "Final Voice-over Artist", "presenter_name": "Ananya Rao"},
        ).status_code
        == 201
    )

    # Verify Deleting/Replacing Seg 2 does NOT disturb Seg 1 or Seg 3
    del_s2 = client.delete(f"/api/breaking-news/stories/{story_id}/segments/breaking_incident/audio", headers=user_h)
    assert del_s2.status_code == 200
    segs_after_del = {s["segment_key"]: s for s in del_s2.json()["voice_segments"]}
    assert segs_after_del["breaking_incident"]["recording_status"] == "pending"
    assert segs_after_del["anchor_intro"]["recording_status"] == "completed"
    assert segs_after_del["field_reporter"]["recording_status"] == "completed"

    # Re-attach MP3 to Seg 2 -> all 5 completed + footage uploaded -> READY_FOR_ASSEMBLY!
    re_s2 = client.post(
        f"/api/breaking-news/stories/{story_id}/segments/breaking_incident/audio",
        headers=user_h,
        files={"file": ("incident_v2.mp3", mp3_bytes, "audio/mpeg")},
        data={"source_mode": "uploaded_file", "voice_role": "Main Female Anchor", "presenter_name": "Ananya Rao"},
    )
    assert re_s2.status_code == 201
    assert re_s2.json()["production_status"] == "READY_FOR_ASSEMBLY"

    # Add Breaking Alert SFX + BGM track (volume strictly attenuated <= 0.32)
    t_alert = client.post(
        f"/api/breaking-news/stories/{story_id}/audio-tracks",
        headers=user_h,
        data={"track_type": "breaking_alert", "volume": "0.22", "start_time_sec": "0.0", "use_preset": "true"},
    )
    assert t_alert.status_code == 201
    t_bgm = client.post(
        f"/api/breaking-news/stories/{story_id}/audio-tracks",
        headers=user_h,
        files={"file": ("bgm_custom.wav", _make_wav_bytes(3.5, 180.0), "audio/wav")},
        data={"track_type": "dramatic_bgm", "title": "Newsroom Bed", "volume": "0.14", "start_time_sec": "2.5"},
    )
    assert t_bgm.status_code == 201
    assert len(t_bgm.json()["audio_tracks"]) == 2

    # Trigger 1920x1080 30 FPS H.264 MP4 assembly
    asm = client.post(
        f"/api/breaking-news/stories/{story_id}/assemble",
        headers=user_h,
        json={"target_resolution": "1920x1080", "target_fps": 30},
    )
    assert asm.status_code == 202, asm.text

    done_pkg = None
    for _ in range(120):
        st_res = client.get(f"/api/breaking-news/stories/{story_id}", headers=user_h)
        assert st_res.status_code == 200
        bp = st_res.json()["breaking_package"]
        assert not bp.get("render_error_message"), f"Render error: {bp.get('render_error_message')}"
        if bp["production_status"] in {"VIDEO_READY_FOR_REVIEW", "PUBLISHED"}:
            done_pkg = bp
            break
        time.sleep(0.5)

    assert done_pkg is not None, "Timed out waiting for 1080p MP4 assembly"
    assert done_pkg["assembled_resolution"] == "1920x1080"
    assert done_pkg["assembled_video_url"]
    assert (done_pkg["assembled_duration_sec"] or 0) >= 12.0

    # Verify reload persistence: all 5 slots + 2 BGM tracks + video URL remain intact
    reloaded = client.get(f"/api/breaking-news/stories/{story_id}", headers=user_h).json()["breaking_package"]
    assert len(reloaded["voice_segments"]) == 5
    assert all(s["recording_status"] == "completed" for s in reloaded["voice_segments"])
    assert len(reloaded["audio_tracks"]) == 2
    assert reloaded["assembled_video_url"] == done_pkg["assembled_video_url"]

    # Download final MP4 check
    dl = client.get(done_pkg["assembled_video_download_url"])
    assert dl.status_code == 200
    assert len(dl.content) > 80_000

    # Publish & verify on public feed
    pub = client.post(f"/api/stories/{story_id}/approve-and-publish", headers=editor_h)
    assert pub.status_code == 200
    assert pub.json()["breaking_package"]["production_status"] == "PUBLISHED"

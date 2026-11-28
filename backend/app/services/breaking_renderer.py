import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.breaking_news import AnchorVoiceLibraryItem, BreakingNewsPackage
from app.models.news import NewsStory
from app.services.notification_service import notify_role, notify_user
from app.services.storage import storage_service

VIDEO_ENGINE_ROOT = Path(__file__).resolve().parents[3] / "video-engine"
if str(VIDEO_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(VIDEO_ENGINE_ROOT))

from rendering.breaking_news_assembler import (  # noqa: E402
    AudioTrackInput,
    BreakingVideoPlan,
    UploadedMediaAsset,
    VoiceSlotInput,
    assemble_breaking_news_video,
)


def execute_breaking_video_render(story_id: str, session_factory=None) -> None:
    factory = session_factory or SessionLocal
    db: Session = factory()
    settings = get_settings()
    try:
        story = (
            db.query(NewsStory)
            .options(
                joinedload(NewsStory.media_items),
                joinedload(NewsStory.scripts),
                joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.voice_segments),
                joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.audio_tracks),
            )
            .filter(NewsStory.id == story_id, NewsStory.is_deleted.is_(False))
            .first()
        )
        if not story or not story.breaking_package:
            return

        pkg: BreakingNewsPackage = story.breaking_package
        completed_segments = [
            s for s in sorted(pkg.voice_segments or [], key=lambda x: x.slot_order)
            if s.recording_status == "completed" and s.active_audio_storage_key
        ]
        has_legacy_audio = bool(pkg.story_audio_storage_key and pkg.story_audio_status == "approved")

        if not completed_segments and not has_legacy_audio:
            pkg.production_status = "VOICE_RECORDING_PENDING"
            pkg.render_error_message = "VOICE RECORDING PENDING – Please record or upload genuine human narration."
            pkg.render_current_step = "VOICE RECORDING PENDING – Please record or upload genuine human narration."
            db.commit()
            return

        pkg.production_status = "VIDEO_RENDERING"
        pkg.render_progress_percent = 5
        pkg.render_current_step = "Preparing SOCH TAK 1080p broadcast video assembly"
        pkg.render_error_message = None
        pkg.render_log = ["Started SOCH TAK Breaking News video assembly"]
        db.commit()

        script = sorted(story.scripts, key=lambda s: s.created_at, reverse=True)[0] if story.scripts else None
        headline = script.headline if script else (pkg.video_title or story.title or story.friend_display_name)
        secondary = script.secondary_headline if script else story.incident_description[:160]
        ticker = script.breaking_ticker if script else f"SOCH TAK ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ: {headline}"

        with tempfile.TemporaryDirectory(prefix="sochtak_bn_") as tmpdir:
            tmp = Path(tmpdir)

            # Materialize per-segment genuine human voice files & optional slot footage
            voice_slots: list[VoiceSlotInput] = []
            for seg in completed_segments:
                ext_s = Path(seg.active_audio_filename or "voice.webm").suffix or ".webm"
                aud_p = tmp / f"seg_{seg.slot_order}_{seg.segment_key}{ext_s}"
                storage_service.materialize_to_temp(seg.active_audio_storage_key, aud_p)  # type: ignore[arg-type]

                foot_p: Path | None = None
                if seg.footage_storage_key and seg.footage_media_type:
                    f_ext = Path(seg.footage_filename or "footage.mp4").suffix or ".mp4"
                    foot_p = tmp / f"segfoot_{seg.slot_order}{f_ext}"
                    storage_service.materialize_to_temp(seg.footage_storage_key, foot_p)

                subtitle = (
                    seg.script_kn if seg.active_language == "kn"
                    else seg.script_hi if seg.active_language == "hi"
                    else seg.script_en if seg.active_language == "en"
                    else (seg.script_mixed or seg.script_kn or seg.script_en)
                )
                voice_slots.append(
                    VoiceSlotInput(
                        segment_key=seg.segment_key,
                        title=seg.title,
                        voice_role=seg.voice_role,
                        presenter_name=seg.presenter_name,
                        subtitle_text=subtitle,
                        audio_path=aud_p,
                        trim_start_sec=float(seg.trim_start_sec or 0.0),
                        trim_end_sec=seg.trim_end_sec,
                        volume_gain=float(seg.volume_gain or 1.0),
                        footage_path=foot_p,
                        footage_media_type=seg.footage_media_type,
                    )
                )

            # Legacy single-audio fields (when Female Anchor booth was used directly)
            story_audio_path: Path | None = None
            if pkg.story_audio_storage_key and pkg.story_audio_status == "approved":
                ext_a = Path(pkg.story_audio_filename or "narration.webm").suffix or ".webm"
                story_audio_path = tmp / f"story_audio{ext_a}"
                storage_service.materialize_to_temp(pkg.story_audio_storage_key, story_audio_path)

            intro_path: Path | None = None
            if pkg.intro_library_audio_id:
                intro_item = db.query(AnchorVoiceLibraryItem).filter(AnchorVoiceLibraryItem.id == pkg.intro_library_audio_id).first()
                if intro_item and intro_item.approval_status == "approved":
                    intro_path = tmp / f"intro{Path(intro_item.original_filename).suffix or '.wav'}"
                    storage_service.materialize_to_temp(intro_item.storage_key, intro_path)

            closing_path: Path | None = None
            if pkg.closing_library_audio_id:
                close_item = db.query(AnchorVoiceLibraryItem).filter(AnchorVoiceLibraryItem.id == pkg.closing_library_audio_id).first()
                if close_item and close_item.approval_status == "approved":
                    closing_path = tmp / f"closing{Path(close_item.original_filename).suffix or '.wav'}"
                    storage_service.materialize_to_temp(close_item.storage_key, closing_path)

            assets: list[UploadedMediaAsset] = []
            for m in story.media_items:
                if m.is_deleted:
                    continue
                m_ext = Path(m.original_filename).suffix or (".jpg" if m.media_type == "image" else ".mp4")
                m_path = tmp / f"media_{m.id}{m_ext}"
                storage_service.materialize_to_temp(m.storage_key, m_path)
                assets.append(
                    UploadedMediaAsset(
                        path=m_path,
                        media_type=m.media_type,
                        caption=m.caption or story.location_description or m.original_filename,
                    )
                )

            audio_tracks: list[AudioTrackInput] = []
            for tr in (pkg.audio_tracks or []):
                if not tr.is_enabled:
                    continue
                t_ext = Path(tr.original_filename).suffix or ".wav"
                t_path = tmp / f"bgm_{tr.id}{t_ext}"
                storage_service.materialize_to_temp(tr.storage_key, t_path)
                audio_tracks.append(
                    AudioTrackInput(
                        path=t_path,
                        track_type=tr.track_type,
                        volume=min(0.32, float(tr.volume)),
                        start_time_sec=float(tr.start_time_sec or 0.0),
                        end_time_sec=tr.end_time_sec,
                        fade_in_sec=float(tr.fade_in_sec or 0.35),
                        fade_out_sec=float(tr.fade_out_sec or 0.6),
                    )
                )

            plan = BreakingVideoPlan(
                story_id=story.id,
                case_code=story.case_code,
                headline=headline,
                secondary_headline=secondary,
                anchor_name=pkg.presenter_name or pkg.anchor_name,
                reporter_name=pkg.reporter_name or "Kavya Shetty",
                ticker_text=ticker,
                closing_statement=pkg.closing_announcement or "ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! • SOCH TAK",
                story_audio_path=story_audio_path,
                intro_audio_path=intro_path,
                closing_audio_path=closing_path,
                voice_slots=voice_slots,
                media_assets=assets,
                audio_tracks=audio_tracks,
                target_resolution=pkg.target_resolution or "1920x1080",
                fps=int(pkg.target_fps or 30),
            )

            out_mp4 = tmp / "breaking_broadcast.mp4"
            out_thumb = tmp / "breaking_thumb.jpg"

            def _cb(pct: int, msg: str) -> None:
                pkg.render_progress_percent = pct
                pkg.render_current_step = msg
                logs = list(pkg.render_log or [])
                logs.append(f"[{pct}%] {msg}")
                pkg.render_log = logs[-25:]
                db.commit()

            res = assemble_breaking_news_video(
                plan,
                out_mp4,
                out_thumb,
                ffmpeg_explicit=settings.FFMPEG_PATH,
                on_progress=_cb,
            )

            video_key = storage_service.save_file_from_path(
                f"breaking_broadcasts/{story.id}",
                f"sochtak_{story.case_code.lower()}.mp4",
                out_mp4,
                "video/mp4",
            )
            thumb_key = None
            if out_thumb.exists() and out_thumb.stat().st_size > 0:
                thumb_key = storage_service.save_file_from_path(
                    f"breaking_broadcasts/{story.id}",
                    f"sochtak_{story.case_code.lower()}_thumb.jpg",
                    out_thumb,
                    "image/jpeg",
                )

            pkg.assembled_video_storage_key = video_key
            pkg.assembled_thumbnail_storage_key = thumb_key
            pkg.assembled_duration_sec = float(res["duration_sec"])
            pkg.assembled_resolution = str(res["resolution"])
            if completed_segments and pkg.story_audio_status != "approved":
                pkg.story_audio_status = "approved"
            pkg.render_progress_percent = 100
            pkg.render_current_step = "Breaking News 1080p MP4 ready for review"
            pkg.production_status = "PUBLISHED" if story.workflow_stage == "PUBLISHED" else "VIDEO_READY_FOR_REVIEW"
            if story.workflow_stage == "PUBLISHED":
                pkg.published_video_at = datetime.now(timezone.utc)

            notify_role(
                db,
                role_name="editor",
                event_type="breaking_video_ready",
                title="Breaking News Video Assembled",
                message=f"Broadcast MP4 for {story.case_code} is ready ({pkg.assembled_duration_sec}s, {pkg.assembled_resolution}).",
                link_url=f"/breaking-news/studio/{story.id}",
            )
            notify_user(
                db,
                user_id=story.author_id,
                event_type="breaking_video_ready",
                title="Breaking News Video Ready",
                message=f"Human narration & video for {story.case_code} have been assembled.",
                link_url=f"/breaking-news/studio/{story.id}",
            )
            db.commit()
    except Exception as exc:
        db.rollback()
        pkg = db.query(BreakingNewsPackage).filter(BreakingNewsPackage.story_id == story_id).first()
        if pkg:
            pkg.production_status = "VOICE_RECORDING_COMPLETED"
            pkg.render_error_message = str(exc)[:1500]
            pkg.render_current_step = "Video rendering failed"
            db.commit()
    finally:
        db.close()

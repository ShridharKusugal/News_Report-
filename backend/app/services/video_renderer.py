import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.editorial import NewsScript
from app.models.news import NewsStory
from app.models.production import (
    PresenterAssignment,
    Programme,
    ProgrammeSegment,
    RenderJob,
)
from app.services.ai_editorial import DEPARTMENT_TEMPLATES
from app.services.notification_service import notify_role, notify_user
from app.services.storage import storage_service

# Make video-engine importable cleanly
VIDEO_ENGINE_ROOT = Path(__file__).resolve().parents[3] / "video-engine"
if str(VIDEO_ENGINE_ROOT) not in sys.path:
    sys.path.insert(0, str(VIDEO_ENGINE_ROOT))

from rendering.ffmpeg_pipeline import (  # noqa: E402
    ProgrammeRenderPlan,
    SegmentRenderInput,
    assemble_programme_video,
)


def execute_render_job(render_job_id: str) -> None:
    db: Session = SessionLocal()
    settings = get_settings()
    try:
        job = db.query(RenderJob).filter(RenderJob.id == render_job_id).first()
        if not job:
            return

        programme = (
            db.query(Programme)
            .options(
                joinedload(Programme.story).joinedload(NewsStory.media_items),
                joinedload(Programme.segments).joinedload(ProgrammeSegment.assignment).joinedload(PresenterAssignment.recordings),
                joinedload(Programme.segments).joinedload(ProgrammeSegment.assignment).joinedload(PresenterAssignment.presenter),
            )
            .filter(Programme.id == job.programme_id)
            .first()
        )
        if not programme:
            job.status = "failed"
            job.error_message = "Programme not found"
            db.commit()
            return

        job.status = "processing"
        job.started_at = datetime.now(timezone.utc)
        job.progress_percent = 2
        job.current_step = "Preparing source recordings and broadcast metadata"
        job.render_log = ["Render job started"]
        db.commit()

        script = (
            db.query(NewsScript)
            .filter(NewsScript.story_id == programme.story_id)
            .order_by(NewsScript.created_at.desc())
            .first()
        )
        headline = script.headline if script else programme.title
        dept_label = DEPARTMENT_TEMPLATES.get(programme.story.department, {}).get("label", programme.story.department)
        ticker = programme.ticker_text or (script.breaking_ticker if script else f"FNN 24×7: {headline}")

        target_res = "1920x1080" if job.render_profile == "broadcast_1080p" else programme.target_resolution or "1280x720"

        with tempfile.TemporaryDirectory(prefix="fnn_job_") as tmpdir:
            tmp = Path(tmpdir)
            seg_inputs: list[SegmentRenderInput] = []
            credits: list[str] = []

            media_map = {m.id: m for m in programme.story.media_items if not m.is_deleted}
            first_image_media = next((m for m in programme.story.media_items if not m.is_deleted and m.media_type == "image"), None)

            for seg in sorted(programme.segments, key=lambda s: s.sequence_order):
                if seg.is_omitted:
                    continue

                rec_path: Path | None = None
                presenter_name = ""
                presenter_role = ""

                if seg.assignment:
                    presenter_name = seg.assignment.presenter.display_name if seg.assignment.presenter else ""
                    presenter_role = seg.assignment.role_name
                    if presenter_name and f"{presenter_name} ({presenter_role})" not in credits:
                        credits.append(f"{presenter_name} ({presenter_role})")

                    approved_recs = [
                        r for r in seg.assignment.recordings if r.status == "approved" and not r.is_deleted
                    ]
                    chosen_rec = next((r for r in approved_recs if r.is_selected_for_broadcast), None) or (
                        approved_recs[0] if approved_recs else None
                    )
                    if chosen_rec:
                        ext = Path(chosen_rec.original_filename).suffix or ".mp4"
                        rec_path = tmp / f"rec_{seg.id}{ext}"
                        storage_service.materialize_to_temp(chosen_rec.storage_key, rec_path)

                media_insert_path: Path | None = None
                media_insert_type: str | None = None
                chosen_media = media_map.get(seg.media_asset_id) if seg.media_asset_id else first_image_media
                if chosen_media and (seg.segment_type == "media_insert" or seg.layout_mode == "pip_media"):
                    ext = Path(chosen_media.original_filename).suffix or (".jpg" if chosen_media.media_type == "image" else ".mp4")
                    media_insert_path = tmp / f"media_{seg.id}_{chosen_media.id}{ext}"
                    storage_service.materialize_to_temp(chosen_media.storage_key, media_insert_path)
                    media_insert_type = chosen_media.media_type

                seg_inputs.append(
                    SegmentRenderInput(
                        segment_id=seg.id,
                        segment_type=seg.segment_type,
                        title=seg.title,
                        duration_sec=seg.duration_sec,
                        layout_mode=seg.layout_mode,
                        presenter_name=presenter_name,
                        presenter_role=presenter_role,
                        lower_third_title=seg.lower_third_title or seg.title,
                        lower_third_subtitle=seg.lower_third_subtitle,
                        script_excerpt=seg.script_excerpt,
                        recording_path=rec_path,
                        media_insert_path=media_insert_path,
                        media_insert_type=media_insert_type,
                    )
                )

            plan = ProgrammeRenderPlan(
                programme_id=programme.id,
                headline=headline,
                department_label=dept_label,
                ticker_text=ticker,
                presenter_credits=credits,
                target_resolution=target_res,
                segments=seg_inputs,
            )

            out_mp4 = tmp / "final_programme.mp4"
            out_thumb = tmp / "thumbnail.jpg"

            def _progress_cb(pct: int, step_msg: str) -> None:
                job.progress_percent = pct
                job.current_step = step_msg
                logs = list(job.render_log or [])
                logs.append(f"[{pct}%] {step_msg}")
                job.render_log = logs[-30:]
                db.commit()

            result = assemble_programme_video(
                plan,
                out_mp4,
                out_thumb,
                ffmpeg_explicit=settings.FFMPEG_PATH,
                on_progress=_progress_cb,
            )

            if not out_mp4.exists() or out_mp4.stat().st_size == 0:
                raise RuntimeError("FFmpeg finished without producing a valid MP4 file")

            video_key = storage_service.save_file_from_path(
                f"broadcasts/{programme.id}",
                f"fnn_{programme.story.case_code.lower()}_{job.render_profile}.mp4",
                out_mp4,
                "video/mp4",
            )
            thumb_key = None
            if out_thumb.exists() and out_thumb.stat().st_size > 0:
                thumb_key = storage_service.save_file_from_path(
                    f"broadcasts/{programme.id}",
                    f"fnn_{programme.story.case_code.lower()}_thumb.jpg",
                    out_thumb,
                    "image/jpeg",
                )

            job.status = "completed"
            job.progress_percent = 100
            job.current_step = "Rendering completed and verified"
            job.output_storage_key = video_key
            job.thumbnail_storage_key = thumb_key
            job.output_duration_sec = float(result["duration_sec"])
            job.output_resolution = str(result["resolution"])
            job.completed_at = datetime.now(timezone.utc)

            programme.status = "rendering_completed"
            if programme.story and programme.story.workflow_stage not in ("PUBLISHED", "published"):
                programme.story.workflow_stage = "READY_FOR_REVIEW"

            # Mark included recordings
            for seg in programme.segments:
                if seg.assignment and not seg.is_omitted:
                    seg.assignment.status = "included_in_final_broadcast"

            notify_role(
                db,
                role_name="editor",
                event_type="render_completed",
                title="Final Programme Ready for Review",
                message=f"'{programme.title}' finished rendering ({job.output_duration_sec}s @ {job.output_resolution}).",
                link_url=f"/editor/programmes/{programme.id}",
            )
            notify_user(
                db,
                user_id=programme.story.author_id,
                event_type="programme_rendered",
                title="Programme Render Completed",
                message=f"Your story '{headline}' has been assembled and is entering final editorial review.",
                link_url=f"/dashboard/stories/{programme.story_id}",
            )
            db.commit()

    except Exception as exc:
        db.rollback()
        job = db.query(RenderJob).filter(RenderJob.id == render_job_id).first()
        if job:
            job.status = "failed"
            job.current_step = "Rendering failed"
            job.error_message = str(exc)[:2000]
            logs = list(job.render_log or [])
            logs.append(f"[FAILED] {exc}")
            job.render_log = logs[-30:]
            notify_role(
                db,
                role_name="editor",
                event_type="render_failed",
                title="Render Job Failed",
                message=f"Rendering failed for programme {job.programme_id}: {str(exc)[:140]}",
                link_url=f"/editor/programmes/{job.programme_id}",
            )
            db.commit()
    finally:
        db.close()

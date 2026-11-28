from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import get_current_user, require_roles
from app.db.session import get_db
from app.models.news import NewsStory
from app.models.production import PresenterAssignment, Programme, Recording
from app.models.user import PresenterProfile, User
from app.schemas.production import PresenterCreateOrUpdate
from app.services.audit_service import record_audit_log
from app.services.notification_service import notify_role
from app.services.serializers import serialize_assignment, serialize_presenter, serialize_recording
from app.services.storage import storage_service

router = APIRouter(prefix="/api/presenters", tags=["presenters"])


@router.get("")
def list_presenters(
    available_only: bool = False,
    approved_only: bool = True,
    db: Session = Depends(get_db),
):
    q = db.query(PresenterProfile).filter(PresenterProfile.is_deleted.is_(False))
    if approved_only:
        q = q.filter(PresenterProfile.approval_status == "approved")
    if available_only:
        q = q.filter(PresenterProfile.is_available.is_(True))
    items = q.order_by(PresenterProfile.display_name.asc()).all()
    return [serialize_presenter(p) for p in items]


@router.put("/me")
def upsert_my_presenter_profile(
    payload: PresenterCreateOrUpdate,
    current_user: User = Depends(require_roles("presenter")),
    db: Session = Depends(get_db),
):
    profile = db.query(PresenterProfile).filter(PresenterProfile.user_id == current_user.id).first()
    if not profile:
        profile = PresenterProfile(
            user_id=current_user.id,
            display_name=payload.display_name,
            primary_role=payload.primary_role,
            roles_supported=payload.roles_supported or [payload.primary_role],
            bio=payload.bio,
            experience_notes=payload.experience_notes,
            is_available=payload.is_available,
            approval_status="pending",
        )
        db.add(profile)
    else:
        profile.display_name = payload.display_name
        profile.primary_role = payload.primary_role
        profile.roles_supported = payload.roles_supported or [payload.primary_role]
        profile.bio = payload.bio
        profile.experience_notes = payload.experience_notes
        profile.is_available = payload.is_available

    db.commit()
    db.refresh(profile)
    return serialize_presenter(profile)


@router.get("/assignments")
def list_my_assignments(
    current_user: User = Depends(require_roles("presenter")),
    db: Session = Depends(get_db),
):
    profile = db.query(PresenterProfile).filter(PresenterProfile.user_id == current_user.id).first()
    if not profile:
        return []

    assignments = (
        db.query(PresenterAssignment)
        .options(
            joinedload(PresenterAssignment.programme).joinedload(Programme.story),
            joinedload(PresenterAssignment.segment),
            joinedload(PresenterAssignment.presenter),
            joinedload(PresenterAssignment.recordings).joinedload(Recording.reviews),
        )
        .filter(PresenterAssignment.presenter_id == profile.id)
        .order_by(PresenterAssignment.created_at.desc())
        .all()
    )
    return [serialize_assignment(a) for a in assignments]


@router.get("/assignments/{assignment_id}")
def get_assignment_detail(
    assignment_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    a = (
        db.query(PresenterAssignment)
        .options(
            joinedload(PresenterAssignment.programme).joinedload(Programme.story).joinedload(NewsStory.media_items),
            joinedload(PresenterAssignment.segment),
            joinedload(PresenterAssignment.presenter),
            joinedload(PresenterAssignment.recordings).joinedload(Recording.reviews),
        )
        .filter(PresenterAssignment.id == assignment_id)
        .first()
    )
    if not a:
        raise HTTPException(status_code=404, detail="Assignment not found")

    roles = set(current_user.role_names)
    if "editor" not in roles and "admin" not in roles:
        if not current_user.presenter_profile or a.presenter_id != current_user.presenter_profile.id:
            raise HTTPException(status_code=403, detail="Not authorized for this recording assignment")

    return serialize_assignment(a)


@router.post("/assignments/{assignment_id}/start")
def start_assignment(
    assignment_id: str,
    current_user: User = Depends(require_roles("presenter")),
    db: Session = Depends(get_db),
):
    a = db.query(PresenterAssignment).filter(PresenterAssignment.id == assignment_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if a.is_locked:
        raise HTTPException(status_code=400, detail="Assignment is locked after approval")
    if a.status in ("assigned", "revision_requested"):
        a.status = "in_progress"
        db.commit()
    return {"status": a.status}


@router.post("/assignments/{assignment_id}/recordings", status_code=status.HTTP_201_CREATED)
def upload_presenter_recording(
    assignment_id: str,
    request: Request,
    file: UploadFile = File(...),
    source_mode: str = Form("browser_camera"),
    duration_sec: float | None = Form(default=None),
    current_user: User = Depends(require_roles("presenter")),
    db: Session = Depends(get_db),
):
    a = (
        db.query(PresenterAssignment)
        .options(
            joinedload(PresenterAssignment.programme).joinedload(Programme.story),
            joinedload(PresenterAssignment.presenter),
            joinedload(PresenterAssignment.recordings),
        )
        .filter(PresenterAssignment.id == assignment_id)
        .first()
    )
    if not a:
        raise HTTPException(status_code=404, detail="Assignment not found")

    roles = set(current_user.role_names)
    if "admin" not in roles and (not current_user.presenter_profile or a.presenter_id != current_user.presenter_profile.id):
        raise HTTPException(status_code=403, detail="This assignment belongs to another presenter")

    if a.is_locked or a.status == "approved":
        raise HTTPException(
            status_code=400,
            detail="Approved recording is locked against accidental replacement. Ask an editor to reopen it first.",
        )

    if source_mode not in ("browser_camera", "prerecorded_upload", "group_upload"):
        raise HTTPException(status_code=400, detail="Invalid recording source mode")

    data, _media_type, mime, filename = storage_service.validate_and_read_upload(
        file, allow_images=False, allow_videos=True, is_recording=True
    )
    storage_key = storage_service.save_bytes(f"recordings/{a.id}", filename, data, content_type=mime)

    next_ver = (max([r.version_number for r in a.recordings], default=0)) + 1
    rec = Recording(
        assignment_id=a.id,
        presenter_id=a.presenter_id,
        version_number=next_ver,
        source_mode=source_mode,
        storage_key=storage_key,
        original_filename=filename,
        mime_type=mime,
        file_size_bytes=len(data),
        duration_sec=duration_sec,
        status="submitted",
    )
    db.add(rec)

    a.status = "submitted"
    if a.presenter:
        a.presenter.total_recordings_count += 1

    notify_role(
        db,
        role_name="editor",
        event_type="recording_submitted",
        title="Presenter Recording Submitted",
        message=f"{a.presenter.display_name if a.presenter else 'Presenter'} submitted take v{next_ver} for '{a.programme.title}'.",
        link_url=f"/editor/programmes/{a.programme_id}",
    )
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="recording_uploaded",
        entity_type="recording",
        entity_id=rec.id,
        details={"assignment_id": a.id, "version": next_ver, "source_mode": source_mode},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(rec)
    return serialize_recording(rec)

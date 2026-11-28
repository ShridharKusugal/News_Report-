from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import require_roles
from app.db.session import get_db
from app.models.news import NewsCategory, NewsStory
from app.models.production import FinalBroadcast, RenderJob
from app.models.system import AuditLog, ModerationReport, SystemSetting
from app.models.user import PresenterProfile, Role, User, UserRole
from app.schemas.admin import (
    AdminUserRolesUpdate,
    CategoryCreateOrUpdate,
    ModerationResolutionRequest,
    PresenterApprovalUpdate,
    SystemSettingUpdate,
)
from app.services.audit_service import record_audit_log
from app.services.notification_service import notify_user
from app.services.serializers import serialize_broadcast, serialize_presenter, serialize_render_job, serialize_user

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/overview")
def admin_overview(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    return {
        "total_users": db.query(User).filter(User.is_deleted.is_(False)).count(),
        "total_presenters": db.query(PresenterProfile).filter(PresenterProfile.is_deleted.is_(False)).count(),
        "pending_presenters": db.query(PresenterProfile).filter(PresenterProfile.approval_status == "pending").count(),
        "total_stories": db.query(NewsStory).filter(NewsStory.is_deleted.is_(False)).count(),
        "published_broadcasts": db.query(FinalBroadcast).filter(FinalBroadcast.is_published.is_(True), FinalBroadcast.is_deleted.is_(False)).count(),
        "failed_render_jobs": db.query(RenderJob).filter(RenderJob.status == "failed").count(),
        "open_moderation_reports": db.query(ModerationReport).filter(ModerationReport.status == "open").count(),
    }


@router.get("/users")
def list_users(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    users = (
        db.query(User)
        .options(joinedload(User.user_roles).joinedload(UserRole.role), joinedload(User.presenter_profile))
        .filter(User.is_deleted.is_(False))
        .order_by(User.created_at.desc())
        .all()
    )
    return [serialize_user(u) for u in users]


@router.put("/users/{user_id}/roles")
def update_user_roles(
    user_id: str,
    payload: AdminUserRolesUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id, User.is_deleted.is_(False)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    roles = db.query(Role).filter(Role.name.in_(payload.roles)).all()
    if len(roles) != len(set(payload.roles)):
        raise HTTPException(status_code=400, detail="One or more invalid role names")

    db.query(UserRole).filter(UserRole.user_id == user.id).delete()
    for r in roles:
        db.add(UserRole(user_id=user.id, role_id=r.id))
    user.is_active = payload.is_active

    record_audit_log(
        db,
        actor_id=admin.id,
        action="user_roles_updated",
        entity_type="user",
        entity_id=user.id,
        details={"roles": payload.roles, "is_active": payload.is_active},
    )
    db.commit()
    fresh = (
        db.query(User)
        .options(joinedload(User.user_roles).joinedload(UserRole.role), joinedload(User.presenter_profile))
        .filter(User.id == user.id)
        .first()
    )
    return serialize_user(fresh)


@router.get("/presenters")
def admin_list_presenters(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    items = db.query(PresenterProfile).filter(PresenterProfile.is_deleted.is_(False)).order_by(PresenterProfile.created_at.desc()).all()
    return [serialize_presenter(p) for p in items]


@router.put("/presenters/{presenter_id}/approval")
def update_presenter_approval(
    presenter_id: str,
    payload: PresenterApprovalUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    p = db.query(PresenterProfile).filter(PresenterProfile.id == presenter_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Presenter not found")
    p.approval_status = payload.approval_status
    p.is_available = payload.is_available

    if payload.approval_status == "approved":
        presenter_role = db.query(Role).filter(Role.name == "presenter").first()
        if presenter_role and not db.query(UserRole).filter(UserRole.user_id == p.user_id, UserRole.role_id == presenter_role.id).first():
            db.add(UserRole(user_id=p.user_id, role_id=presenter_role.id))

    notify_user(
        db,
        user_id=p.user_id,
        event_type="presenter_status_changed",
        title="Presenter Profile Status Updated",
        message=f"Your FNN 24×7 presenter status is now: {payload.approval_status}.",
        link_url="/presenter",
    )
    record_audit_log(
        db,
        actor_id=admin.id,
        action="presenter_approval_updated",
        entity_type="presenter_profile",
        entity_id=p.id,
        details={"approval_status": payload.approval_status},
    )
    db.commit()
    db.refresh(p)
    return serialize_presenter(p)


@router.get("/categories")
def admin_list_categories(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    cats = db.query(NewsCategory).order_by(NewsCategory.name).all()
    return [
        {
            "id": c.id,
            "slug": c.slug,
            "name": c.name,
            "department_code": c.department_code,
            "description": c.description,
            "badge_color": c.badge_color,
            "default_template": c.default_template,
            "is_active": c.is_active,
        }
        for c in cats
    ]


@router.post("/categories")
def create_or_update_category(
    payload: CategoryCreateOrUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    cat = db.query(NewsCategory).filter(NewsCategory.slug == payload.slug).first()
    if cat:
        for k, v in payload.model_dump().items():
            setattr(cat, k, v)
    else:
        cat = NewsCategory(**payload.model_dump())
        db.add(cat)
    record_audit_log(db, actor_id=admin.id, action="category_saved", entity_type="news_category", details={"slug": payload.slug})
    db.commit()
    db.refresh(cat)
    return cat


@router.get("/render-jobs")
def list_render_jobs(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    jobs = db.query(RenderJob).order_by(RenderJob.created_at.desc()).limit(50).all()
    return [serialize_render_job(j) for j in jobs]


@router.get("/broadcasts")
def admin_list_broadcasts(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    items = db.query(FinalBroadcast).filter(FinalBroadcast.is_deleted.is_(False)).order_by(FinalBroadcast.created_at.desc()).all()
    return [serialize_broadcast(b) for b in items]


@router.get("/moderation")
def list_moderation_reports(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    return db.query(ModerationReport).order_by(ModerationReport.created_at.desc()).all()


@router.post("/moderation/{report_id}/resolve")
def resolve_moderation_report(
    report_id: str,
    payload: ModerationResolutionRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    rep = db.query(ModerationReport).filter(ModerationReport.id == report_id).first()
    if not rep:
        raise HTTPException(status_code=404, detail="Moderation report not found")

    rep.status = payload.status
    rep.resolution_notes = payload.resolution_notes
    rep.resolved_by_id = admin.id

    if payload.remove_target:
        now = datetime.now(timezone.utc)
        if rep.target_type == "broadcast":
            fb = db.query(FinalBroadcast).filter(FinalBroadcast.id == rep.target_id).first()
            if fb:
                fb.is_published = False
                fb.is_deleted = True
                fb.deleted_at = now
        elif rep.target_type == "story":
            st = db.query(NewsStory).filter(NewsStory.id == rep.target_id).first()
            if st:
                st.is_deleted = True
                st.deleted_at = now

    record_audit_log(
        db,
        actor_id=admin.id,
        action="moderation_resolved",
        entity_type="moderation_report",
        entity_id=rep.id,
        details={"status": payload.status, "remove_target": payload.remove_target},
    )
    db.commit()
    return {"ok": True}


@router.get("/settings")
def get_system_settings(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    return db.query(SystemSetting).order_by(SystemSetting.key).all()


@router.put("/settings/{key}")
def update_system_setting(
    key: str,
    payload: SystemSettingUpdate,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    setting = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if not setting:
        setting = SystemSetting(key=key, value=payload.value, description=payload.description or "")
        db.add(setting)
    else:
        setting.value = payload.value
        if payload.description is not None:
            setting.description = payload.description
    record_audit_log(db, actor_id=admin.id, action="setting_updated", entity_type="system_setting", details={"key": key})
    db.commit()
    db.refresh(setting)
    return setting


@router.get("/audit-logs")
def list_audit_logs(_admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    return db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()

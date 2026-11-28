from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.core.permissions import get_optional_user
from app.db.session import get_db
from app.models.system import ModerationReport
from app.models.user import User
from app.schemas.admin import ModerationReportCreate
from app.services.audit_service import record_audit_log
from app.services.notification_service import notify_role

router = APIRouter(prefix="/api/moderation", tags=["moderation"])


@router.post("/reports", status_code=status.HTTP_201_CREATED)
def submit_moderation_report(
    payload: ModerationReportCreate,
    request: Request,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    report = ModerationReport(
        reporter_user_id=current_user.id if current_user else None,
        target_type=payload.target_type,
        target_id=payload.target_id,
        reason=payload.reason,
        details=payload.details,
        is_takedown_request=payload.is_takedown_request,
    )
    db.add(report)
    db.flush()

    notify_role(
        db,
        role_name="admin",
        event_type="moderation_report",
        title="New Moderation / Takedown Request",
        message=f"Target {payload.target_type}:{payload.target_id} reported for '{payload.reason}'.",
        link_url="/admin",
    )
    record_audit_log(
        db,
        actor_id=current_user.id if current_user else None,
        action="moderation_report_submitted",
        entity_type=payload.target_type,
        entity_id=payload.target_id,
        details={"reason": payload.reason, "is_takedown_request": payload.is_takedown_request},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    return {"id": report.id, "status": report.status, "message": "Report received for administrator review"}

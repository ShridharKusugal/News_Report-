from sqlalchemy.orm import Session

from app.models.system import Notification
from app.models.user import Role, User, UserRole


def notify_user(
    db: Session,
    *,
    user_id: str,
    event_type: str,
    title: str,
    message: str,
    link_url: str | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        event_type=event_type,
        title=title,
        message=message,
        link_url=link_url,
    )
    db.add(notif)
    return notif


def notify_role(
    db: Session,
    *,
    role_name: str,
    event_type: str,
    title: str,
    message: str,
    link_url: str | None = None,
) -> list[Notification]:
    users = (
        db.query(User)
        .join(UserRole, User.id == UserRole.user_id)
        .join(Role, UserRole.role_id == Role.id)
        .filter(Role.name == role_name, User.is_active.is_(True), User.is_deleted.is_(False))
        .all()
    )
    created = []
    for u in users:
        created.append(
            notify_user(
                db,
                user_id=u.id,
                event_type=event_type,
                title=title,
                message=message,
                link_url=link_url,
            )
        )
    return created

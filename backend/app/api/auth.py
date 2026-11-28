from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.permissions import get_current_user
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.db.session import get_db
from app.models.user import PresenterProfile, Role, User, UserRole
from app.schemas.auth import LoginRequest, RefreshRequest, RegisterRequest, TokenResponse, UserOut
from app.services.audit_service import record_audit_log
from app.services.serializers import serialize_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    if db.query(User).filter((User.email == payload.email.lower()) | (User.username == payload.username.lower())).first():
        raise HTTPException(status_code=400, detail="Email or username already registered")

    user = User(
        email=payload.email.lower(),
        username=payload.username.lower(),
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.flush()

    user_role = db.query(Role).filter(Role.name == "user").first()
    if user_role:
        db.add(UserRole(user_id=user.id, role_id=user_role.id))

    if payload.apply_as_presenter:
        presenter_role = db.query(Role).filter(Role.name == "presenter").first()
        if presenter_role:
            db.add(UserRole(user_id=user.id, role_id=presenter_role.id))
        profile = PresenterProfile(
            user_id=user.id,
            display_name=payload.full_name.strip(),
            primary_role=payload.presenter_primary_role or "Field Reporter",
            roles_supported=[payload.presenter_primary_role or "Field Reporter"],
            bio=payload.presenter_bio or "",
            approval_status="pending",
            is_available=True,
        )
        db.add(profile)

    record_audit_log(
        db,
        actor_id=user.id,
        action="user_registered",
        entity_type="user",
        entity_id=user.id,
        details={"apply_as_presenter": payload.apply_as_presenter},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()

    fresh_user = (
        db.query(User)
        .options(joinedload(User.user_roles).joinedload(UserRole.role), joinedload(User.presenter_profile))
        .filter(User.id == user.id)
        .first()
    )
    access = create_access_token(fresh_user.id, fresh_user.role_names)
    refresh = create_refresh_token(fresh_user.id)
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "user": serialize_user(fresh_user)}


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ident = payload.email_or_username.strip().lower()
    user = (
        db.query(User)
        .options(joinedload(User.user_roles).joinedload(UserRole.role), joinedload(User.presenter_profile))
        .filter((User.email == ident) | (User.username == ident), User.is_deleted.is_(False))
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    record_audit_log(
        db,
        actor_id=user.id,
        action="user_login",
        entity_type="user",
        entity_id=user.id,
        ip_address=request.client.host if request.client else None,
    )
    db.commit()

    access = create_access_token(user.id, user.role_names)
    refresh = create_refresh_token(user.id)
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(payload: RefreshRequest, db: Session = Depends(get_db)):
    try:
        decoded = decode_token(payload.refresh_token)
        if decoded.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid refresh token")
        user_id = decoded.get("sub")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    user = (
        db.query(User)
        .options(joinedload(User.user_roles).joinedload(UserRole.role), joinedload(User.presenter_profile))
        .filter(User.id == user_id, User.is_active.is_(True), User.is_deleted.is_(False))
        .first()
    )
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    access = create_access_token(user.id, user.role_names)
    refresh = create_refresh_token(user.id)
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "user": serialize_user(user)}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)


@router.get("/demo-info")
def demo_info():
    settings = get_settings()
    if not settings.DEMO_MODE:
        return {"demo_mode": False, "accounts": []}
    return {
        "demo_mode": True,
        "accounts": [
            {"role": "Citizen / Submitter", "email": "user@fnn24x7.local", "password": "User1234!"},
            {"role": "Female Breaking Anchor", "email": "female_anchor@fnn24x7.local", "password": "Anchor1234!"},
            {"role": "Main Anchor (Presenter)", "email": "anchor@fnn24x7.local", "password": "Presenter1234!"},
            {"role": "Field Reporter (Presenter)", "email": "reporter@fnn24x7.local", "password": "Presenter1234!"},
            {"role": "Senior Newsroom Editor", "email": "editor@fnn24x7.local", "password": "Editor1234!"},
            {"role": "Network Administrator", "email": "admin@fnn24x7.local", "password": "Admin1234!"},
        ],
    }

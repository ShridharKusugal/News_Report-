from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.models.engagement import Poll
from app.models.individual_news import IndividualNews, Student
from app.models.news import NewsCategory, NewsStory
from app.models.production import FinalBroadcast, Programme
from app.models.user import PresenterProfile
from app.services.serializers import serialize_broadcast, serialize_presenter, serialize_story

router = APIRouter(prefix="/api/public", tags=["public"])


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    cats = db.query(NewsCategory).filter(NewsCategory.is_active.is_(True)).order_by(NewsCategory.name).all()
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


@router.get("/presenters")
def list_public_presenters(db: Session = Depends(get_db)):
    presenters = (
        db.query(PresenterProfile)
        .filter(PresenterProfile.approval_status == "approved", PresenterProfile.is_deleted.is_(False))
        .order_by(PresenterProfile.total_recordings_count.desc())
        .all()
    )
    return [serialize_presenter(p) for p in presenters]


@router.get("/homepage")
def get_homepage(db: Session = Depends(get_db)):
    categories = db.query(NewsCategory).filter(NewsCategory.is_active.is_(True)).all()
    broadcasts = (
        db.query(FinalBroadcast)
        .filter(FinalBroadcast.is_published.is_(True), FinalBroadcast.is_deleted.is_(False))
        .order_by(FinalBroadcast.published_at.desc())
        .limit(12)
        .all()
    )
    presenters = (
        db.query(PresenterProfile)
        .filter(PresenterProfile.approval_status == "approved", PresenterProfile.is_deleted.is_(False))
        .order_by(PresenterProfile.total_recordings_count.desc())
        .limit(8)
        .all()
    )
    published_stories = (
        db.query(NewsStory)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.published_by),
            joinedload(NewsStory.programme).joinedload(Programme.final_broadcast),
        )
        .filter(NewsStory.workflow_stage.in_(["PUBLISHED", "published"]), NewsStory.is_deleted.is_(False))
        .order_by(NewsStory.published_at.desc(), NewsStory.created_at.desc())
        .limit(12)
        .all()
    )

    ticker_items = [b.headline for b in broadcasts]
    for st in published_stories:
        if st.scripts:
            ticker_items.append(st.scripts[-1].breaking_ticker)
        elif st.title:
            ticker_items.append(f"{st.case_code}: {st.title}")
    if not ticker_items:
        ticker_items = [
            "SOCH TAK (ಸೋಚ್ ಟಕ್) — ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ! • ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!",
            "ಈಗಿನ ಪ್ರಮುಖ ಸುದ್ದಿ! • FICTIONAL COMEDY REPORTS PRODUCED WITH REAL HUMAN PRESENTERS.",
        ]

    trending_sorted = sorted(published_stories, key=lambda s: (s.view_count or 0), reverse=True)
    story_cards = [
        {
            "id": st.id,
            "case_code": st.case_code,
            "headline": st.scripts[-1].headline if st.scripts else (st.title or f"Report on {st.friend_display_name}"),
            "summary": st.scripts[-1].story_summary if st.scripts else st.incident_description[:180],
            "department": st.department,
            "category_name": st.category.name if st.category else st.department,
            "category_slug": st.category.slug if st.category else st.department,
            "workflow_stage": st.workflow_stage,
            "is_featured": st.is_featured,
            "view_count": st.view_count or 0,
            "published_at": st.published_at or st.created_at,
            "published_by_name": st.published_by.full_name if st.published_by else "Senior Newsroom Editor",
            "created_at": st.created_at,
        }
        for st in trending_sorted
    ]

    polls = db.query(Poll).options(joinedload(Poll.options)).filter(Poll.is_active.is_(True)).all()

    return {
        "channel_name": "SOCH TAK – ಸೋಚ್ ಟಕ್",
        "tagline": "ಸ್ನೇಹಿತರ ಸುದ್ದಿಗೆ ಹೊಸ ವೇದಿಕೆ!",
        "secondary_tagline": "ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ!",
        "english_tagline": "Every Friend Has a Story. Every Story Makes Headlines.",
        "fiction_banner": "SOCH TAK FICTIONAL COMEDY NETWORK — All friendship reports feature real human presenters and clearly labeled satire.",
        "ticker_items": ticker_items[:10],
        "featured_broadcast": serialize_broadcast(broadcasts[0]) if broadcasts else None,
        "published_broadcasts": [serialize_broadcast(b) for b in broadcasts],
        "published_reports": [serialize_story(st, include_timeline=False) for st in published_stories],
        "trending_stories": story_cards,
        "polls": [
            {
                "id": p.id,
                "question": p.question,
                "total_votes": sum(o.votes_count for o in p.options),
                "options": [{"id": o.id, "label": o.label, "votes_count": o.votes_count} for o in p.options],
            }
            for p in polls
        ],
        "departments": [
            {
                "id": c.id,
                "slug": c.slug,
                "name": c.name,
                "department_code": c.department_code,
                "description": c.description,
                "badge_color": c.badge_color,
            }
            for c in categories
        ],
        "featured_presenters": [serialize_presenter(p) for p in presenters],
        "weather_bulletin": {
            "region": "Friend Circle Metro Area",
            "excuse_probability": "88% (High likelihood of 'stuck in traffic')",
            "drama_intensity": "Elevated — Category 4 Group Chat Silence",
            "laziness_index": "9.2 / 10",
            "advisory": "Attitude Storm Warning in effect until snacks arrive. Fictional humor forecast.",
        },
    }


@router.get("/reports")
def list_published_reports(category: str | None = None, db: Session = Depends(get_db)):
    q = (
        db.query(NewsStory)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.published_by),
            joinedload(NewsStory.programme).joinedload(Programme.final_broadcast),
        )
        .filter(NewsStory.workflow_stage.in_(["PUBLISHED", "published"]), NewsStory.is_deleted.is_(False))
    )
    if category:
        q = q.join(NewsCategory).filter(NewsCategory.slug == category)
    items = q.order_by(NewsStory.published_at.desc(), NewsStory.created_at.desc()).all()
    return [serialize_story(s, include_timeline=False) for s in items]


@router.get("/reports/{story_id}")
def get_published_report(story_id: str, db: Session = Depends(get_db)):
    story = (
        db.query(NewsStory)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.published_by),
            joinedload(NewsStory.programme).joinedload(Programme.final_broadcast),
        )
        .filter(
            NewsStory.id == story_id,
            NewsStory.workflow_stage.in_(["PUBLISHED", "published"]),
            NewsStory.is_deleted.is_(False),
        )
        .first()
    )
    if not story:
        raise HTTPException(status_code=404, detail="Published report not found")
    story.view_count = (story.view_count or 0) + 1
    db.commit()

    related = (
        db.query(NewsStory)
        .options(joinedload(NewsStory.category), joinedload(NewsStory.scripts), joinedload(NewsStory.media_items))
        .filter(
            NewsStory.id != story.id,
            NewsStory.workflow_stage.in_(["PUBLISHED", "published"]),
            NewsStory.is_deleted.is_(False),
        )
        .order_by(NewsStory.published_at.desc())
        .limit(4)
        .all()
    )
    data = serialize_story(story, include_timeline=False)
    data["related_reports"] = [serialize_story(r, include_timeline=False) for r in related]
    return data


@router.get("/live")
def get_live_tv_status(db: Session = Depends(get_db)):
    latest = (
        db.query(FinalBroadcast)
        .filter(FinalBroadcast.is_published.is_(True), FinalBroadcast.is_deleted.is_(False))
        .order_by(FinalBroadcast.published_at.desc())
        .first()
    )
    all_videos = (
        db.query(FinalBroadcast)
        .filter(FinalBroadcast.is_published.is_(True), FinalBroadcast.is_deleted.is_(False))
        .order_by(FinalBroadcast.published_at.desc())
        .limit(8)
        .all()
    )
    return {
        "is_live": False,
        "live_stream_url": None,
        "status_label": "Live Broadcast Currently Unavailable",
        "fallback_label": "Latest Broadcast",
        "latest_broadcast": serialize_broadcast(latest) if latest else None,
        "recent_broadcasts": [serialize_broadcast(b) for b in all_videos],
    }


@router.get("/search")
def search_public_content(q: str = Query(default="", max_length=120), db: Session = Depends(get_db)):
    term = q.strip()
    if not term:
        return {"reports": [], "broadcasts": [], "archive": []}

    like = f"%{term}%"
    reports = (
        db.query(NewsStory)
        .options(joinedload(NewsStory.category), joinedload(NewsStory.scripts), joinedload(NewsStory.media_items))
        .filter(NewsStory.workflow_stage.in_(["PUBLISHED", "published"]), NewsStory.is_deleted.is_(False))
        .all()
    )
    matched_reports = [
        serialize_story(r, include_timeline=False)
        for r in reports
        if term.lower() in (r.title or "").lower()
        or term.lower() in r.friend_display_name.lower()
        or term.lower() in r.incident_description.lower()
        or (r.scripts and term.lower() in r.scripts[-1].headline.lower())
        or (r.category and term.lower() in r.category.name.lower())
    ]

    broadcasts = (
        db.query(FinalBroadcast)
        .filter(
            FinalBroadcast.is_published.is_(True),
            FinalBroadcast.is_deleted.is_(False),
            (FinalBroadcast.headline.ilike(like)) | (FinalBroadcast.category_name.ilike(like)),
        )
        .limit(12)
        .all()
    )

    archive = (
        db.query(IndividualNews)
        .options(joinedload(IndividualNews.student))
        .join(Student)
        .filter(
            (Student.display_name.ilike(like))
            | (IndividualNews.headline.ilike(like))
            | (IndividualNews.department.ilike(like))
        )
        .limit(20)
        .all()
    )

    return {
        "reports": matched_reports[:20],
        "broadcasts": [serialize_broadcast(b) for b in broadcasts],
        "archive": [
            {
                "id": a.id,
                "news_code": a.news_code,
                "student_name": a.student.display_name if a.student else "",
                "headline": a.headline,
                "department": a.department,
            }
            for a in archive
        ],
    }


@router.get("/broadcasts")
def list_published_broadcasts(category: str | None = None, db: Session = Depends(get_db)):
    q = db.query(FinalBroadcast).filter(FinalBroadcast.is_published.is_(True), FinalBroadcast.is_deleted.is_(False))
    if category:
        q = q.filter(FinalBroadcast.category_slug == category)
    items = q.order_by(FinalBroadcast.published_at.desc()).all()
    return [serialize_broadcast(b) for b in items]


@router.get("/broadcasts/{slug}")
def get_broadcast_by_slug(slug: str, db: Session = Depends(get_db)):
    b = (
        db.query(FinalBroadcast)
        .filter(FinalBroadcast.slug == slug, FinalBroadcast.is_published.is_(True), FinalBroadcast.is_deleted.is_(False))
        .first()
    )
    if not b:
        raise HTTPException(status_code=404, detail="Broadcast not found")
    b.view_count += 1
    db.commit()

    related = (
        db.query(FinalBroadcast)
        .filter(
            FinalBroadcast.id != b.id,
            FinalBroadcast.is_published.is_(True),
            FinalBroadcast.is_deleted.is_(False),
        )
        .order_by(FinalBroadcast.published_at.desc())
        .limit(4)
        .all()
    )
    return {
        "broadcast": serialize_broadcast(b),
        "related": [serialize_broadcast(r) for r in related],
    }


@router.post("/broadcasts/{slug}/track-download")
def track_broadcast_download(slug: str, db: Session = Depends(get_db)):
    b = db.query(FinalBroadcast).filter(FinalBroadcast.slug == slug, FinalBroadcast.is_deleted.is_(False)).first()
    if not b:
        raise HTTPException(status_code=404, detail="Broadcast not found")
    if not b.allow_download:
        raise HTTPException(status_code=403, detail="Downloads disabled for this broadcast")
    b.download_count += 1
    db.commit()
    return {"download_count": b.download_count}

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import get_current_user, get_optional_user, require_roles
from app.db.session import get_db
from app.models.engagement import Poll, PollOption, PollVote, StoryBookmark, StoryComment, StoryReaction
from app.models.news import NewsStory
from app.models.user import User
from app.services.serializers import serialize_story

router = APIRouter(prefix="/api/engagement", tags=["engagement"])


class ReactionRequest(BaseModel):
    reaction_type: str = Field(pattern="^(funny|shocking|relatable|iconic)$")


class CommentRequest(BaseModel):
    body: str = Field(min_length=2, max_length=1000)


class PollVoteRequest(BaseModel):
    option_id: str


@router.get("/stories/{story_id}")
def get_story_engagement(
    story_id: str,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    reactions = db.query(StoryReaction).filter(StoryReaction.story_id == story_id).all()
    counts = {"funny": 0, "shocking": 0, "relatable": 0, "iconic": 0}
    my_reaction = None
    for r in reactions:
        if r.reaction_type in counts:
            counts[r.reaction_type] += 1
        if current_user and r.user_id == current_user.id:
            my_reaction = r.reaction_type

    bookmarked = False
    if current_user:
        bookmarked = (
            db.query(StoryBookmark)
            .filter(StoryBookmark.story_id == story_id, StoryBookmark.user_id == current_user.id)
            .first()
            is not None
        )

    comments = (
        db.query(StoryComment)
        .options(joinedload(StoryComment.user))
        .filter(StoryComment.story_id == story_id, StoryComment.is_hidden.is_(False))
        .order_by(StoryComment.created_at.desc())
        .limit(50)
        .all()
    )

    return {
        "reactions": counts,
        "my_reaction": my_reaction,
        "bookmarked": bookmarked,
        "comments": [
            {
                "id": c.id,
                "user_id": c.user_id,
                "author_name": c.user.full_name if c.user else "Viewer",
                "body": c.body,
                "created_at": c.created_at,
            }
            for c in comments
        ],
    }


@router.post("/stories/{story_id}/react")
def toggle_story_reaction(
    story_id: str,
    payload: ReactionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    story = db.query(NewsStory).filter(NewsStory.id == story_id, NewsStory.is_deleted.is_(False)).first()
    if not story:
        raise HTTPException(status_code=404, detail="Story not found")

    existing = (
        db.query(StoryReaction)
        .filter(StoryReaction.story_id == story_id, StoryReaction.user_id == current_user.id)
        .first()
    )
    if existing:
        if existing.reaction_type == payload.reaction_type:
            db.delete(existing)
        else:
            existing.reaction_type = payload.reaction_type
    else:
        db.add(StoryReaction(story_id=story_id, user_id=current_user.id, reaction_type=payload.reaction_type))

    db.commit()
    return get_story_engagement(story_id, current_user, db)


@router.post("/stories/{story_id}/bookmark")
def toggle_bookmark(
    story_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = (
        db.query(StoryBookmark)
        .filter(StoryBookmark.story_id == story_id, StoryBookmark.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        bookmarked = False
    else:
        db.add(StoryBookmark(story_id=story_id, user_id=current_user.id))
        bookmarked = True
    db.commit()
    return {"bookmarked": bookmarked}


@router.get("/bookmarks")
def list_my_bookmarks(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    bms = db.query(StoryBookmark).filter(StoryBookmark.user_id == current_user.id).all()
    story_ids = [b.story_id for b in bms]
    if not story_ids:
        return []
    stories = (
        db.query(NewsStory)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.published_by),
        )
        .filter(NewsStory.id.in_(story_ids), NewsStory.is_deleted.is_(False))
        .all()
    )
    return [serialize_story(s, include_timeline=False) for s in stories]


@router.post("/stories/{story_id}/comments", status_code=status.HTTP_201_CREATED)
def add_public_comment(
    story_id: str,
    payload: CommentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    story = db.query(NewsStory).filter(NewsStory.id == story_id, NewsStory.is_deleted.is_(False)).first()
    if not story:
        raise HTTPException(status_code=404, detail="Story not found")

    comment = StoryComment(story_id=story_id, user_id=current_user.id, body=payload.body.strip())
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return {
        "id": comment.id,
        "user_id": comment.user_id,
        "author_name": current_user.full_name,
        "body": comment.body,
        "created_at": comment.created_at,
    }


@router.delete("/comments/{comment_id}")
def hide_comment(
    comment_id: str,
    _staff: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    comment = db.query(StoryComment).filter(StoryComment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")
    comment.is_hidden = True
    db.commit()
    return {"ok": True}


@router.get("/polls")
def list_active_polls(db: Session = Depends(get_db)):
    polls = db.query(Poll).options(joinedload(Poll.options)).filter(Poll.is_active.is_(True)).all()
    return [
        {
            "id": p.id,
            "question": p.question,
            "total_votes": sum(o.votes_count for o in p.options),
            "options": [
                {"id": o.id, "label": o.label, "votes_count": o.votes_count}
                for o in p.options
            ],
        }
        for p in polls
    ]


@router.post("/polls/{poll_id}/vote")
def vote_on_poll(
    poll_id: str,
    payload: PollVoteRequest,
    request: Request,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    poll = db.query(Poll).options(joinedload(Poll.options)).filter(Poll.id == poll_id, Poll.is_active.is_(True)).first()
    if not poll:
        raise HTTPException(status_code=404, detail="Poll not found")

    option = next((o for o in poll.options if o.id == payload.option_id), None)
    if not option:
        raise HTTPException(status_code=400, detail="Invalid poll option")

    voter_key = f"user:{current_user.id}" if current_user else f"ip:{request.client.host if request.client else 'anon'}"
    existing = db.query(PollVote).filter(PollVote.poll_id == poll_id, PollVote.voter_key == voter_key).first()
    if existing:
        if existing.option_id == payload.option_id:
            return {"ok": True, "already_voted": True}
        old_opt = next((o for o in poll.options if o.id == existing.option_id), None)
        if old_opt and old_opt.votes_count > 0:
            old_opt.votes_count -= 1
        existing.option_id = option.id
        option.votes_count += 1
    else:
        db.add(PollVote(poll_id=poll_id, option_id=option.id, voter_key=voter_key))
        option.votes_count += 1

    db.commit()
    db.refresh(poll)
    return {
        "id": poll.id,
        "question": poll.question,
        "total_votes": sum(o.votes_count for o in poll.options),
        "options": [{"id": o.id, "label": o.label, "votes_count": o.votes_count} for o in poll.options],
    }

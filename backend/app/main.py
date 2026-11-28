import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api import admin, auth, breaking_news, engagement, individual_news, media, moderation, notifications, presenters, production, public, stories
from app.core.config import get_settings
from app.db.session import Base, SessionLocal, engine
from app.models.production import RenderJob
from app.services.seed_demo import seed_initial_data

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Human-Presenter Television Comedy News Production Platform",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(public.router)
app.include_router(stories.router)
app.include_router(breaking_news.router)
app.include_router(individual_news.router)
app.include_router(engagement.router)
app.include_router(presenters.router)
app.include_router(production.router)
app.include_router(media.router)
app.include_router(notifications.router)
app.include_router(moderation.router)
app.include_router(admin.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "demo_mode": settings.DEMO_MODE,
        "ai_configured": settings.is_ai_configured,
        "storage_backend": settings.STORAGE_BACKEND,
    }


@app.websocket("/ws/renders/{job_id}")
async def render_progress_ws(websocket: WebSocket, job_id: str):
    await websocket.accept()
    try:
        while True:
            db = SessionLocal()
            try:
                job = db.query(RenderJob).filter(RenderJob.id == job_id).first()
                if not job:
                    await websocket.send_json({"error": "Render job not found"})
                    break
                await websocket.send_json(
                    {
                        "id": job.id,
                        "status": job.status,
                        "progress_percent": job.progress_percent,
                        "current_step": job.current_step,
                        "error_message": job.error_message,
                    }
                )
                if job.status in ("completed", "failed"):
                    break
            finally:
                db.close()
            await asyncio.sleep(1.0)
    except WebSocketDisconnect:
        pass

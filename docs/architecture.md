# FNN 24×7 – Architecture Overview

## Core Principle: Human-Led, AI-Assisted Broadcasts
FNN 24×7 strictly prohibits AI-generated anchor avatars, synthetic faces, or robotic voiceovers. All on-camera news presentation, reporting, interviewing, and panel commentary come from real human recordings (captured via Studio A's browser `MediaRecorder` API or uploaded prerecorded video).

## Logical Layers
1. **Frontend (`frontend/`)**: React + TypeScript + Vite + Tailwind CSS v4 + TanStack Query + React Hook Form + Zod.
   - Distinct workspaces: Public Network Website, Citizen User Portal, Presenter Portal, Studio A Recording Booth (teleprompter + camera/mic recorder), Editor Control Room, Administrator Console, and Broadcast Viewer.
2. **Backend API (`backend/`)**: FastAPI + SQLAlchemy 2.0 + Alembic + Argon2id + JWT + RBAC.
   - Enforces server-side RBAC (`user`, `presenter`, `editor`, `admin`), consent verification, file-signature validation, HMAC/S3 signed media URLs, 16-stage workflow state machine, and audit logging.
3. **Background Workers (`backend/app/workers/`)**: Celery + Redis for distributed rendering, with an automatic thread worker fallback when `USE_CELERY_WORKER=false` in local development.
4. **Video Production Engine (`video-engine/`)**:
   - **FFmpeg Pipeline (`video-engine/rendering/ffmpeg_pipeline.py`)**: Normalizes arbitrary source resolutions/framerates, frames portrait videos in 16:9 with blurred pillarbox backgrounds, composites Picture-in-Picture submitted media, overlays high-DPI broadcast lower-thirds/bugs/tickers, normalizes audio (`loudnorm`), concatenates segments into H.264/AAC MP4, and extracts thumbnails.
   - **Remotion Templates (`video-engine/remotion/`)**: TypeScript/React broadcast templates (`ChannelOpening`, `ChannelClosing`, `LowerThirdOverlay`) for animated channel opens, credits, and overlays.

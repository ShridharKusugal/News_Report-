# FNN 24×7 – Local & Production Setup Guide

## 1. Local Development Setup

### Prerequisites
- Python 3.11+ (tested on Python 3.14)
- Node.js 20+ & npm
- Optional: PostgreSQL 16, Redis 7, system FFmpeg (`imageio-ffmpeg` is bundled automatically in Python dependencies as fallback)

### Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

## 2. Docker Compose (PostgreSQL + Redis + Celery Worker + Nginx Frontend)
```bash
cp .env.example .env
docker compose up --build
```

## 3. Running Automated Tests
```bash
cd backend
.\.venv\Scripts\pytest -v
```

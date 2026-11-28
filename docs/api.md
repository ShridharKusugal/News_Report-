# FNN 24×7 – API Reference Summary

Interactive OpenAPI documentation is available at `http://localhost:8000/docs` when running the backend.

## Key Endpoint Groups
- **Auth (`/api/auth`)**: `POST /register`, `POST /login`, `POST /refresh`, `GET /me`, `GET /demo-info`
- **Public (`/api/public`)**: `GET /homepage`, `GET /categories`, `GET /presenters`, `GET /broadcasts`, `GET /broadcasts/{slug}`, `POST /broadcasts/{slug}/track-download`
- **Stories (`/api/stories`)**: `GET /`, `POST /`, `GET /{id}`, `POST /{id}/media`, `DELETE /{id}/media/{media_id}`, `POST /{id}/generate-script`, `PUT /{id}/script`, `POST /{id}/script/approve`, `POST /{id}/comments`
- **Presenters (`/api/presenters`)**: `GET /`, `PUT /me`, `GET /assignments`, `GET /assignments/{id}`, `POST /assignments/{id}/start`, `POST /assignments/{id}/recordings`
- **Production (`/api/production`)**: `GET /stories`, `POST /stories/{story_id}/programme`, `GET/PATCH /programmes/{id}`, `PUT /programmes/{id}/segments`, `POST /programmes/{id}/assignments`, `PUT /programmes/{id}/discussion`, `POST /recordings/{id}/review`, `POST /programmes/{id}/render`, `GET /render-jobs/{job_id}`, `POST /programmes/{id}/publish`
- **Media (`/api/media`)**: `GET /stream` (HMAC signed URL + HTTP `Range` streaming)
- **Notifications & Moderation**: `/api/notifications/*`, `POST /api/moderation/reports`
- **Admin (`/api/admin`)**: `/overview`, `/users`, `/users/{id}/roles`, `/presenters`, `/presenters/{id}/approval`, `/categories`, `/render-jobs`, `/moderation/{id}/resolve`, `/settings`, `/audit-logs`
- **WebSocket**: `WS /ws/renders/{job_id}`

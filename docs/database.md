# FNN 24×7 – Database Schema

All primary keys use UUID strings (`String(36)`) with foreign key constraints, indexes, `created_at`/`updated_at` timestamps, and soft deletion (`is_deleted`, `deleted_at`) on core entities.

## Tables
- `users`, `roles`, `user_roles`, `presenter_profiles`
- `news_categories`, `news_stories`, `story_media`, `consent_records`
- `news_scripts`, `script_versions`, `editorial_comments`
- `programmes`, `programme_segments`, `presenter_assignments`
- `discussion_sessions`, `discussion_participants`
- `recordings`, `recording_reviews`
- `render_jobs`, `final_broadcasts`
- `notifications`, `moderation_reports`, `audit_logs`, `system_settings`

Large video and image binaries are never stored in PostgreSQL; they are stored in private local signed storage or S3-compatible object storage with metadata and `storage_key` references in the database.

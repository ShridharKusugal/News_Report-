# FNN 24×7 – Friendship News Network

> **"YOUR FRIENDS. OUR HEADLINES. ZERO CREDIBILITY."**

A full-stack, human-presenter-led comedy television news production platform. Users submit funny friendship incidents with photos/videos, the AI editorial engine drafts editable TV scripts, real human anchors/reporters/panelists record their dialogues in Studio A (camera + teleprompter or prerecorded upload), editors review and sequence segments in the Control Room, and an automated FFmpeg + Remotion pipeline assembles the final broadcast.

## Key Guarantees
- **Real Human Presenters Only**: Zero AI avatars, synthetic faces, or robotic anchor TTS.
- **16-Stage Newsroom Pipeline**: From story submission and consent verification to script approval, recording lock/retake control, FFmpeg assembly, and final broadcast publishing.
- **Production Security**: Argon2id password hashing, JWT access/refresh tokens, server-side RBAC, file signature validation, HMAC/S3 signed media URLs, moderation/takedown workflows, and audit logs.

See [docs/setup.md](docs/setup.md) and [docs/architecture.md](docs/architecture.md) for full details.

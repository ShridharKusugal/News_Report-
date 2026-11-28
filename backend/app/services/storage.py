import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import BinaryIO

import boto3
from botocore.client import Config as BotoConfig
from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings
from app.core.security import sign_media_key

ALLOWED_IMAGE_MIMES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

ALLOWED_VIDEO_MIMES = {
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
    "video/webm": ".webm",
}

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".webm"}

ALLOWED_AUDIO_MIMES = {
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/aac": ".aac",
    "video/webm": ".webm",
}
ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".webm", ".ogg", ".m4a", ".aac"}


def sanitize_filename(name: str) -> str:
    base = os.path.basename(name or "upload")
    return re.sub(r"[^a-zA-Z0-9._-]", "_", base)[:120]


def validate_upload_header(header_bytes: bytes, ext: str, media_type: str) -> None:
    if len(header_bytes) < 4:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty or corrupted")
    if media_type == "image":
        if ext in (".jpg", ".jpeg") and not header_bytes.startswith(b"\xff\xd8\xff"):
            raise HTTPException(status_code=400, detail="File signature does not match JPEG image")
        if ext == ".png" and not header_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            raise HTTPException(status_code=400, detail="File signature does not match PNG image")
        if ext == ".webp" and not (header_bytes[:4] == b"RIFF" and header_bytes[8:12] == b"WEBP"):
            raise HTTPException(status_code=400, detail="File signature does not match WebP image")
    elif media_type == "video":
        if ext in (".mp4", ".mov") and b"ftyp" not in header_bytes[:32]:
            raise HTTPException(status_code=400, detail="File signature does not match MP4/MOV container")
        if ext == ".webm" and not header_bytes.startswith(b"\x1a\x45\xdf\xa3"):
            raise HTTPException(status_code=400, detail="File signature does not match WebM container")


class StorageService:
    def __init__(self) -> None:
        self.settings = get_settings()

    def _get_s3_client(self):
        return boto3.client(
            "s3",
            endpoint_url=self.settings.S3_ENDPOINT_URL or None,
            region_name=self.settings.S3_REGION,
            aws_access_key_id=self.settings.S3_ACCESS_KEY_ID,
            aws_secret_access_key=self.settings.S3_SECRET_ACCESS_KEY,
            config=BotoConfig(signature_version="s3v4"),
        )

    def validate_and_read_upload(
        self, upload: UploadFile, allow_images: bool = True, allow_videos: bool = True, is_recording: bool = False
    ) -> tuple[bytes, str, str, str]:
        filename = sanitize_filename(upload.filename or "media")
        ext = Path(filename).suffix.lower()
        mime = (upload.content_type or "").split(";")[0].strip().lower()

        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported file extension '{ext}'. Allowed: JPG, JPEG, PNG, WebP, MP4, MOV, WebM.",
            )

        media_type = ""
        if allow_images and (mime in ALLOWED_IMAGE_MIMES or ext in (".jpg", ".jpeg", ".png", ".webp")):
            media_type = "image"
            if mime and mime not in ALLOWED_IMAGE_MIMES:
                raise HTTPException(status_code=400, detail=f"Invalid image MIME type: {mime}")
            mime = mime or ("image/png" if ext == ".png" else "image/webp" if ext == ".webp" else "image/jpeg")
        elif allow_videos and (mime in ALLOWED_VIDEO_MIMES or ext in (".mp4", ".mov", ".webm")):
            media_type = "video"
            if mime and mime not in ALLOWED_VIDEO_MIMES:
                raise HTTPException(status_code=400, detail=f"Invalid video MIME type: {mime}")
            mime = mime or ("video/webm" if ext == ".webm" else "video/quicktime" if ext == ".mov" else "video/mp4")
        else:
            raise HTTPException(status_code=400, detail="Unsupported media type for this endpoint")

        data = upload.file.read()
        max_mb = (
            self.settings.MAX_RECORDING_MB
            if is_recording
            else (self.settings.MAX_UPLOAD_IMAGE_MB if media_type == "image" else self.settings.MAX_UPLOAD_VIDEO_MB)
        )
        if len(data) > max_mb * 1024 * 1024:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds {max_mb} MB limit",
            )

        validate_upload_header(data[:64], ext, media_type)
        return data, media_type, mime, filename

    def validate_and_read_audio_upload(self, upload: UploadFile) -> tuple[bytes, str, str]:
        filename = sanitize_filename(upload.filename or "anchor_narration.webm")
        ext = Path(filename).suffix.lower()
        mime = (upload.content_type or "").split(";")[0].strip().lower()

        if ext not in ALLOWED_AUDIO_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported audio extension '{ext}'. Allowed: WAV, MP3, WebM, OGG, M4A, AAC.",
            )
        if mime and mime not in ALLOWED_AUDIO_MIMES:
            raise HTTPException(status_code=400, detail=f"Invalid audio MIME type: {mime}")

        data = upload.file.read()
        if len(data) < 64:
            raise HTTPException(status_code=400, detail="Uploaded audio recording is empty or corrupted")
        if len(data) > 100 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Audio file exceeds 100 MB limit")

        if ext == ".wav" and not (data[:4] == b"RIFF" and data[8:12] == b"WAVE"):
            raise HTTPException(status_code=400, detail="File signature does not match WAV audio")
        if ext == ".ogg" and not data.startswith(b"OggS"):
            raise HTTPException(status_code=400, detail="File signature does not match OGG audio")

        resolved_mime = mime or ("audio/wav" if ext == ".wav" else "audio/mpeg" if ext == ".mp3" else "audio/webm")
        return data, resolved_mime, filename

    def save_bytes(self, folder: str, filename: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        clean_name = sanitize_filename(filename)
        storage_key = f"{folder.strip('/')}/{uuid.uuid4().hex}_{clean_name}"

        if self.settings.STORAGE_BACKEND == "s3":
            client = self._get_s3_client()
            client.put_object(
                Bucket=self.settings.S3_BUCKET_NAME,
                Key=storage_key,
                Body=data,
                ContentType=content_type,
            )
            return storage_key

        target_path = (self.settings.storage_root / storage_key).resolve()
        if not str(target_path).startswith(str(self.settings.storage_root)):
            raise HTTPException(status_code=400, detail="Invalid storage path")
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(data)
        return storage_key

    def save_file_from_path(self, folder: str, filename: str, source_path: Path, content_type: str) -> str:
        return self.save_bytes(folder, filename, source_path.read_bytes(), content_type=content_type)

    def resolve_local_path(self, storage_key: str) -> Path:
        candidate = (self.settings.storage_root / storage_key).resolve()
        if not str(candidate).startswith(str(self.settings.storage_root)):
            raise HTTPException(status_code=400, detail="Invalid storage key")
        return candidate

    def materialize_to_temp(self, storage_key: str, dest_path: Path) -> Path:
        if self.settings.STORAGE_BACKEND == "s3":
            client = self._get_s3_client()
            client.download_file(self.settings.S3_BUCKET_NAME, storage_key, str(dest_path))
            return dest_path
        local_path = self.resolve_local_path(storage_key)
        dest_path.write_bytes(local_path.read_bytes())
        return dest_path

    def get_signed_url(self, storage_key: str, download: bool = False, expires_seconds: int = 3600) -> str:
        if not storage_key:
            return ""
        if self.settings.STORAGE_BACKEND == "s3":
            client = self._get_s3_client()
            params = {"Bucket": self.settings.S3_BUCKET_NAME, "Key": storage_key}
            if download:
                params["ResponseContentDisposition"] = f'attachment; filename="{os.path.basename(storage_key)}"'
            return client.generate_presigned_url("get_object", Params=params, ExpiresIn=expires_seconds)

        expires_at = int((datetime.now(timezone.utc) + timedelta(seconds=expires_seconds)).timestamp())
        sig = sign_media_key(storage_key, expires_at, download=download)
        dl_flag = 1 if download else 0
        return f"/api/media/stream?key={storage_key}&expires={expires_at}&sig={sig}&download={dl_flag}"

    def delete_key(self, storage_key: str) -> None:
        if not storage_key:
            return
        if self.settings.STORAGE_BACKEND == "s3":
            client = self._get_s3_client()
            client.delete_object(Bucket=self.settings.S3_BUCKET_NAME, Key=storage_key)
            return
        path = self.resolve_local_path(storage_key)
        if path.exists():
            path.unlink()


storage_service = StorageService()

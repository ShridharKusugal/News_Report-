import mimetypes
import os
from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse, StreamingResponse

from app.core.security import verify_media_signature
from app.services.storage import storage_service

router = APIRouter(prefix="/api/media", tags=["media"])


@router.get("/stream")
def stream_signed_media(
    request: Request,
    key: str = Query(...),
    expires: int = Query(...),
    sig: str = Query(...),
    download: int = Query(0),
):
    is_dl = bool(download)
    if not verify_media_signature(key, expires, sig, download=is_dl):
        raise HTTPException(status_code=403, detail="Invalid or expired signed media URL")

    file_path = storage_service.resolve_local_path(key)
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(status_code=404, detail="Media file not found")

    mime_type, _ = mimetypes.guess_type(str(file_path))
    mime_type = mime_type or "application/octet-stream"
    file_size = file_path.stat().st_size

    if is_dl:
        return FileResponse(
            path=file_path,
            media_type=mime_type,
            filename=file_path.name,
        )

    range_header = request.headers.get("range")
    if range_header:
        # Support HTTP Range requests for HTML5 video scrubbing
        bytes_unit, range_spec = range_header.split("=", 1)
        if bytes_unit.strip().lower() == "bytes":
            start_str, end_str = range_spec.split("-", 1)
            start = int(start_str) if start_str else 0
            end = int(end_str) if end_str else file_size - 1
            end = min(end, file_size - 1)
            length = max(0, end - start + 1)

            def _iter_file():
                with open(file_path, "rb") as f:
                    f.seek(start)
                    remaining = length
                    while remaining > 0:
                        chunk = f.read(min(65536, remaining))
                        if not chunk:
                            break
                        remaining -= len(chunk)
                        yield chunk

            headers = {
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(length),
            }
            return StreamingResponse(_iter_file(), status_code=206, media_type=mime_type, headers=headers)

    return FileResponse(
        path=file_path,
        media_type=mime_type,
        headers={"Accept-Ranges": "bytes"},
    )

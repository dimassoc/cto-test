"""FastAPI application exposing attachment upload and download endpoints."""
from __future__ import annotations

import mimetypes
import uuid
from pathlib import Path
from typing import AsyncIterator, Optional

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .config import AppConfig, settings
from .database import (close_connection, current_timestamp, get_connection,
                       init_db, row_to_dict)

CHUNK_SIZE = 1024 * 1024  # 1 MiB


class AttachmentResponse(BaseModel):
    id: int
    notebook_id: str
    note_id: str
    attachment_type: str
    original_filename: str
    stored_filename: str
    relative_path: str
    mime_type: str
    size_bytes: int
    width: Optional[int]
    height: Optional[int]
    page_count: Optional[int]
    created_at: str


def get_settings() -> AppConfig:
    return settings


app = FastAPI(title="Attachment Service", version="1.0.0")


if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )


@app.on_event("startup")
async def on_startup() -> None:
    init_db()


@app.on_event("shutdown")
async def on_shutdown() -> None:
    close_connection()


def _validate_segment(segment: str, *, name: str) -> str:
    if not segment or not segment.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"{name} cannot be empty")
    cleaned = segment.strip()
    if cleaned in {".", ".."}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"{name} contains an invalid path segment")
    if any(sep in cleaned for sep in ("/", "\\")):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"{name} must not contain path separators")
    return cleaned


def _determine_mime(original_filename: str, provided: Optional[str]) -> str:
    guessed = mimetypes.guess_type(original_filename)[0]
    normalized = provided.split(";")[0].strip() if provided else None
    if normalized and guessed and normalized != guessed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Provided MIME type '{normalized}' does not match the file extension ({guessed})",
        )
    return normalized or guessed or "application/octet-stream"


async def _write_stream_to_disk(
    stream: AsyncIterator[bytes],
    destination: Path,
    *,
    max_bytes: int,
    size_error_message: str,
) -> int:
    bytes_written = 0
    try:
        with destination.open("wb") as output:
            async for chunk in stream:
                if not chunk:
                    continue
                bytes_written += len(chunk)
                if bytes_written > max_bytes:
                    raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=size_error_message)
                output.write(chunk)
    except HTTPException:
        raise
    except OSError as exc:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to store attachment on NAS") from exc
    return bytes_written


async def _uploadfile_iterator(upload_file) -> AsyncIterator[bytes]:  # type: ignore[no-untyped-def]
    try:
        while True:
            chunk = await upload_file.read(CHUNK_SIZE)
            if not chunk:
                break
            yield chunk
    finally:
        await upload_file.close()


def _build_storage_path(config: AppConfig, notebook_id: str, note_id: str, stored_filename: str) -> Path:
    base_path = config.nas_base_path
    storage_directory = base_path / notebook_id / note_id
    storage_directory.mkdir(parents=True, exist_ok=True)
    return storage_directory / stored_filename


def _generate_filename(original_filename: str) -> str:
    suffix = Path(original_filename).suffix
    return f"{uuid.uuid4().hex}{suffix}"


def _clean_original_filename(filename: str) -> str:
    cleaned = filename.replace("\\", "/").split("/")[-1].strip()
    return cleaned or "attachment"


def _collect_metadata(
    *,
    attachment_type: str,
    original_filename: str,
    stored_filename: str,
    relative_path: Path,
    mime_type: str,
    size_bytes: int,
    notebook_id: str,
    note_id: str,
) -> dict:
    timestamp = current_timestamp()
    return {
        "notebook_id": notebook_id,
        "note_id": note_id,
        "attachment_type": attachment_type,
        "original_filename": original_filename,
        "stored_filename": stored_filename,
        "relative_path": str(relative_path).replace("\\", "/"),
        "mime_type": mime_type,
        "size_bytes": size_bytes,
        "width": None,
        "height": None,
        "page_count": None,
        "created_at": timestamp,
    }


@app.post("/api/attachments/{notebook_id}/{note_id}", response_model=AttachmentResponse)
async def upload_attachment(
    notebook_id: str,
    note_id: str,
    request: Request,
    config: AppConfig = Depends(get_settings),
) -> AttachmentResponse:
    notebook_id = _validate_segment(notebook_id, name="notebook_id")
    note_id = _validate_segment(note_id, name="note_id")

    content_type = request.headers.get("content-type", "")
    attachment_type: Optional[str] = None
    original_filename: Optional[str] = None
    mime_type: Optional[str] = None

    stream: Optional[AsyncIterator[bytes]] = None

    if content_type.startswith("multipart/form-data"):
        form = await request.form()
        upload = form.get("file")
        if upload is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Multipart payload is missing 'file' field")
        original_filename = _clean_original_filename(upload.filename or "attachment")
        attachment_type = form.get("attachment_type") or "attachment"
        mime_type = getattr(upload, "content_type", None)
        stream = _uploadfile_iterator(upload)
    else:
        raw_filename = request.headers.get("X-Original-Filename")
        if not raw_filename:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                detail="Missing X-Original-Filename header for streamed uploads",
            )
        original_filename = _clean_original_filename(raw_filename)
        attachment_type = request.headers.get("X-Attachment-Type", "attachment")
        mime_type = request.headers.get("Content-Type")

        async def body_stream() -> AsyncIterator[bytes]:
            async for chunk in request.stream():
                yield chunk

        stream = body_stream()

    if stream is None:  # pragma: no cover - defensive guard
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="No attachment stream provided")

    attachment_type = _validate_segment(attachment_type, name="attachment_type")
    mime_type = _determine_mime(original_filename, mime_type)

    stored_filename = _generate_filename(original_filename)
    relative_path = Path(notebook_id) / note_id / stored_filename
    absolute_path = _build_storage_path(config, notebook_id, note_id, stored_filename)

    max_bytes = config.max_attachment_size_bytes
    size_error_message = f"Attachment exceeds maximum allowed size of {config.max_attachment_size_mb} MB"

    connection = get_connection()
    cursor = connection.cursor()
    size_bytes: int
    try:
        cursor.execute("BEGIN")
        size_bytes = await _write_stream_to_disk(stream, absolute_path, max_bytes=max_bytes, size_error_message=size_error_message)
        metadata = _collect_metadata(
            attachment_type=attachment_type,
            original_filename=original_filename,
            stored_filename=stored_filename,
            relative_path=relative_path,
            mime_type=mime_type,
            size_bytes=size_bytes,
            notebook_id=notebook_id,
            note_id=note_id,
        )
        cursor.execute(
            """
            INSERT INTO attachments (
                notebook_id, note_id, attachment_type, original_filename, stored_filename,
                relative_path, mime_type, size_bytes, width, height, page_count, created_at
            ) VALUES (:notebook_id, :note_id, :attachment_type, :original_filename, :stored_filename,
                     :relative_path, :mime_type, :size_bytes, :width, :height, :page_count, :created_at)
            """,
            metadata,
        )
        attachment_id = cursor.lastrowid
        connection.commit()
    except HTTPException:
        connection.rollback()
        if absolute_path.exists():
            absolute_path.unlink()
        raise
    except Exception as exc:  # pragma: no cover - defensive path
        connection.rollback()
        if absolute_path.exists():
            absolute_path.unlink()
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to persist attachment metadata") from exc

    metadata_record = {"id": attachment_id, **metadata}
    return AttachmentResponse(**metadata_record)


@app.get("/api/attachments/{attachment_id}")
async def download_attachment(
    attachment_id: int,
    notebook_id: str,
    note_id: str,
    config: AppConfig = Depends(get_settings),
):
    notebook_id = _validate_segment(notebook_id, name="notebook_id")
    note_id = _validate_segment(note_id, name="note_id")

    connection = get_connection()
    cursor = connection.cursor()
    row = cursor.execute(
        "SELECT * FROM attachments WHERE id = ?",
        (attachment_id,),
    ).fetchone()

    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Attachment not found")

    metadata = row_to_dict(row)
    if metadata["notebook_id"] != notebook_id or metadata["note_id"] != note_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Note does not have access to this attachment")

    file_path = Path(config.nas_base_path) / metadata["relative_path"]
    if not file_path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Attachment file is missing from NAS storage")

    return FileResponse(
        path=file_path,
        media_type=metadata["mime_type"],
        filename=metadata["original_filename"],
    )


@app.get("/api/attachments/{attachment_id}/metadata", response_model=AttachmentResponse)
async def get_attachment_metadata(attachment_id: int):
    connection = get_connection()
    cursor = connection.cursor()
    row = cursor.execute(
        "SELECT * FROM attachments WHERE id = ?",
        (attachment_id,),
    ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Attachment not found")
    metadata = row_to_dict(row)
    return AttachmentResponse(**metadata)

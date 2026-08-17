import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
import io

from app.database import get_db
from app.models.user import User
from app.models.message import Message, Attachment, MessageRecipient
from app.schemas.message import AttachmentResponse
from app.auth.dependencies import get_current_user, get_optional_user
from app.attachments.storage import storage_manager
from app.config import settings

router = APIRouter(prefix="/attachments", tags=["Attachments"])


@router.post(
    "/upload",
    response_model=AttachmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and encrypt an attachment for a message",
)
async def upload_attachment(
    message_id: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Verify sender owns message
    res = await db.execute(select(Message).where(Message.id == message_id))
    message = res.scalar_one_or_none()
    if not message:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Message not found"
        )
    if message.sender_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot attach files to a message you did not create",
        )

    # Validate mime type
    content_type = file.content_type or "application/octet-stream"
    # Basic check against allowed types if needed
    
    file_bytes = await file.read()
    if len(file_bytes) > settings.MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_FILE_SIZE_BYTES // (1024*1024)}MB",
        )

    attachment_id = str(uuid.uuid4())
    stored_path = await storage_manager.save_encrypted_file(attachment_id, file_bytes)

    attachment = Attachment(
        id=attachment_id,
        message_id=message.id,
        file_name=file.filename or "attachment",
        file_size=len(file_bytes),
        content_type=content_type,
        storage_path=stored_path,
        is_encrypted=True,
    )
    db.add(attachment)
    await db.commit()
    await db.refresh(attachment)

    return attachment


@router.get(
    "/{attachment_id}/download",
    summary="Download and decrypt a file attachment",
)
async def download_attachment(
    attachment_id: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(Attachment)
        .where(Attachment.id == attachment_id)
        .options(
            selectinload(Attachment.message).selectinload(Message.recipients),
        )
    )
    res = await db.execute(query)
    attachment = res.scalar_one_or_none()

    if not attachment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found"
        )

    message = attachment.message
    # Check authorization
    is_authorized = False
    if current_user:
        if message.sender_id == current_user.id:
            is_authorized = True
        elif any(r.recipient_user_id == current_user.id or r.recipient_email == current_user.email for r in message.recipients):
            is_authorized = True

    if not is_authorized and not current_user:
        # Check if message is accessible via public share link or active
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Authentication required to download this attachment",
        )

    try:
        decrypted_bytes = await storage_manager.read_decrypted_file(attachment.storage_path)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to decrypt attachment",
        )

    return StreamingResponse(
        io.BytesIO(decrypted_bytes),
        media_type=attachment.content_type,
        headers={
            "Content-Disposition": f'attachment; filename="{attachment.file_name}"',
            "Content-Length": str(len(decrypted_bytes)),
        },
    )

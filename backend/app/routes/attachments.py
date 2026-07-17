"""
Task attachment routes for file upload, download, and management.

APIs:
- GET /api/tasks/{task_id}/attachments - List attachments
- POST /api/tasks/{task_id}/attachments - Upload attachment
- GET /api/tasks/attachments/{attachment_id}/download - Download file
- DELETE /api/tasks/attachments/{attachment_id} - Delete attachment
"""

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import List
import os

from ..database import get_db
from ..models import Task, TaskAttachment, User
from ..schemas import TaskAttachmentResponse, TaskAttachmentListResponse
from ..security import get_current_user
from ..authorization import has_admin_access
from ..timezone_utils import get_utc_now
from ..attachment_utils import (
    validate_file,
    get_stored_filename,
    get_content_type,
    get_file_path,
    ensure_upload_directory,
)

router = APIRouter(prefix="/api/tasks", tags=["attachments"])


def is_admin(current_user: User) -> bool:
    """Check if user is admin"""
    return has_admin_access(current_user)


def is_task_creator(task: Task, current_user: User) -> bool:
    """Check if user created the task"""
    return task.created_by_id == current_user.id or task.caller == current_user.full_name


def is_task_assigned(task: Task, current_user: User) -> bool:
    """Check if task is assigned to user"""
    return task.assigned_to_id == current_user.id or task.assigned_to == current_user.full_name


def can_access_task(task: Task, current_user: User) -> bool:
    """Check if user can access task (view/comment/attach)"""
    return (
        is_admin(current_user) or
        is_task_creator(task, current_user) or
        is_task_assigned(task, current_user)
    )


@router.get("/{task_id}/attachments", response_model=TaskAttachmentListResponse)
def get_task_attachments(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get all non-deleted attachments for a task.

    Rules:
    - User must be admin, task creator, or assigned employee
    - Returns only non-deleted attachments
    - Sorted by created_at descending (newest first)
    """
    # Check if task exists
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Check if user can access this task
    if not can_access_task(task, current_user):
        raise HTTPException(status_code=403, detail="Not allowed to view attachments on this task")

    # Get non-deleted attachments
    attachments = db.query(TaskAttachment).filter(
        TaskAttachment.task_id == task_id,
        TaskAttachment.is_deleted == False
    ).order_by(TaskAttachment.created_at.desc()).all()

    # Build response with user details
    attachment_responses = []
    for attachment in attachments:
        user = db.query(User).filter(User.id == attachment.uploaded_by_id).first()
        attachment_responses.append(TaskAttachmentResponse(
            id=attachment.id,
            task_id=attachment.task_id,
            uploaded_by_id=attachment.uploaded_by_id,
            uploaded_by_name=user.full_name if user else "Unknown",
            original_filename=attachment.original_filename,
            file_size=attachment.file_size,
            content_type=attachment.content_type,
            created_at=attachment.created_at
        ))

    return TaskAttachmentListResponse(
        total=len(attachment_responses),
        attachments=attachment_responses
    )


@router.post("/{task_id}/attachments", response_model=TaskAttachmentResponse)
def upload_task_attachment(
    task_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Upload an attachment to a task.

    Rules:
    - User must be admin, task creator, or assigned employee
    - File must have allowed type (PDF, PNG, JPG, etc.)
    - File must be under 10 MB
    - File is stored with unique name, metadata saved in DB
    """
    # Check if task exists
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Check if user can access this task
    if not can_access_task(task, current_user):
        raise HTTPException(status_code=403, detail="Not allowed to upload attachments on this task")

    # Validate file
    if not file or not file.filename:
        raise HTTPException(status_code=400, detail="File is required")

    # Read file data
    file_data = file.file.read()
    file_size = len(file_data)

    # Validate file type and size
    is_valid, error_msg = validate_file(file.filename, file_size)
    if not is_valid:
        raise HTTPException(status_code=400, detail=error_msg)

    # Generate safe stored filename
    stored_filename = get_stored_filename(file.filename)
    file_path = get_file_path(stored_filename)

    # Ensure upload directory exists
    try:
        ensure_upload_directory()
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Upload directory error: {str(e)}")

    # Save file to disk
    try:
        with open(file_path, 'wb') as f:
            f.write(file_data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {str(e)}")

    # Get content type
    content_type = get_content_type(file.filename)

    # Create attachment record
    attachment = TaskAttachment(
        task_id=task_id,
        uploaded_by_id=current_user.id,
        original_filename=file.filename,
        stored_filename=stored_filename,
        file_path=file_path,
        file_size=file_size,
        content_type=content_type,
        is_deleted=False,
        created_at=get_utc_now()
    )

    db.add(attachment)
    db.commit()
    db.refresh(attachment)

    return TaskAttachmentResponse(
        id=attachment.id,
        task_id=attachment.task_id,
        uploaded_by_id=attachment.uploaded_by_id,
        uploaded_by_name=current_user.full_name,
        original_filename=attachment.original_filename,
        file_size=attachment.file_size,
        content_type=attachment.content_type,
        created_at=attachment.created_at
    )


@router.get("/attachments/{attachment_id}/download")
def download_attachment(
    attachment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Download an attachment file.

    Rules:
    - Attachment must exist and not be deleted
    - Related task must exist
    - User must be able to access the task
    - Returns file using FileResponse
    """
    # Get attachment
    attachment = db.query(TaskAttachment).filter(TaskAttachment.id == attachment_id).first()
    if not attachment:
        raise HTTPException(status_code=404, detail="Attachment not found")

    # Check if attachment is deleted
    if attachment.is_deleted:
        raise HTTPException(status_code=404, detail="Attachment not found")

    # Get related task
    task = db.query(Task).filter(Task.id == attachment.task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Check if user can access this task
    if not can_access_task(task, current_user):
        raise HTTPException(status_code=403, detail="Not allowed to download this attachment")

    # Check if file exists on disk
    if not os.path.exists(attachment.file_path):
        raise HTTPException(status_code=404, detail="File not found on server")

    # Return file
    return FileResponse(
        path=attachment.file_path,
        media_type=attachment.content_type,
        filename=attachment.original_filename
    )


@router.delete("/attachments/{attachment_id}")
def delete_attachment(
    attachment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Soft delete an attachment.

    Rules:
    - Attachment must exist and not already be deleted
    - Only admin or uploader can delete
    - Sets is_deleted=true, deleted_at, deleted_by_id
    - File is NOT physically deleted from disk
    """
    # Get attachment
    attachment = db.query(TaskAttachment).filter(TaskAttachment.id == attachment_id).first()
    if not attachment:
        raise HTTPException(status_code=404, detail="Attachment not found")

    # Check if already deleted
    if attachment.is_deleted:
        raise HTTPException(status_code=404, detail="Attachment not found")

    # Check permission: uploader or admin only
    is_uploader = attachment.uploaded_by_id == current_user.id
    if not is_uploader and not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Not allowed to delete this attachment")

    # Soft delete
    attachment.is_deleted = True
    attachment.deleted_at = get_utc_now()
    attachment.deleted_by_id = current_user.id

    db.commit()

    return {
        "success": True,
        "message": "Attachment deleted successfully"
    }

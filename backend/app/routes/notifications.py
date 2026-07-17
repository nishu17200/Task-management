from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Notification, User
from ..schemas import NotificationResponse, UnreadCountResponse
from ..security import get_current_user
from typing import List, Optional
from datetime import datetime, timezone

router = APIRouter(tags=["notifications"])


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notification_type: str = "SYSTEM",
    reference_type: Optional[str] = None,
    reference_id: Optional[int] = None
) -> Notification:
    """
    Helper function to create a notification for a user.

    Safe to use in any route handler. Does not raise on failure.

    Args:
        db: Database session
        user_id: User to notify
        title: Notification title
        message: Notification message
        notification_type: Type of notification (BIRTHDAY, ATTENDANCE_REQUEST, TASK, COMMENT, ATTACHMENT, SYSTEM)
        reference_type: Type of referenced object (attendance_request, task, task_comment, task_attachment, birthday, system)
        reference_id: ID of referenced object

    Returns:
        Notification object or None if creation failed
    """
    try:
        notification = Notification(
            user_id=user_id,
            title=title,
            message=message,
            notification_type=notification_type,
            reference_type=reference_type,
            reference_id=reference_id,
            is_read=False,
            created_at=datetime.now(timezone.utc)
        )
        db.add(notification)
        db.commit()
        db.refresh(notification)
        return notification
    except Exception as e:
        db.rollback()
        print(f"[WARNING] Failed to create notification for user {user_id}: {str(e)}")
        return None


@router.get("/", response_model=List[NotificationResponse])
def get_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    unread_only: bool = Query(False),
    limit: int = Query(50, ge=1, le=500)
):
    """
    Get notifications for current user.

    - JWT required
    - Returns only current user's notifications
    - Sorted by created_at descending (latest first)
    - Optional filters: unread_only, limit
    """
    query = db.query(Notification).filter(
        Notification.user_id == current_user.id
    )

    if unread_only:
        query = query.filter(Notification.is_read == False)

    notifications = query.order_by(Notification.created_at.desc()).limit(limit).all()

    return notifications


@router.get("/unread-count", response_model=UnreadCountResponse)
def get_unread_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get count of unread notifications for current user.

    - JWT required
    - Returns only unread count for current user
    """
    count = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).count()

    return UnreadCountResponse(unread_count=count)


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Mark a single notification as read.

    - JWT required
    - User can only mark own notifications
    - Sets read_at to current UTC datetime
    - Safe to call on already-read notifications
    """
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id
    ).first()

    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found"
        )

    if not notification.is_read:
        notification.is_read = True
        notification.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notification)

    return notification


@router.patch("/mark-all-read", response_model=dict)
def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Mark all unread notifications as read for current user.

    - JWT required
    - Updates only current user's unread notifications
    - Sets read_at to current UTC datetime
    """
    now = datetime.now(timezone.utc)

    notifications = db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read == False
    ).all()

    count = len(notifications)

    for notification in notifications:
        notification.is_read = True
        notification.read_at = now

    db.commit()

    return {
        "success": True,
        "marked_count": count,
        "message": f"Marked {count} notifications as read"
    }


@router.delete("/{notification_id}", response_model=dict)
def delete_notification(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Delete a notification.

    - JWT required
    - User can only delete own notifications
    - Soft or hard delete safe either way
    """
    notification = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.user_id == current_user.id
    ).first()

    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found"
        )

    db.delete(notification)
    db.commit()

    return {
        "success": True,
        "message": "Notification deleted"
    }

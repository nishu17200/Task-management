"""
Birthday Routes

Admin-only endpoints for manual birthday processing and management.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from pydantic import BaseModel

from ..database import get_db
from ..models import User
from ..security import require_admin
from ..birthday_helpers import process_today_birthdays

router = APIRouter(tags=["birthdays"])


class BirthdayProcessResponse(BaseModel):
    """Response from birthday processing endpoint"""
    birthday_count: int
    emails_sent: int
    emails_skipped: int
    emails_failed: int
    notifications_created: int
    notifications_skipped: int


@router.post("/process-today", response_model=BirthdayProcessResponse)
def process_today_birthdays_endpoint(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Manually process and send today's birthday emails and notifications.

    Admin only endpoint.

    Triggers:
    1. Birthday emails to employees with birthdays today
    2. Birthday notifications to all active users
    3. Duplicate prevention for same day re-runs

    Args:
        admin: Current admin user (required)
        db: Database session

    Returns:
        BirthdayProcessResponse with counts:
        - birthday_count: Number of users with birthdays today
        - emails_sent: Birthday emails successfully sent
        - emails_skipped: Birthday emails skipped (duplicates)
        - emails_failed: Birthday emails that failed
        - notifications_created: Birthday notifications created
        - notifications_skipped: Birthday notifications skipped (duplicates)
    """
    result = process_today_birthdays(db)

    return BirthdayProcessResponse(
        birthday_count=result["birthday_count"],
        emails_sent=result["emails_sent"],
        emails_skipped=result["emails_skipped"],
        emails_failed=result["emails_failed"],
        notifications_created=result["notifications_created"],
        notifications_skipped=result["notifications_skipped"],
    )

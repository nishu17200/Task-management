"""
Birthday Processing Helper Functions

Handles automatic birthday email and notification processing.
"""

import os
from datetime import datetime, date, timezone, timedelta
import pytz
from typing import Dict, List
from sqlalchemy.orm import Session

from .models import User, UserStatus, Notification, EmailLog
from .email_helpers import send_templated_email, has_email_been_sent
from .email_templates import EmailTemplates

# Timezone configuration
APP_TIMEZONE = os.getenv("APP_TIMEZONE", "Asia/Kolkata")


def get_today_local_date() -> date:
    """
    Get today's date in the configured app timezone.

    Returns:
        date: Today's date in APP_TIMEZONE
    """
    tz = pytz.timezone(APP_TIMEZONE)
    local_now = datetime.now(tz)
    return local_now.date()


def process_today_birthdays(db: Session) -> Dict:
    """
    Process all birthdays for today.

    Logic:
    1. Get today's local date
    2. Find active users with birthdays today (match month/day only)
    3. For each birthday user:
       - Send birthday email (if not already sent today)
       - Create birthday notifications for all active users (if not already created today)

    Args:
        db: Database session

    Returns:
        Dict with:
        - birthday_count: Number of users with birthdays today
        - emails_sent: Number of birthday emails sent
        - emails_skipped: Number of birthday emails skipped (duplicates)
        - emails_failed: Number of birthday emails failed
        - notifications_created: Total birthday notifications created
        - notifications_skipped: Total birthday notifications skipped (duplicates)
    """
    today = get_today_local_date()
    today_str = today.strftime("%Y-%m-%d")

    # Get all active users with non-null DOB
    all_active_users = db.query(User).filter(
        User.status == UserStatus.ACTIVE,
        User.date_of_birth.isnot(None)
    ).all()

    # Find birthday users (match month and day only)
    birthday_users = []
    for user in all_active_users:
        if user.date_of_birth.month == today.month and user.date_of_birth.day == today.day:
            birthday_users.append(user)

    # Track results
    result = {
        "birthday_count": len(birthday_users),
        "emails_sent": 0,
        "emails_skipped": 0,
        "emails_failed": 0,
        "notifications_created": 0,
        "notifications_skipped": 0,
    }

    # Process each birthday user
    for birthday_user in birthday_users:
        # ===== SEND BIRTHDAY EMAIL =====
        if birthday_user.email:
            # Check if already sent today
            already_sent = has_email_been_sent(
                db=db,
                template_type="BIRTHDAY_WISH",
                user_id=birthday_user.id,
                reference_type="birthday",
                reference_id=birthday_user.id,
                date_key=today_str
            )

            if already_sent:
                result["emails_skipped"] += 1
            else:
                # Send birthday email
                email_result = send_templated_email(
                    db=db,
                    email_to=birthday_user.email,
                    template_type="BIRTHDAY_WISH",
                    user_id=birthday_user.id,
                    reference_type="birthday",
                    reference_id=birthday_user.id,
                    date_key=today_str,
                    employee_name=birthday_user.full_name
                )

                if email_result["success"]:
                    result["emails_sent"] += 1
                else:
                    result["emails_failed"] += 1

        # ===== CREATE BIRTHDAY NOTIFICATIONS =====
        # Create notification for all active users
        for recipient_user in all_active_users:
            # Check if notification already created for this recipient/birthday user/date
            already_notified = db.query(Notification).filter(
                Notification.user_id == recipient_user.id,
                Notification.notification_type == "BIRTHDAY",
                Notification.reference_type == "birthday",
                Notification.reference_id == birthday_user.id,
                Notification.date_key == today_str
            ).first() is not None

            if already_notified:
                result["notifications_skipped"] += 1
            else:
                try:
                    notification = Notification(
                        user_id=recipient_user.id,
                        title=f"Today is {birthday_user.full_name}'s birthday 🎂",
                        message=f"Wish {birthday_user.full_name} a very Happy Birthday!",
                        notification_type="BIRTHDAY",
                        reference_type="birthday",
                        reference_id=birthday_user.id,
                        date_key=today_str,
                        is_read=False,
                        created_at=datetime.now(timezone.utc)
                    )
                    db.add(notification)
                    db.commit()
                    result["notifications_created"] += 1
                except Exception as e:
                    db.rollback()
                    print(f"[ERROR] Failed to create notification for user {recipient_user.id}: {str(e)}")
                    # Continue with other users instead of crashing

    return result


def check_today_birthdays(db: Session) -> List[Dict]:
    """
    Get list of all users with birthdays today.

    Used for display in birthday calendar or reports.

    Args:
        db: Database session

    Returns:
        List of dicts with user info:
        - id
        - full_name
        - email
        - team
        - day (day of month)
        - month (month number)
    """
    today = get_today_local_date()

    all_active_users = db.query(User).filter(
        User.status == UserStatus.ACTIVE,
        User.date_of_birth.isnot(None)
    ).all()

    birthday_users = []
    for user in all_active_users:
        if user.date_of_birth.month == today.month and user.date_of_birth.day == today.day:
            birthday_users.append({
                "id": user.id,
                "full_name": user.full_name,
                "email": user.email,
                "team": user.team,
                "day": user.date_of_birth.day,
                "month": user.date_of_birth.month,
            })

    return birthday_users

"""
Email Helper Functions

Provides reusable functions for sending templated emails and managing email logs.
"""

from datetime import datetime, timezone
from typing import Optional, Dict, Tuple
from sqlalchemy.orm import Session
from .models import EmailLog
from .email_service import email_service
from .email_templates import EmailTemplates


def send_templated_email(
    db: Session,
    email_to: str,
    template_type: str,
    user_id: Optional[int] = None,
    reference_type: Optional[str] = None,
    reference_id: Optional[int] = None,
    date_key: Optional[str] = None,
    **template_kwargs
) -> Dict[str, bool | str]:
    """
    Send an email using a template and log the result.

    Args:
        db: Database session
        email_to: Email address to send to
        template_type: Type of template (BIRTHDAY_WISH, ATTENDANCE_REQUEST_APPROVED, etc.)
        user_id: Optional user ID to associate with the log
        reference_type: Optional reference type (attendance_request, task, etc.)
        reference_id: Optional reference ID
        date_key: Optional date key for duplicate prevention (format: YYYY-MM-DD)
        **template_kwargs: Additional kwargs to pass to template generator

    Returns:
        Dict with keys:
            - success: bool indicating if email was sent
            - message: str describing the result
            - email_log_id: Optional int if log was created
    """
    try:
        # Generate template
        try:
            subject, body = EmailTemplates.get_template(template_type, **template_kwargs)
        except ValueError as e:
            return {
                "success": False,
                "message": f"Invalid template type: {str(e)}"
            }

        # Create email log with PENDING status
        email_log = EmailLog(
            user_id=user_id,
            email_to=email_to,
            subject=subject,
            template_type=template_type,
            reference_type=reference_type,
            reference_id=reference_id,
            date_key=date_key,
            status="PENDING",
            created_at=datetime.now(timezone.utc)
        )

        db.add(email_log)
        db.flush()
        log_id = email_log.id

        # Try sending email
        try:
            email_sent = email_service.send_templated_email(
                email=email_to,
                subject=subject,
                body=body
            )

            if email_sent:
                email_log.status = "SENT"
                email_log.sent_at = datetime.now(timezone.utc)
                db.commit()
                return {
                    "success": True,
                    "message": f"Email sent to {email_to}",
                    "email_log_id": log_id
                }
            else:
                email_log.status = "FAILED"
                email_log.error_message = "Email service returned false (SMTP not configured or fallback mode)"
                db.commit()
                return {
                    "success": False,
                    "message": "Email service failed (fallback mode or SMTP not configured)",
                    "email_log_id": log_id
                }

        except Exception as e:
            error_msg = str(e)
            email_log.status = "FAILED"
            email_log.error_message = error_msg
            db.commit()
            return {
                "success": False,
                "message": f"Email service error: {error_msg}",
                "email_log_id": log_id
            }

    except Exception as e:
        # If we can't even log the email, return error
        return {
            "success": False,
            "message": f"Failed to send email: {str(e)}"
        }


def has_email_been_sent(
    db: Session,
    template_type: str,
    user_id: Optional[int] = None,
    reference_type: Optional[str] = None,
    reference_id: Optional[int] = None,
    date_key: Optional[str] = None
) -> bool:
    """
    Check if an email of this type has already been sent.

    Useful for preventing duplicate emails (e.g., birthday emails on the same day).

    Args:
        db: Database session
        template_type: Type of template
        user_id: Optional user ID
        reference_type: Optional reference type
        reference_id: Optional reference ID
        date_key: Optional date key (format: YYYY-MM-DD)

    Returns:
        True if a SENT email with matching criteria exists, False otherwise
    """
    try:
        query = db.query(EmailLog).filter(
            EmailLog.template_type == template_type,
            EmailLog.status == "SENT"
        )

        if user_id is not None:
            query = query.filter(EmailLog.user_id == user_id)

        if reference_type is not None:
            query = query.filter(EmailLog.reference_type == reference_type)

        if reference_id is not None:
            query = query.filter(EmailLog.reference_id == reference_id)

        if date_key is not None:
            query = query.filter(EmailLog.date_key == date_key)

        return query.first() is not None

    except Exception as e:
        print(f"[ERROR] Failed to check email history: {str(e)}")
        return False


def get_email_logs(
    db: Session,
    status: Optional[str] = None,
    template_type: Optional[str] = None,
    limit: int = 50
) -> list:
    """
    Get email logs with optional filters.

    Args:
        db: Database session
        status: Optional status filter (PENDING, SENT, FAILED, SKIPPED)
        template_type: Optional template type filter
        limit: Maximum number of logs to return

    Returns:
        List of EmailLog objects
    """
    try:
        query = db.query(EmailLog)

        if status:
            query = query.filter(EmailLog.status == status)

        if template_type:
            query = query.filter(EmailLog.template_type == template_type)

        return query.order_by(EmailLog.created_at.desc()).limit(limit).all()

    except Exception as e:
        print(f"[ERROR] Failed to get email logs: {str(e)}")
        return []

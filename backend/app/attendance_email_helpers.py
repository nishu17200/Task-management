"""
Attendance Request Email and Notification Helpers

Handles sending approval/rejection emails and creating notifications
for attendance requests (WFH, HALF_DAY, LEAVE, OTHER).
"""

from datetime import date, datetime, timezone
from typing import Dict, Optional, Tuple
from sqlalchemy.orm import Session

from .models import User, AttendanceRequest, Notification, EmailLog
from .email_helpers import send_templated_email, has_email_been_sent


def send_approval_email_and_notification(
    db: Session,
    request: AttendanceRequest,
    admin_remark: Optional[str] = None
) -> Dict[str, str]:
    """
    Send approval email and create notification for attendance request.

    Args:
        db: Database session
        request: AttendanceRequest object
        admin_remark: Optional remark from admin

    Returns:
        Dict with:
        - email_status: SENT, FAILED, or SKIPPED (if duplicate)
        - notification_status: CREATED, FAILED, or SKIPPED (if duplicate)
    """
    result = {
        "email_status": "SKIPPED",
        "notification_status": "SKIPPED"
    }

    try:
        # Get employee
        employee = db.query(User).filter(User.id == request.user_id).first()
        if not employee:
            result["email_status"] = "FAILED"
            result["notification_status"] = "FAILED"
            return result

        # Format request date for email
        request_date_str = request.request_date.strftime("%Y-%m-%d")
        remark_text = admin_remark if admin_remark else "No remark provided."

        # ===== SEND APPROVAL EMAIL =====
        # Check if approval email already sent for this request
        already_sent = has_email_been_sent(
            db=db,
            template_type="ATTENDANCE_REQUEST_APPROVED",
            user_id=employee.id,
            reference_type="attendance_request",
            reference_id=request.id
        )

        if already_sent:
            result["email_status"] = "SKIPPED"
        else:
            email_result = send_templated_email(
                db=db,
                email_to=employee.email,
                template_type="ATTENDANCE_REQUEST_APPROVED",
                user_id=employee.id,
                reference_type="attendance_request",
                reference_id=request.id,
                employee_name=employee.full_name,
                request_type=request.request_type,
                request_date=request_date_str,
                admin_remark=remark_text
            )
            result["email_status"] = "SENT" if email_result["success"] else "FAILED"

        # ===== CREATE APPROVAL NOTIFICATION =====
        # Check if notification already created for this request
        notification_exists = db.query(Notification).filter(
            Notification.user_id == employee.id,
            Notification.notification_type == "ATTENDANCE_REQUEST",
            Notification.reference_type == "attendance_request",
            Notification.reference_id == request.id
        ).first() is not None

        if notification_exists:
            result["notification_status"] = "SKIPPED"
        else:
            try:
                notification = Notification(
                    user_id=employee.id,
                    title=f"Your {request.request_type} request was approved",
                    message=f"Your {request.request_type} request for {request_date_str} was approved. Remark: {remark_text}",
                    notification_type="ATTENDANCE_REQUEST",
                    reference_type="attendance_request",
                    reference_id=request.id,
                    is_read=False,
                    created_at=datetime.now(timezone.utc)
                )
                db.add(notification)
                db.commit()
                result["notification_status"] = "CREATED"
            except Exception as e:
                db.rollback()
                print(f"[ERROR] Failed to create approval notification for request {request.id}: {str(e)}")
                result["notification_status"] = "FAILED"

    except Exception as e:
        print(f"[ERROR] Failed in approval email/notification for request {request.id}: {str(e)}")
        result["email_status"] = "FAILED"
        result["notification_status"] = "FAILED"

    return result


def send_rejection_email_and_notification(
    db: Session,
    request: AttendanceRequest,
    admin_remark: Optional[str] = None
) -> Dict[str, str]:
    """
    Send rejection email and create notification for attendance request.

    Args:
        db: Database session
        request: AttendanceRequest object
        admin_remark: Optional remark/reason from admin

    Returns:
        Dict with:
        - email_status: SENT, FAILED, or SKIPPED (if duplicate)
        - notification_status: CREATED, FAILED, or SKIPPED (if duplicate)
    """
    result = {
        "email_status": "SKIPPED",
        "notification_status": "SKIPPED"
    }

    try:
        # Get employee
        employee = db.query(User).filter(User.id == request.user_id).first()
        if not employee:
            result["email_status"] = "FAILED"
            result["notification_status"] = "FAILED"
            return result

        # Format request date for email
        request_date_str = request.request_date.strftime("%Y-%m-%d")
        reason_text = admin_remark if admin_remark else "No reason provided."

        # ===== SEND REJECTION EMAIL =====
        # Check if rejection email already sent for this request
        already_sent = has_email_been_sent(
            db=db,
            template_type="ATTENDANCE_REQUEST_REJECTED",
            user_id=employee.id,
            reference_type="attendance_request",
            reference_id=request.id
        )

        if already_sent:
            result["email_status"] = "SKIPPED"
        else:
            email_result = send_templated_email(
                db=db,
                email_to=employee.email,
                template_type="ATTENDANCE_REQUEST_REJECTED",
                user_id=employee.id,
                reference_type="attendance_request",
                reference_id=request.id,
                employee_name=employee.full_name,
                request_type=request.request_type,
                request_date=request_date_str,
                admin_remark=reason_text
            )
            result["email_status"] = "SENT" if email_result["success"] else "FAILED"

        # ===== CREATE REJECTION NOTIFICATION =====
        # Check if notification already created for this request
        notification_exists = db.query(Notification).filter(
            Notification.user_id == employee.id,
            Notification.notification_type == "ATTENDANCE_REQUEST",
            Notification.reference_type == "attendance_request",
            Notification.reference_id == request.id
        ).first() is not None

        if notification_exists:
            result["notification_status"] = "SKIPPED"
        else:
            try:
                notification = Notification(
                    user_id=employee.id,
                    title=f"Your {request.request_type} request was rejected",
                    message=f"Your {request.request_type} request for {request_date_str} was rejected. Reason: {reason_text}",
                    notification_type="ATTENDANCE_REQUEST",
                    reference_type="attendance_request",
                    reference_id=request.id,
                    is_read=False,
                    created_at=datetime.now(timezone.utc)
                )
                db.add(notification)
                db.commit()
                result["notification_status"] = "CREATED"
            except Exception as e:
                db.rollback()
                print(f"[ERROR] Failed to create rejection notification for request {request.id}: {str(e)}")
                result["notification_status"] = "FAILED"

    except Exception as e:
        print(f"[ERROR] Failed in rejection email/notification for request {request.id}: {str(e)}")
        result["email_status"] = "FAILED"
        result["notification_status"] = "FAILED"

    return result

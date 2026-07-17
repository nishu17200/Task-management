"""
Email Routes

Optional admin-only APIs for testing and viewing email logs.
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User
from ..schemas import EmailTestRequest, EmailTestResponse, EmailLogResponse
from ..security import require_admin
from ..email_helpers import send_templated_email, get_email_logs
from typing import List, Optional

router = APIRouter(tags=["email"])


@router.post("/test", response_model=EmailTestResponse)
def test_email(
    request: EmailTestRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Send a test email (Admin only).

    Sends a SYSTEM_TEST email to verify email service is working.
    Creates an entry in email_logs for tracking.

    Args:
        request: Contains email_to address
        admin: Current admin user (required)
        db: Database session

    Returns:
        EmailTestResponse with success status and email log ID
    """
    result = send_templated_email(
        db=db,
        email_to=request.email_to,
        template_type="SYSTEM_TEST",
        user_id=admin.id
    )

    return EmailTestResponse(
        success=result["success"],
        message=result["message"],
        email_log_id=result.get("email_log_id")
    )


@router.get("/logs", response_model=List[EmailLogResponse])
def get_email_logs_api(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    status: Optional[str] = Query(None),
    template_type: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=500)
):
    """
    Get email logs (Admin only).

    Returns email logs with optional filtering by status and template type.

    Args:
        admin: Current admin user (required)
        db: Database session
        status: Optional status filter (PENDING, SENT, FAILED, SKIPPED)
        template_type: Optional template type filter
        limit: Maximum number of logs to return (default 50, max 500)

    Returns:
        List of EmailLogResponse objects sorted by created_at descending
    """
    logs = get_email_logs(
        db=db,
        status=status,
        template_type=template_type,
        limit=limit
    )

    return logs

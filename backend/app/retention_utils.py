"""
Retention utilities for attendance and history data.

Policy:
- Keep the latest 3 calendar months of attendance/history records.
- Delete records older than the cutoff during backend startup.
- Keep the cutoff date itself, so "past 3 months" is inclusive.
"""

from calendar import monthrange
from datetime import date, datetime, time
from typing import Optional
import logging

from sqlalchemy.orm import Session

from .models import AttendanceRecord, AttendanceRequest, TaskStateHistory
from .timezone_utils import get_today_ist

logger = logging.getLogger(__name__)

RETENTION_MONTHS = 3


def subtract_months(value: date, months: int) -> date:
    """Subtract calendar months while clamping to the target month's last day."""
    month_index = value.month - months - 1
    year = value.year + month_index // 12
    month = month_index % 12 + 1
    day = min(value.day, monthrange(year, month)[1])
    return date(year, month, day)


def get_retention_cutoff(today: Optional[date] = None) -> date:
    """Return the inclusive retention cutoff date for the configured policy."""
    reference_date = today or get_today_ist()
    return subtract_months(reference_date, RETENTION_MONTHS)


def cleanup_old_attendance_and_history(db: Session, today: Optional[date] = None) -> dict:
    """
    Delete attendance and task state history records older than 3 calendar months.

    Returns:
        dict with deleted counts, cutoff date, success flag, and optional error.
    """
    cutoff_date = get_retention_cutoff(today)
    cutoff_datetime = datetime.combine(cutoff_date, time.min)

    result = {
        "cutoff_date": cutoff_date,
        "attendance_records_deleted": 0,
        "attendance_requests_deleted": 0,
        "task_state_history_deleted": 0,
        "success": False,
        "error": None,
    }

    try:
        result["attendance_records_deleted"] = db.query(AttendanceRecord).filter(
            AttendanceRecord.date < cutoff_date
        ).delete(synchronize_session=False)

        result["attendance_requests_deleted"] = db.query(AttendanceRequest).filter(
            AttendanceRequest.request_date < cutoff_date
        ).delete(synchronize_session=False)

        result["task_state_history_deleted"] = db.query(TaskStateHistory).filter(
            TaskStateHistory.changed_at < cutoff_datetime
        ).delete(synchronize_session=False)

        db.commit()
        result["success"] = True
        logger.info(
            "3-month retention cleanup complete: cutoff=%s, attendance_records=%s, "
            "attendance_requests=%s, task_state_history=%s",
            cutoff_date,
            result["attendance_records_deleted"],
            result["attendance_requests_deleted"],
            result["task_state_history_deleted"],
        )
    except Exception as exc:
        db.rollback()
        result["error"] = str(exc)
        logger.error("3-month retention cleanup failed: %s", exc)

    return result


__all__ = [
    "RETENTION_MONTHS",
    "subtract_months",
    "get_retention_cutoff",
    "cleanup_old_attendance_and_history",
]

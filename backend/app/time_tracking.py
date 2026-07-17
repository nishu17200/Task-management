"""
Time Tracking and Task State History Module

Handles:
- Recording task state changes
- Tracking work time (IN_PROGRESS)
- Tracking hold time (ON_HOLD)
- Managing reopen count (RESOLVED -> REOPENED)
- Managing timestamps (resolved_at, closed_at, cancelled_at, reopened_at)
"""

from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session
from .models import Task, TaskStateHistory, TaskState


def utc_now() -> datetime:
    """Get current UTC time as a naive datetime for SQLite storage."""
    return datetime.utcnow()


def normalize_datetime(value: Optional[datetime]) -> Optional[datetime]:
    """Convert aware datetimes to naive UTC before SQLite datetime math."""
    if value is None:
        return None
    if value.tzinfo is not None and value.utcoffset() is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def record_task_state_change(
    db: Session,
    task: Task,
    new_state: str,
    current_user_id: int,
    remarks: Optional[str] = None,
) -> TaskStateHistory:
    """
    Record a task state change in history and update time tracking.

    Handles:
    - Recording state change in TaskStateHistory
    - Updating work_time_seconds when leaving IN_PROGRESS
    - Updating hold_time_seconds when leaving ON_HOLD
    - Incrementing reopen_count on RESOLVED -> REOPENED
    - Setting timestamps (resolved_at, closed_at, etc.)
    """
    old_state = task.state
    # Convert old_state enum to string if needed
    old_state_str = old_state.value if hasattr(old_state, 'value') else old_state

    # Don't record if state isn't actually changing
    if old_state_str == new_state:
        return None

    # Handle time tracking for states being left
    now = utc_now()

    # Stop work timer if leaving IN_PROGRESS
    if old_state_str == TaskState.IN_PROGRESS.value:
        if task.work_started_at:
            start_time = normalize_datetime(task.work_started_at)
            elapsed_seconds = int((now - start_time).total_seconds()) if start_time else 0
            if elapsed_seconds > 0:
                task.work_time_seconds = (task.work_time_seconds or 0) + elapsed_seconds
            task.work_started_at = None

    # Stop hold timer if leaving ON_HOLD
    if old_state_str == TaskState.ON_HOLD.value:
        if task.hold_started_at:
            start_time = normalize_datetime(task.hold_started_at)
            elapsed_seconds = int((now - start_time).total_seconds()) if start_time else 0
            if elapsed_seconds > 0:
                task.hold_time_seconds = (task.hold_time_seconds or 0) + elapsed_seconds
            task.hold_started_at = None

    # Handle time tracking for states being entered

    # Start work timer if entering IN_PROGRESS
    if new_state == TaskState.IN_PROGRESS.value:
        if not task.work_started_at:
            task.work_started_at = now

    # Start hold timer if entering ON_HOLD
    if new_state == TaskState.ON_HOLD.value:
        if not task.hold_started_at:
            task.hold_started_at = now

    # Handle state-specific timestamps
    if new_state == TaskState.RESOLVED.value:
        task.resolved_at = now
        task.resolved_by_id = current_user_id

    if new_state == TaskState.CLOSED.value:
        task.closed_at = now
        task.closed_by_id = current_user_id
        # Stop any running timers
        if task.work_started_at:
            start_time = normalize_datetime(task.work_started_at)
            elapsed_seconds = int((now - start_time).total_seconds()) if start_time else 0
            if elapsed_seconds > 0:
                task.work_time_seconds = (task.work_time_seconds or 0) + elapsed_seconds
            task.work_started_at = None
        if task.hold_started_at:
            start_time = normalize_datetime(task.hold_started_at)
            elapsed_seconds = int((now - start_time).total_seconds()) if start_time else 0
            if elapsed_seconds > 0:
                task.hold_time_seconds = (task.hold_time_seconds or 0) + elapsed_seconds
            task.hold_started_at = None

    if new_state == TaskState.CANCELED.value:
        task.cancelled_at = now
        task.cancelled_by_id = current_user_id
        # Stop any running timers
        if task.work_started_at:
            start_time = normalize_datetime(task.work_started_at)
            elapsed_seconds = int((now - start_time).total_seconds()) if start_time else 0
            if elapsed_seconds > 0:
                task.work_time_seconds = (task.work_time_seconds or 0) + elapsed_seconds
            task.work_started_at = None
        if task.hold_started_at:
            start_time = normalize_datetime(task.hold_started_at)
            elapsed_seconds = int((now - start_time).total_seconds()) if start_time else 0
            if elapsed_seconds > 0:
                task.hold_time_seconds = (task.hold_time_seconds or 0) + elapsed_seconds
            task.hold_started_at = None

    if new_state == TaskState.REOPENED.value:
        task.reopened_at = now
        task.reopened_by_id = current_user_id
        # Only increment reopen count if coming from RESOLVED
        if old_state_str == TaskState.RESOLVED.value:
            task.reopen_count = (task.reopen_count or 0) + 1

    # Update state
    task.state = new_state  # SQLAlchemy will convert string to TaskState enum
    task.updated_at = now

    # Record in history - convert strings back to TaskState enum values
    # Find matching enum value for old_state_str
    old_state_enum = None
    if old_state_str:
        for state in TaskState:
            if state.value == old_state_str:
                old_state_enum = state
                break

    # Find matching enum value for new_state
    new_state_enum = None
    for state in TaskState:
        if state.value == new_state:
            new_state_enum = state
            break

    history_record = TaskStateHistory(
        task_id=task.id,
        old_state=old_state_enum,
        new_state=new_state_enum,
        changed_by_id=current_user_id,
        changed_at=now,
        remarks=remarks,
    )
    db.add(history_record)

    return history_record

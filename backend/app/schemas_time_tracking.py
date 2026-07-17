"""
Pydantic schemas for Task Time Tracking
"""

from pydantic import BaseModel
from datetime import datetime
from typing import Optional
from .models import TaskState


class TaskStateHistoryCreate(BaseModel):
    """Schema for creating a state history record"""
    task_id: int
    old_state: Optional[TaskState]
    new_state: TaskState
    changed_by_id: Optional[int]
    remarks: Optional[str] = None


class TaskStateHistoryResponse(BaseModel):
    """Schema for returning state history record"""
    id: int
    task_id: int
    old_state: Optional[str]
    new_state: str
    changed_by_id: Optional[int]
    changed_at: datetime
    remarks: Optional[str]

    class Config:
        from_attributes = True


class TaskMetrics(BaseModel):
    """Schema for task timing metrics"""
    work_time_seconds: int
    work_time_display: str
    hold_time_seconds: int
    hold_time_display: str
    total_time_seconds: Optional[int]
    total_time_display: str
    reopen_count: int


class TaskTimelineResponse(BaseModel):
    """Complete task timeline with all state changes"""
    task_id: int
    history: list[TaskStateHistoryResponse]
    current_metrics: TaskMetrics

    class Config:
        from_attributes = True


class ClosedTaskWithMetrics(BaseModel):
    """Closed task with timing metrics for dashboard/reports"""
    task_number: str
    short_description: str
    caller: str
    assigned_to: Optional[str]
    priority: str
    closed_at: datetime
    work_time_display: str
    hold_time_display: str
    total_time_display: str
    reopen_count: int

    class Config:
        from_attributes = True

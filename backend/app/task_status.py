from datetime import date

from .models import Task, TaskState
from .timezone_utils import get_today_ist


NOT_COMPLETED_STATUS = "Not Completed"
TERMINAL_STATES = {TaskState.CLOSED, TaskState.RESOLVED, TaskState.CANCELED}


def get_task_effective_date(task: Task):
    if task.task_date:
        return task.task_date
    if task.created_at:
        return task.created_at.date()
    return None


def is_task_not_completed(task: Task, today: date | None = None) -> bool:
    task_date = get_task_effective_date(task)
    if not task_date:
        return False

    current_date = today or get_today_ist()
    return task_date < current_date and task.state not in TERMINAL_STATES


def get_task_display_state(task: Task, today: date | None = None) -> str:
    if is_task_not_completed(task, today):
        return NOT_COMPLETED_STATUS
    return task.state.value if hasattr(task.state, "value") else str(task.state)

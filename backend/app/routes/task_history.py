"""
Task History API Routes

Provides access to task history from the last 3 calendar months.
Supports role-based filtering and pagination.

Timezone: All dates use IST (Asia/Kolkata)
Date Range: Current date minus 3 calendar months through current date
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, func
from datetime import date
from typing import List, Optional

from ..database import get_db
from ..models import User, UserRole, Branch, Team, Task, TaskState
from ..security import get_current_user
from ..timezone_utils import get_today_ist
from ..retention_utils import RETENTION_MONTHS, subtract_months
from ..authorization import has_admin_access, is_branch_manager, is_team_lead
from ..task_status import get_task_display_state
from ..schemas import TaskResponse, TaskHistoryResponse

router = APIRouter(prefix="/api/task-history", tags=["task-history"])


def enrich_task_for_history(task: Task, db: Session) -> dict:
    """
    Enrich task with related entity names from database.

    Fetches:
    - Branch name from Branch table
    - Team name from Team table
    - Assigned employee name from User table
    - Assigned by (creator) name from User table
    - Task date (with fallback to created_at if null)

    Returns "Deleted Branch" / "Deleted Team" only if relations are truly missing.
    """
    # Get branch name
    branch_name = None
    if task.branch_id:
        branch = db.query(Branch).filter(Branch.id == task.branch_id).first()
        branch_name = branch.name if branch else "Deleted Branch"

    # Get team name
    team_name = None
    if task.team_id:
        team = db.query(Team).filter(Team.id == task.team_id).first()
        team_name = team.name if team else "Deleted Team"

    # Get assigned employee name
    assigned_to = None
    if task.assigned_to_id:
        employee = db.query(User).filter(User.id == task.assigned_to_id).first()
        assigned_to = employee.full_name if employee else "Deleted User"

    # Get assigned by (creator) name
    assigned_by = None
    if task.created_by_id:
        creator = db.query(User).filter(User.id == task.created_by_id).first()
        assigned_by = creator.full_name if creator else "Deleted User"

    # Get task date (fallback to created_at if null)
    task_date = task.task_date
    if not task_date and task.created_at:
        task_date = task.created_at.date()

    return {
        "id": task.id,
        "task_number": task.task_number,
        "title": task.title or task.short_description,
        "short_description": task.short_description,
        "task_type": task.task_type or "CUSTOM",
        "assigned_to_id": task.assigned_to_id,
        "assigned_to": assigned_to,
        "assigned_by": assigned_by,
        "branch_id": task.branch_id,
        "branch_name": branch_name,
        "team_id": task.team_id,
        "team_name": team_name,
        "state": get_task_display_state(task),
        "task_date": task_date,
        "start_time": task.start_time,
        "end_time": task.end_time,
        "actual_time_taken_seconds": task.actual_time_taken_seconds or 0,
        "completion_remark": task.completion_remark,
        "created_at": task.created_at,
    }


def get_3month_window() -> tuple:
    """
    Get the 3-month date window for task history.

    Returns:
        tuple: (date_from, date_to) both in IST

    Example:
        If today is 2026-07-15:
        Returns (2026-04-15, 2026-07-15)
    """
    today = get_today_ist()
    date_from = subtract_months(today, RETENTION_MONTHS)
    return date_from, today


def get_task_history_query(db: Session, date_from: date, date_to: date):
    """
    Base query for tasks within date range.
    Excludes archived tasks.
    """
    return db.query(Task).filter(
        or_(
            and_(
                Task.task_date >= date_from,
                Task.task_date <= date_to
            ),
            and_(
                Task.task_date == None,
                func.date(Task.created_at) >= date_from,
                func.date(Task.created_at) <= date_to
            )
        ),
        Task.is_archived != True
    )


@router.get("/team-lead", response_model=dict)
def get_team_lead_task_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    employee_id: Optional[int] = Query(None),
    task_date: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100)
):
    """
    Get task history for Team Lead's own team (last 3 months).

    Team Lead can see:
    - Only tasks from their assigned team
    - Last 3 calendar months including today

    Filters:
    - employee_id: Filter by assigned employee (team members only)
    - task_date: Filter by specific date (YYYY-MM-DD)

    Returns paginated task history.
    """
    # Authorization check
    if not is_team_lead(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Team Lead access required"
        )

    if not current_user.team_id or not current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Team Lead not assigned to team"
        )

    date_from, date_to = get_3month_window()

    # Base query: Team Lead's team tasks only
    query = get_task_history_query(db, date_from, date_to).filter(
        Task.team_id == current_user.team_id,
        Task.branch_id == current_user.branch_id
    )

    # Optional: Tasks created by this Team Lead
    # (Can assign tasks to team members)
    # query = query.filter(Task.created_by_id == current_user.id)

    # Filter by employee if specified
    if employee_id is not None:
        # Verify employee is in same team
        employee = db.query(User).filter(
            User.id == employee_id,
            User.team_id == current_user.team_id,
            User.branch_id == current_user.branch_id
        ).first()

        if not employee:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Employee not found in your team"
            )

        query = query.filter(Task.assigned_to_id == employee_id)

    # Filter by date if specified
    if task_date:
        try:
            filter_date = date.fromisoformat(task_date)
            if not (date_from <= filter_date <= date_to):
                raise ValueError("Date outside 3-month window")
            query = query.filter(
                or_(
                    Task.task_date == filter_date,
                    and_(
                        Task.task_date == None,
                        func.date(Task.created_at) == filter_date
                    )
                )
            )
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date format or date outside 3-month window"
            )

    # Sort: newest first
    query = query.order_by(Task.task_date.desc(), Task.created_at.desc())

    # Pagination
    total = query.count()
    tasks = query.offset(skip).limit(limit).all()

    # Enrich tasks with related entity names
    enriched_tasks = [enrich_task_for_history(task, db) for task in tasks]

    return {
        "items": enriched_tasks,
        "total": total,
        "page": skip // limit + 1,
        "page_size": limit,
        "date_from": str(date_from),
        "date_to": str(date_to),
    }


@router.get("/branch-manager", response_model=dict)
def get_branch_manager_task_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    team_id: Optional[int] = Query(None),
    employee_id: Optional[int] = Query(None),
    task_date: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100)
):
    """
    Get task history for Branch Manager's branch (last 3 months).

    Branch Manager can see:
    - All tasks from their assigned branch
    - Last 3 calendar months including today

    Filters:
    - team_id: Filter by team within the branch
    - employee_id: Filter by assigned employee within the branch
    - task_date: Filter by specific date (YYYY-MM-DD)

    Filter cascade:
    - Team selection updates available employees
    - Date limits to last 3 months

    Returns paginated task history.
    """
    # Authorization check
    if not is_branch_manager(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Branch Manager access required"
        )

    if not current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Branch Manager not assigned to branch"
        )

    date_from, date_to = get_3month_window()

    # Base query: Branch Manager's branch tasks only
    query = get_task_history_query(db, date_from, date_to).filter(
        Task.branch_id == current_user.branch_id
    )

    # Filter by team if specified
    if team_id is not None:
        # Verify team is in same branch
        team = db.query(Team).filter(
            Team.id == team_id,
            Team.branch_id == current_user.branch_id
        ).first()

        if not team:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team not found in your branch"
            )

        query = query.filter(Task.team_id == team_id)

    # Filter by employee if specified
    if employee_id is not None:
        employee = db.query(User).filter(
            User.id == employee_id,
            User.branch_id == current_user.branch_id
        ).first()

        if not employee:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Employee not found in your branch"
            )

        query = query.filter(Task.assigned_to_id == employee_id)

    # Filter by date if specified
    if task_date:
        try:
            filter_date = date.fromisoformat(task_date)
            if not (date_from <= filter_date <= date_to):
                raise ValueError("Date outside 3-month window")
            query = query.filter(
                or_(
                    Task.task_date == filter_date,
                    and_(
                        Task.task_date == None,
                        func.date(Task.created_at) == filter_date
                    )
                )
            )
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date format or date outside 3-month window"
            )

    # Sort: newest first
    query = query.order_by(Task.task_date.desc(), Task.created_at.desc())

    # Pagination
    total = query.count()
    tasks = query.offset(skip).limit(limit).all()

    # Enrich tasks with related entity names
    enriched_tasks = [enrich_task_for_history(task, db) for task in tasks]

    return {
        "items": enriched_tasks,
        "total": total,
        "page": skip // limit + 1,
        "page_size": limit,
        "date_from": str(date_from),
        "date_to": str(date_to),
    }


@router.get("/admin", response_model=dict)
def get_admin_task_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    branch_id: Optional[int] = Query(None),
    team_id: Optional[int] = Query(None),
    employee_id: Optional[int] = Query(None),
    task_date: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100)
):
    """
    Get complete task history across all branches (last 3 months).

    Admin can see:
    - All tasks from all branches
    - Last 3 calendar months including today

    Filters:
    - branch_id: Filter by branch
    - team_id: Filter by team (must be in selected branch)
    - employee_id: Filter by assigned employee
    - task_date: Filter by specific date (YYYY-MM-DD)

    Filter cascade:
    - Branch selection updates available teams
    - Team selection updates available employees
    - Date limits to last 3 months

    Returns paginated task history.
    """
    # Authorization check
    if not has_admin_access(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    date_from, date_to = get_3month_window()

    # Base query: All tasks in date range
    query = get_task_history_query(db, date_from, date_to)

    # Filter by branch if specified
    if branch_id is not None:
        branch = db.query(Branch).filter(Branch.id == branch_id).first()
        if not branch:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Branch not found"
            )
        query = query.filter(Task.branch_id == branch_id)

    # Filter by team if specified
    if team_id is not None:
        team = db.query(Team).filter(Team.id == team_id).first()
        if not team:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team not found"
            )

        # If branch_id also specified, verify team is in that branch
        if branch_id is not None and team.branch_id != branch_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team not found in selected branch"
            )

        query = query.filter(Task.team_id == team_id)

    # Filter by employee if specified
    if employee_id is not None:
        employee = db.query(User).filter(User.id == employee_id).first()
        if not employee:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Employee not found"
            )

        query = query.filter(Task.assigned_to_id == employee_id)

    # Filter by date if specified
    if task_date:
        try:
            filter_date = date.fromisoformat(task_date)
            if not (date_from <= filter_date <= date_to):
                raise ValueError("Date outside 3-month window")
            query = query.filter(
                or_(
                    Task.task_date == filter_date,
                    and_(
                        Task.task_date == None,
                        func.date(Task.created_at) == filter_date
                    )
                )
            )
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date format or date outside 3-month window"
            )

    # Sort: newest first
    query = query.order_by(Task.task_date.desc(), Task.created_at.desc())

    # Pagination
    total = query.count()
    tasks = query.offset(skip).limit(limit).all()

    # Enrich tasks with related entity names
    enriched_tasks = [enrich_task_for_history(task, db) for task in tasks]

    return {
        "items": enriched_tasks,
        "total": total,
        "page": skip // limit + 1,
        "page_size": limit,
        "date_from": str(date_from),
        "date_to": str(date_to),
    }


@router.get("/filter-options/team-lead", response_model=dict)
def get_team_lead_filter_options(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get available filter options for Team Lead Task History"""
    if not is_team_lead(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Team Lead access required"
        )

    # Get task assignees in same team (employees and team leads)
    employees = db.query(User).filter(
        User.team_id == current_user.team_id,
        User.branch_id == current_user.branch_id,
        User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
        User.is_deleted != True
    ).all()

    return {
        "employees": [
            {"id": emp.id, "full_name": emp.full_name, "role": emp.role.value}
            for emp in employees
        ]
    }


@router.get("/filter-options/branch-manager", response_model=dict)
def get_branch_manager_filter_options(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get available filter options for Branch Manager Task History"""
    if not is_branch_manager(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Branch Manager access required"
        )

    # Get teams in branch
    teams = db.query(Team).filter(
        Team.branch_id == current_user.branch_id,
        Team.is_active == True,
        Team.is_deleted != True,
    ).all()

    # Get employees in branch
    employees = db.query(User).filter(
        User.branch_id == current_user.branch_id,
        User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
        User.is_deleted != True
    ).all()

    return {
        "teams": [
            {"id": team.id, "name": team.name}
            for team in teams
        ],
        "employees": [
            {"id": emp.id, "full_name": emp.full_name, "role": emp.role.value}
            for emp in employees
        ]
    }


@router.get("/filter-options/admin", response_model=dict)
def get_admin_filter_options(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    branch_id: Optional[int] = Query(None)
):
    """Get available filter options for Admin Task History"""
    if not has_admin_access(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )

    # Get all branches
    branches = db.query(Branch).all()

    # Get teams (filtered by branch if specified)
    if branch_id:
        teams = db.query(Team).filter(
            Team.branch_id == branch_id,
            Team.is_active == True,
            Team.is_deleted != True,
        ).all()
    else:
        teams = db.query(Team).filter(
            Team.is_active == True,
            Team.is_deleted != True,
        ).all()

    # Get task assignees
    employees = db.query(User).filter(
        User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
        User.is_deleted != True
    ).all()

    return {
        "branches": [
            {"id": b.id, "name": b.name}
            for b in branches
        ],
        "teams": [
            {"id": team.id, "name": team.name, "branch_id": team.branch_id}
            for team in teams
        ],
        "employees": [
            {
                "id": emp.id,
                "full_name": emp.full_name,
                "role": emp.role.value,
                "branch_id": emp.branch_id,
                "team_id": emp.team_id,
            }
            for emp in employees
        ]
    }

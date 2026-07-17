"""
Dashboard API Routes

Provides role-based dashboard summary endpoints with current-day task filtering.
All dashboards show only current-day tasks using IST timezone.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, func
from ..database import get_db
from ..models import User, UserRole, UserStatus, Branch, Team, Task, TaskState
from ..security import get_current_user
from ..timezone_utils import get_today_ist
from ..authorization import has_admin_access

router = APIRouter(tags=["dashboard"])


def get_today_tasks_query(db: Session, today_ist):
    """Base query for tasks from today (IST timezone)"""
    return db.query(Task).filter(
        or_(
            Task.task_date == today_ist,
            and_(
                Task.task_date == None,
                func.date(Task.created_at) == today_ist
            )
        ),
        Task.is_archived != True
    )


@router.get("/summary")
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get dashboard summary based on user role - current day tasks only (IST)"""
    role = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    today_ist = get_today_ist()

    # Get base query for today's tasks
    today_tasks_base = get_today_tasks_query(db, today_ist)

    if has_admin_access(current_user):
        # Admin AND HR Admin see all today's tasks across system
        today_all_tasks = today_tasks_base

        total_tasks = today_all_tasks.count()
        assigned_tasks = today_all_tasks.filter(Task.state == TaskState.NEW).count()
        in_progress_tasks = today_all_tasks.filter(Task.state == TaskState.IN_PROGRESS).count()
        completed_tasks = today_all_tasks.filter(Task.state == TaskState.CLOSED).count()

        return {
            "role": "Admin" if role == "Admin" else "HR Administrator",
            "total_tasks": total_tasks,
            "assigned_tasks": assigned_tasks,
            "in_progress_tasks": in_progress_tasks,
            "completed_tasks": completed_tasks,
            "total_branches": db.query(Branch).count(),
            "total_teams": db.query(Team).filter(Team.is_deleted != True).count(),
            "total_users": db.query(User).filter(User.is_deleted != True).count(),
        }

    elif role == "Branch Manager":
        branch_id = current_user.branch_id
        if not branch_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No branch assigned"
            )

        branch = db.query(Branch).filter(Branch.id == branch_id).first()
        branch_name = branch.name if branch else "Unknown"

        # Today's tasks in this branch only
        today_branch_tasks = today_tasks_base.filter(Task.branch_id == branch_id)

        total_tasks_in_branch = today_branch_tasks.count()
        assigned_tasks = today_branch_tasks.filter(Task.state == TaskState.NEW).count()
        in_progress_tasks = today_branch_tasks.filter(Task.state == TaskState.IN_PROGRESS).count()
        completed_tasks = today_branch_tasks.filter(Task.state == TaskState.CLOSED).count()

        branch_people_query = db.query(User).filter(
            User.branch_id == branch_id,
            User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
            User.is_deleted != True
        )

        return {
            "role": "Branch Manager",
            "branch_id": branch_id,
            "branch_name": branch_name,
            "total_tasks_in_branch": total_tasks_in_branch,
            "assigned_tasks": assigned_tasks,
            "in_progress_tasks": in_progress_tasks,
            "completed_tasks": completed_tasks,
            "total_teams_in_branch": db.query(Team).filter(
                Team.branch_id == branch_id,
                Team.is_deleted != True,
            ).count(),
            "total_employees_in_branch": branch_people_query.count(),
            "total_users_in_branch": branch_people_query.count(),
            "total_team_leads_in_branch": branch_people_query.filter(User.role == UserRole.TEAM_LEAD).count(),
        }

    elif role == "Team Lead":
        team_id = current_user.team_id
        branch_id = current_user.branch_id

        if not team_id or not branch_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team Lead is not assigned to any branch/team."
            )

        branch = db.query(Branch).filter(Branch.id == branch_id).first()
        branch_name = branch.name if branch else "N/A"

        team = db.query(Team).filter(
            Team.id == team_id,
            Team.is_deleted != True,
        ).first()
        team_name = team.name if team else "N/A"

        # Today's tasks in this team only
        today_team_tasks = today_tasks_base.filter(Task.team_id == team_id)

        total_team_tasks = today_team_tasks.count()
        assigned_tasks = today_team_tasks.filter(Task.state == TaskState.NEW).count()
        in_progress_tasks = today_team_tasks.filter(Task.state == TaskState.IN_PROGRESS).count()
        completed_tasks = today_team_tasks.filter(Task.state == TaskState.CLOSED).count()

        return {
            "role": "Team Lead",
            "branch_id": branch_id,
            "branch_name": branch_name,
            "team_id": team_id,
            "team_name": team_name,
            "total_team_tasks": total_team_tasks,
            "assigned_tasks": assigned_tasks,
            "in_progress_tasks": in_progress_tasks,
            "completed_tasks": completed_tasks,
        }

    elif role == "Employee":
        employee_id = current_user.id

        # Today's tasks assigned to this employee only
        today_my_tasks = today_tasks_base.filter(Task.assigned_to_id == employee_id)

        # Count tasks by state
        my_assigned_tasks = today_my_tasks.count()
        assigned_to_me = today_my_tasks.filter(Task.state == TaskState.NEW).count()
        in_progress_tasks = today_my_tasks.filter(Task.state == TaskState.IN_PROGRESS).count()
        completed_tasks = today_my_tasks.filter(Task.state == TaskState.CLOSED).count()

        return {
            "role": "Employee",
            "my_assigned_tasks": my_assigned_tasks,
            "assigned_to_me": assigned_to_me,
            "in_progress_tasks": in_progress_tasks,
            "completed_tasks": completed_tasks,
        }

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Unknown role"
    )


@router.get("/current-tasks")
def get_current_day_tasks(
    branch_id: int = None,
    team_id: int = None,
    employee_id: int = None,
    employee_name: str = None,
    page: int = 1,
    page_size: int = 50,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get current day tasks with role-based filtering and optional cascading filters.

    Admin/HR Admin: Can filter by branch_id, team_id, employee_id, and employee_name
    Branch Manager: Can filter by team_id, employee_id, and employee_name within own branch
    Team Lead: Auto-filtered to own team (no filters allowed)
    Employee: Auto-filtered to own tasks (no filters allowed)
    """
    role = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    today_ist = get_today_ist()

    base_query = get_today_tasks_query(db, today_ist)

    if has_admin_access(current_user):
        query = base_query
        if branch_id:
            query = query.filter(Task.branch_id == branch_id)
        if team_id:
            query = query.filter(Task.team_id == team_id)
        if employee_id:
            query = query.filter(Task.assigned_to_id == employee_id)
        if employee_name:
            employee_query = db.query(User.id).filter(
                User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
                User.status == UserStatus.ACTIVE,
                User.is_deleted != True,
                func.lower(func.trim(User.full_name)) == employee_name.strip().lower(),
            )
            if branch_id:
                employee_query = employee_query.filter(User.branch_id == branch_id)
            if team_id:
                employee_query = employee_query.filter(User.team_id == team_id)

            employee_ids = [row[0] for row in employee_query.all()]
            query = query.filter(Task.assigned_to_id.in_(employee_ids) if employee_ids else False)

    elif role == "Branch Manager":
        own_branch_id = current_user.branch_id
        if not own_branch_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Branch Manager not assigned to branch"
            )
        query = base_query.filter(Task.branch_id == own_branch_id)
        if team_id:
            team = db.query(Team).filter(
                Team.id == team_id,
                Team.branch_id == own_branch_id,
                Team.is_deleted != True,
            ).first()
            if not team:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Team not in your branch"
                )
            query = query.filter(Task.team_id == team_id)
        if employee_id:
            employee = db.query(User).filter(
                User.id == employee_id,
                User.branch_id == own_branch_id,
                User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
                User.is_deleted != True,
            ).first()
            if not employee:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Employee not in your branch"
                )
            if team_id and employee.team_id != team_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Employee not in selected team"
                )
            query = query.filter(Task.assigned_to_id == employee_id)
        if employee_name:
            employee_query = db.query(User.id).filter(
                User.branch_id == own_branch_id,
                User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
                User.status == UserStatus.ACTIVE,
                User.is_deleted != True,
                func.lower(func.trim(User.full_name)) == employee_name.strip().lower(),
            )
            if team_id:
                employee_query = employee_query.filter(User.team_id == team_id)

            employee_ids = [row[0] for row in employee_query.all()]
            query = query.filter(Task.assigned_to_id.in_(employee_ids) if employee_ids else False)

    elif role == "Team Lead":
        own_team_id = current_user.team_id
        if not own_team_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team Lead not assigned to team"
            )
        query = base_query.filter(Task.team_id == own_team_id)

    elif role == "Employee":
        query = base_query.filter(Task.assigned_to_id == current_user.id)

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unknown role"
        )

    total = query.count()
    offset = (page - 1) * page_size
    tasks = query.offset(offset).limit(page_size).all()

    tasks_data = []
    for task in tasks:
        branch = db.query(Branch).filter(Branch.id == task.branch_id).first()
        team = db.query(Team).filter(Team.id == task.team_id).first()
        assigned_to = db.query(User).filter(User.id == task.assigned_to_id).first()
        created_by = db.query(User).filter(User.id == task.created_by_id).first()

        task_state = task.state.value if hasattr(task.state, 'value') else task.state

        tasks_data.append({
            "id": task.id,
            "title": task.title,
            "description": task.description,
            "task_type": task.task_type,
            "task_date": str(task.task_date) if task.task_date else None,
            "branch_id": task.branch_id,
            "branch_name": branch.name if branch else None,
            "team_id": task.team_id,
            "team_name": team.name if team else None,
            "assigned_to_id": task.assigned_to_id,
            "assigned_employee_name": assigned_to.full_name if assigned_to else None,
            "created_by_id": task.created_by_id,
            "assigned_by_name": created_by.full_name if created_by else None,
            "state": task_state,
            "start_time": task.start_time.isoformat() if task.start_time else None,
            "end_time": task.end_time.isoformat() if task.end_time else None,
            "actual_time_taken_seconds": task.actual_time_taken_seconds,
            "completion_remark": task.completion_remark,
        })

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": tasks_data
    }

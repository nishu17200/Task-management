from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, func, not_
from datetime import datetime, timezone, date
import logging

logger = logging.getLogger(__name__)
from ..database import get_db
from ..models import Task, TaskState, User, UserRole, TaskComment, Branch, Team, UserStatus, RepeatableTask
from ..schemas import (
    TaskCreate,
    TaskUpdate,
    TaskResponse,
    TaskAssign,
    TaskAssignmentCreate,
    TaskAssignmentResponse,
    EmployeeTaskResponse,
    TaskStartRequest,
    TaskCompleteRequest,
    TaskResolve,
    TaskClose,
    TaskCancel,
    TaskState as TaskStateEnum,
    TaskCommentCreate,
    TaskCommentUpdate,
    TaskCommentResponse,
    TaskCommentListResponse,
)
from ..utils import calculate_priority, generate_task_number
from ..models import ImpactLevel, UrgencyLevel, PriorityLevel
from ..security import get_current_user
from ..timezone_utils import get_utc_now, normalize_to_naive_utc, get_today_ist, to_iso8601
from ..time_tracking import record_task_state_change
from ..task_status import NOT_COMPLETED_STATUS, get_task_display_state
from ..routes.notifications import create_notification
from ..authorization import has_admin_access

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


def is_admin(current_user: User) -> bool:
    """Check if user is admin"""
    return has_admin_access(current_user)


def is_task_creator(task: Task, current_user: User) -> bool:
    """Check if user created the task"""
    return task.created_by_id == current_user.id or task.caller == current_user.full_name


def is_task_assigned(task: Task, current_user: User) -> bool:
    """Check if task is assigned to user"""
    return task.assigned_to_id == current_user.id or task.assigned_to == current_user.full_name


def can_access_task(task: Task, current_user: User) -> bool:
    """Check if user can access task (view/comment)"""
    return (
        is_admin(current_user) or
        (
            current_user.role == UserRole.BRANCH_MANAGER
            and current_user.branch_id is not None
            and task.branch_id == current_user.branch_id
        ) or
        (
            current_user.role == UserRole.TEAM_LEAD
            and current_user.team_id is not None
            and task.team_id == current_user.team_id
        ) or
        is_task_creator(task, current_user) or
        is_task_assigned(task, current_user)
    )


def build_employee_task_response(task: Task, db: Session) -> EmployeeTaskResponse:
    """Build the My Tasks response with branch/team/user labels."""
    branch = db.query(Branch).filter(Branch.id == task.branch_id).first() if task.branch_id else None
    team = db.query(Team).filter(Team.id == task.team_id).first() if task.team_id else None
    assigned_user = db.query(User).filter(User.id == task.assigned_to_id).first() if task.assigned_to_id else None
    created_user = db.query(User).filter(User.id == task.created_by_id).first() if task.created_by_id else None

    return EmployeeTaskResponse(
        id=task.id,
        title=task.title or task.short_description,
        description=task.description,
        task_date=task.task_date,
        branch_id=task.branch_id,
        branch_name=branch.name if branch else None,
        team_id=task.team_id,
        team_name=team.name if team else None,
        assigned_to_id=task.assigned_to_id,
        assigned_employee_name=assigned_user.full_name if assigned_user else task.assigned_to,
        created_by_id=task.created_by_id,
        created_by_name=created_user.full_name if created_user else task.caller,
        state=get_task_display_state(task),
        start_time=task.start_time,
        end_time=task.end_time,
        actual_time_taken_seconds=task.actual_time_taken_seconds,
        completion_remark=task.completion_remark,
        created_at=task.created_at,
        updated_at=task.updated_at,
    )


def put_other_employee_tasks_on_hold(
    db: Session,
    employee_id: int,
    active_task_id: int,
    current_user_id: int,
) -> int:
    """Ensure an employee has only one In Progress task at a time."""
    other_active_tasks = db.query(Task).filter(
        Task.assigned_to_id == employee_id,
        Task.id != active_task_id,
        Task.state == TaskState.IN_PROGRESS,
        Task.is_archived != True,
    ).all()

    for other_task in other_active_tasks:
        record_task_state_change(
            db=db,
            task=other_task,
            new_state=TaskState.ON_HOLD.value,
            current_user_id=current_user_id,
            remarks="Automatically moved to hold because another task was started.",
        )

    return len(other_active_tasks)


@router.post("/", response_model=TaskResponse)
def create_task(task: TaskCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Create a new task"""
    try:
        # Validate assigned_to_id is provided
        if not task.assigned_to_id:
            raise HTTPException(status_code=400, detail="Assigned To is required")

        assigned_user = db.query(User).filter(
            User.id == task.assigned_to_id,
            User.status == UserStatus.ACTIVE,
            User.is_deleted != True,
        ).first()
        if not assigned_user:
            raise HTTPException(status_code=404, detail="Assigned user not found or inactive")

        current_user_is_admin = is_admin(current_user)

        if (
            not current_user_is_admin
            and current_user.role == UserRole.BRANCH_MANAGER
            and assigned_user.branch_id != current_user.branch_id
        ):
            raise HTTPException(status_code=403, detail="You can assign tasks only inside your branch")

        if (
            not current_user_is_admin
            and current_user.role == UserRole.TEAM_LEAD
            and assigned_user.team_id != current_user.team_id
        ):
            raise HTTPException(status_code=403, detail="You can assign tasks only inside your team")

        last_task = db.query(Task).order_by(Task.id.desc()).first()
        task_number = generate_task_number(last_task.task_number if last_task else None)
        priority = calculate_priority(task.impact, task.urgency)

        # Backend must set caller from current_user, not trust frontend
        db_task = Task(
            task_number=task_number,
            caller=current_user.full_name,
            created_by_id=current_user.id,
            short_description=task.short_description,
            description=task.description,
            category=task.category,
            subcategory=task.subcategory,
            impact=task.impact,
            urgency=task.urgency,
            priority=priority,
            assignment_group=task.assignment_group,
            assigned_to=assigned_user.full_name,
            assigned_to_id=assigned_user.id,
            branch_id=assigned_user.branch_id or current_user.branch_id,
            team_id=assigned_user.team_id or current_user.team_id,
            title=task.short_description,
            state=TaskState.NEW,
        )

        db.add(db_task)
        db.commit()
        db.refresh(db_task)

        print(f"\n[DEBUG] CREATE TASK:")
        print(f"  created_by_id: {db_task.created_by_id}")
        print(f"  caller: {db_task.caller}")
        print(f"  assigned_to_id: {db_task.assigned_to_id}")
        print(f"  assigned_to: {db_task.assigned_to}\n")

        return db_task

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error creating task: {str(e)}")


@router.get("/", response_model=list[TaskAssignmentResponse])
def get_all_tasks(
    state: str = Query(None),
    priority: str = Query(None),
    category: str = Query(None),
    assignment_group: str = Query(None),
    team: str = Query(None),
    caller: str = Query(None),
    assigned_to: str = Query(None),
    branch_id: int = Query(None),
    team_id: int = Query(None),
    task_date: str = Query(None),
    current_day: bool = Query(False),
    skip: int = Query(0),
    limit: int = Query(100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Get all tasks with optional filters (team, state, priority, etc.)

    Role-based access rules:
    - Admin: can see all tasks
    - Branch Manager: can see only tasks in their branch
    - Team Lead: can see only tasks in their team
    - Employee: can see only tasks assigned to them
    """
    try:
        query = db.query(Task)

        # Apply role-based filtering first
        if is_admin(current_user):
            pass  # Admin sees all tasks
        elif current_user.role == UserRole.BRANCH_MANAGER:
            query = query.filter(Task.branch_id == current_user.branch_id)
        elif current_user.role == UserRole.TEAM_LEAD:
            query = query.filter(Task.team_id == current_user.team_id)
        else:  # EMPLOYEE
            query = query.filter(Task.assigned_to_id == current_user.id)

        today_ist = get_today_ist()
        overdue_filter = or_(
            and_(Task.task_date != None, Task.task_date < today_ist),
            and_(Task.task_date == None, func.date(Task.created_at) < today_ist),
        )
        not_completed_filter = and_(
            overdue_filter,
            Task.state.notin_([TaskState.CLOSED, TaskState.RESOLVED, TaskState.CANCELED]),
        )

        # Then apply user-provided filters
        filters = []
        if state:
            if state == NOT_COMPLETED_STATUS:
                filters.append(not_completed_filter)
            else:
                filters.append(Task.state == state)
                filters.append(not_(not_completed_filter))
        if priority:
            filters.append(Task.priority == priority)
        if category:
            filters.append(Task.category.ilike(f"%{category}%"))
        if assignment_group:
            filters.append(Task.assignment_group.ilike(f"%{assignment_group}%"))
        if team:
            filters.append(Task.assignment_group == team)
        if caller:
            filters.append(Task.caller.ilike(f"%{caller}%"))
        if assigned_to:
            filters.append(Task.assigned_to.ilike(f"%{assigned_to}%"))
        if branch_id:
            filters.append(Task.branch_id == branch_id)
        if team_id:
            filters.append(Task.team_id == team_id)
        if current_day:
            filters.append(or_(
                Task.task_date == today_ist,
                and_(Task.task_date == None, func.date(Task.created_at) == today_ist),
            ))
        if task_date:
            try:
                filter_date = date.fromisoformat(task_date)
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid task_date format. Use YYYY-MM-DD")

            filters.append(or_(
                Task.task_date == filter_date,
                and_(Task.task_date == None, func.date(Task.created_at) == filter_date),
            ))

        if filters:
            query = query.filter(and_(*filters))

        tasks = (
            query.order_by(Task.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

        # Build response with team/branch information
        responses = []
        for task in tasks:
            branch = db.query(Branch).filter(Branch.id == task.branch_id).first() if task.branch_id else None
            team = db.query(Team).filter(Team.id == task.team_id).first() if task.team_id else None
            assigned_user = db.query(User).filter(User.id == task.assigned_to_id).first() if task.assigned_to_id else None
            created_user = db.query(User).filter(User.id == task.created_by_id).first() if task.created_by_id else None

            responses.append(TaskAssignmentResponse(
                id=task.id,
                title=task.title or task.short_description,
                description=task.description,
                task_date=task.task_date,
                branch_id=task.branch_id,
                branch_name=branch.name if branch else None,
                team_id=task.team_id,
                team_name=team.name if team else None,
                assigned_to_id=task.assigned_to_id,
                assigned_employee_name=assigned_user.full_name if assigned_user else task.assigned_to,
                created_by_id=task.created_by_id,
                created_by_name=created_user.full_name if created_user else task.caller,
                state=get_task_display_state(task, today_ist),
                start_time=task.start_time,
                end_time=task.end_time,
                actual_time_taken_seconds=task.actual_time_taken_seconds,
                completion_remark=task.completion_remark,
                created_at=task.created_at,
                updated_at=task.updated_at,
            ))

        return responses

    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error fetching tasks: {str(e)}")


# ==================== STATIC ROUTES (MUST COME BEFORE /{task_id}) ====================

@router.get("/send", response_model=list[TaskResponse])
def get_tasks_send(
    current_user: User = Depends(get_current_user),
    state: str = Query(None),
    skip: int = Query(0),
    limit: int = Query(100),
    db: Session = Depends(get_db),
):
    """Get tasks created by the logged-in user (Task Send)"""
    try:
        query = db.query(Task)

        # Filter: tasks created by current user
        query = query.filter(
            or_(
                Task.created_by_id == current_user.id,
                Task.caller == current_user.full_name
            )
        )

        if state:
            query = query.filter(Task.state == state)

        tasks = (
            query.order_by(Task.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

        return tasks
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error fetching tasks: {str(e)}")


@router.get("/received", response_model=list[TaskResponse])
def get_tasks_received(
    current_user: User = Depends(get_current_user),
    state: str = Query(None),
    skip: int = Query(0),
    limit: int = Query(100),
    db: Session = Depends(get_db),
):
    """Get tasks assigned to the logged-in user (Task Received)"""
    try:
        query = db.query(Task)

        # Filter: tasks assigned to current user
        query = query.filter(
            or_(
                Task.assigned_to_id == current_user.id,
                Task.assigned_to == current_user.full_name
            )
        )

        if state:
            query = query.filter(Task.state == state)

        tasks = (
            query.order_by(Task.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

        return tasks
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error fetching tasks: {str(e)}")


@router.get("/search/quick", response_model=list[TaskResponse])
def quick_search(
    q: str = Query(""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Quick search tasks by task number, caller, or short description (role-based filtering)"""
    try:
        search_term = f"%{q}%"
        query = db.query(Task).filter(
            or_(
                Task.task_number.ilike(search_term),
                Task.caller.ilike(search_term),
                Task.short_description.ilike(search_term),
            )
        )

        # SECURITY FIX P0: Apply role-based filtering
        if is_admin(current_user):
            pass  # Admin sees all search results
        elif current_user.role == UserRole.BRANCH_MANAGER:
            query = query.filter(Task.branch_id == current_user.branch_id)
        elif current_user.role == UserRole.TEAM_LEAD:
            query = query.filter(Task.team_id == current_user.team_id)
        else:  # EMPLOYEE
            query = query.filter(Task.assigned_to_id == current_user.id)

        tasks = (
            query.order_by(Task.created_at.desc())
            .limit(10)
            .all()
        )
        return tasks
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Search error: {str(e)}")


# ==================== Team Lead & Employee Endpoints (MUST COME BEFORE /{task_id}) ====================

@router.get("/team", response_model=list[TaskAssignmentResponse])
def get_team_tasks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Team Lead retrieves all tasks for their own team.

    Team lead access rules:
    - Only Team Lead can use this endpoint
    - Returns only tasks for their own team
    """
    try:
        # Verify current user is TEAM_LEAD
        if current_user.role != UserRole.TEAM_LEAD:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to view team tasks."
            )

        # Verify Team Lead has team_id
        if not current_user.team_id:
            raise HTTPException(
                status_code=400,
                detail="Team Lead must have a team assigned"
            )

        today_ist = get_today_ist()

        # Get current-day tasks for this team
        tasks = db.query(Task).filter(
            Task.team_id == current_user.team_id,
            or_(
                Task.task_date == today_ist,
                and_(Task.task_date == None, func.date(Task.created_at) == today_ist),
            ),
            Task.is_archived != True,
        ).order_by(Task.created_at.desc()).all()

        responses = []
        for task in tasks:
            branch = db.query(Branch).filter(Branch.id == task.branch_id).first() if task.branch_id else None
            team = db.query(Team).filter(Team.id == task.team_id).first() if task.team_id else None
            assigned_user = db.query(User).filter(User.id == task.assigned_to_id).first() if task.assigned_to_id else None
            created_user = db.query(User).filter(User.id == task.created_by_id).first() if task.created_by_id else None

            responses.append(TaskAssignmentResponse(
                id=task.id,
                title=task.title or task.short_description,
                description=task.description,
                task_date=task.task_date,
                branch_id=task.branch_id,
                branch_name=branch.name if branch else None,
                team_id=task.team_id,
                team_name=team.name if team else None,
                assigned_to_id=task.assigned_to_id,
                assigned_employee_name=assigned_user.full_name if assigned_user else task.assigned_to,
                created_by_id=task.created_by_id,
                created_by_name=created_user.full_name if created_user else task.caller,
                state=get_task_display_state(task, today_ist),
                start_time=task.start_time,
                end_time=task.end_time,
                actual_time_taken_seconds=task.actual_time_taken_seconds,
                completion_remark=task.completion_remark,
                created_at=task.created_at,
                updated_at=task.updated_at,
            ))

        return responses

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving team tasks: {str(e)}")


@router.get("/{task_id}/details", response_model=None)
def get_task_details(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Get enriched task details for modal display.
    Returns resolved relationships: caller name, branch name, team name, assigned employee name.

    Unified task details
    - Resolves created_by_id to caller_name
    - Resolves assigned_to_id to assigned_employee_name
    - Resolves branch_id to branch_name
    - Resolves team_id to team_name
    - Uses title or short_description fallbacks
    - Removes Priority, Due Date, Estimated Time
    - Includes: Task Title, Short Description, Full Description, Times, Status, Created At
    """
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        # Role-based access control
        is_creator = task.created_by_id == current_user.id or task.caller == current_user.full_name
        is_assigned = task.assigned_to_id == current_user.id or task.assigned_to == current_user.full_name
        is_admin_user = is_admin(current_user)
        is_branch_manager = current_user.role == UserRole.BRANCH_MANAGER and task.branch_id == current_user.branch_id
        is_team_lead = current_user.role == UserRole.TEAM_LEAD and task.team_id == current_user.team_id

        if not (is_admin_user or is_creator or is_assigned or is_branch_manager or is_team_lead):
            raise HTTPException(status_code=403, detail="You do not have permission to view this task")

        # Resolve relationships
        created_user = db.query(User).filter(User.id == task.created_by_id).first() if task.created_by_id else None
        assigned_user = db.query(User).filter(User.id == task.assigned_to_id).first() if task.assigned_to_id else None
        branch = db.query(Branch).filter(Branch.id == task.branch_id).first() if task.branch_id else None
        team = db.query(Team).filter(Team.id == task.team_id).first() if task.team_id else None

        display_state = get_task_display_state(task)

        # Build enriched response
        return {
            "id": task.id,
            "task_number": task.task_number,
            "title": task.title or task.short_description or "Untitled Task",
            "short_description": task.short_description or task.title,
            "description": task.description,
            "caller_id": task.created_by_id,
            "caller_name": created_user.full_name if created_user else ("Deleted User" if task.created_by_id else None),
            "branch_id": task.branch_id,
            "branch_name": branch.name if branch else ("Deleted Branch" if task.branch_id else None),
            "team_id": task.team_id,
            "team_name": team.name if team else (
                # Fallback: check assigned employee's team
                db.query(Team).filter(Team.id == assigned_user.team_id).first().name if assigned_user and assigned_user.team_id else ("Deleted Team" if task.team_id else None)
            ),
            "assigned_to_id": task.assigned_to_id,
            "assigned_employee_name": assigned_user.full_name if assigned_user else None,
            "assigned_by_name": created_user.full_name if created_user else None,
            "task_type": task.task_type or "CUSTOM",
            "task_date": task.task_date.isoformat() if task.task_date else None,
            "state": display_state,
            "status": display_state,  # Alias for frontend compatibility
            "start_time": to_iso8601(task.start_time),
            "end_time": to_iso8601(task.end_time),
            "actual_time_taken_seconds": task.actual_time_taken_seconds,
            "completion_remark": task.completion_remark,
            "created_at": to_iso8601(task.created_at),
            "updated_at": to_iso8601(task.updated_at),
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error retrieving task details: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Error retrieving task details: {str(e)}")


@router.get("/team-employees", response_model=list[dict])
def get_team_employees(
    branch_id: int = Query(None),
    team_id: int = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Retrieve active employees for role-scoped task assignment dropdowns.

    Access rules:
    - Admin can request employees and team leads from any branch/team.
    - Branch Manager can request employees and team leads from any team in their branch.
    - Team Lead gets employees from their own team.
    """
    try:
        query = db.query(User).filter(
            User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
            User.status == UserStatus.ACTIVE,
            or_(User.is_deleted == False, User.is_deleted.is_(None)),
        )

        if is_admin(current_user):
            if not branch_id or not team_id:
                raise HTTPException(
                    status_code=400,
                    detail="Branch and team are required to load employees."
                )

            team = db.query(Team).filter(
                Team.id == team_id,
                Team.branch_id == branch_id,
                Team.is_active == True,
                Team.is_deleted != True,
            ).first()
            if not team:
                raise HTTPException(status_code=404, detail="Selected team not found in selected branch")

            query = query.filter(
                User.branch_id == branch_id,
                User.team_id == team_id,
            )
        elif current_user.role == UserRole.BRANCH_MANAGER:
            if not current_user.branch_id:
                raise HTTPException(status_code=400, detail="Branch Manager must have branch assigned")
            if not team_id:
                raise HTTPException(status_code=400, detail="Team is required to load employees.")

            team = db.query(Team).filter(
                Team.id == team_id,
                Team.branch_id == current_user.branch_id,
                Team.is_active == True,
                Team.is_deleted != True,
            ).first()
            if not team:
                raise HTTPException(status_code=404, detail="Selected team not found in your branch")

            query = query.filter(
                User.branch_id == current_user.branch_id,
                User.team_id == team_id,
            )
        elif current_user.role == UserRole.TEAM_LEAD:
            if not current_user.branch_id or not current_user.team_id:
                raise HTTPException(
                    status_code=400,
                    detail="Team Lead must have branch and team assigned"
                )

            query = query.filter(
                User.branch_id == current_user.branch_id,
                User.team_id == current_user.team_id,
            )
        else:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to view team employees."
            )

        employees = query.order_by(User.full_name.asc()).all()

        if not is_admin(current_user) and current_user.role == UserRole.TEAM_LEAD:
            other_employees = [emp for emp in employees if emp.id != current_user.id]
            self_option = next((emp for emp in employees if emp.id == current_user.id), None)
            if self_option is None and current_user.is_deleted is not True:
                self_option = current_user
            if self_option is not None:
                employees = [self_option] + other_employees

        return [
            {
                "id": emp.id,
                "full_name": emp.full_name,
                "email": emp.email,
                "role": emp.role.value,
                "branch_id": emp.branch_id,
                "team_id": emp.team_id,
            }
            for emp in employees
        ]

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving team employees: {str(e)}")


@router.get("/my-tasks", response_model=list[EmployeeTaskResponse])
def get_my_tasks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Current user retrieves current-day tasks assigned to them.

    My Tasks access rules:
    - User can see only own assigned tasks from current day (IST)
    - Task statuses: ASSIGNED, IN_PROGRESS, COMPLETED
    - Shows start_time, end_time, actual_time_taken_seconds
    - Uses same date logic as Employee Dashboard
    """
    try:
        # Get today's date in IST timezone
        today_ist = get_today_ist()

        # Get tasks assigned to current user for today
        # Prefer task_date, fallback to created_at date
        tasks = db.query(Task).filter(
            Task.assigned_to_id == current_user.id,
            or_(
                Task.task_date == today_ist,
                and_(
                    Task.task_date == None,
                    func.date(Task.created_at) == today_ist
                )
            ),
            Task.is_archived != True
        ).order_by(Task.created_at.desc()).all()

        return [build_employee_task_response(task, db) for task in tasks]

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error retrieving my tasks: {str(e)}")


# ==================== DYNAMIC ROUTES (MUST COME AFTER STATIC ROUTES) ====================

@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get a specific task by ID (with permission checks)"""
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # SECURITY FIX P0: Check if user has permission to view this task
    if not can_access_task(task, current_user):
        raise HTTPException(status_code=403, detail="You do not have permission to view this task")

    return task


@router.patch("/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: int,
    task_update: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update a task (creator, assigned employee, or admin)"""
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        is_creator = is_task_creator(task, current_user)
        is_assigned = is_task_assigned(task, current_user)
        is_admin_user = is_admin(current_user)

        # Admin always has access
        if not (is_creator or is_assigned or is_admin_user):
            raise HTTPException(status_code=403, detail="You do not have permission to edit this task.")

        # Employee can only update certain fields or state
        if not is_admin_user and not is_creator:
            # Assigned employee can only update state and resolution_notes
            allowed_fields = {"state", "resolution_notes"}
            update_fields = set(task_update.model_dump(exclude_unset=True).keys())
            if not update_fields.issubset(allowed_fields):
                raise HTTPException(
                    status_code=403,
                    detail="You do not have permission to edit this task."
                )

        update_data = task_update.model_dump(exclude_unset=True)

        if "state" in update_data:
            new_state = update_data["state"]
            # Convert Pydantic Enum to string value (Pydantic auto-converts "Resolved" to TaskState.RESOLVED)
            if hasattr(new_state, 'value'):
                new_state = new_state.value

            # Validate state transitions for non-admin
            if not is_admin_user and is_assigned and not is_creator:
                # Assigned employee can only move to these states
                allowed_states = ["New", "In Progress", "On Hold", "Resolved"]
                if new_state not in allowed_states:
                    raise HTTPException(
                        status_code=403,
                        detail="You do not have permission to change this state."
                    )

            if new_state == "Resolved":
                if not update_data.get("resolution_notes"):
                    raise HTTPException(status_code=400, detail="Resolution notes are mandatory when marking as Resolved")

            # Record state change and handle time tracking
            # Compare task.state (enum) with new_state (string) safely
            current_state = task.state.value if hasattr(task.state, 'value') else task.state
            if current_state != new_state:
                if new_state == TaskState.IN_PROGRESS.value and is_assigned:
                    if not task.start_time:
                        task.start_time = get_utc_now()
                    put_other_employee_tasks_on_hold(
                        db=db,
                        employee_id=current_user.id,
                        active_task_id=task.id,
                        current_user_id=current_user.id,
                    )

                record_task_state_change(
                    db=db,
                    task=task,
                    new_state=new_state,
                    current_user_id=current_user.id,
                    remarks=update_data.get("resolution_notes"),
                )

        for field, value in update_data.items():
            if value is not None and field != "state":
                setattr(task, field, value)

        if "impact" in update_data or "urgency" in update_data:
            task.priority = calculate_priority(task.impact, task.urgency)

        db.commit()
        db.refresh(task)
        return task

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error updating task: {str(e)}")


@router.post("/{task_id}/resolve", response_model=TaskResponse)
def resolve_task(
    task_id: int,
    resolve_data: TaskResolve,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Resolve a task (assigned employee or admin)"""
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        is_assigned = is_task_assigned(task, current_user)
        is_admin_user = is_admin(current_user)

        if not (is_assigned or is_admin_user):
            raise HTTPException(status_code=403, detail="Only the assigned employee or an Admin can resolve this task.")

        if task.state in [TaskState.RESOLVED, TaskState.CLOSED, TaskState.CANCELED]:
            raise HTTPException(status_code=400, detail="Cannot resolve a task in this state")

        if not resolve_data.resolution_notes:
            raise HTTPException(status_code=400, detail="Resolution notes are mandatory")

        task.resolution_notes = resolve_data.resolution_notes

        # Record state change and handle time tracking
        record_task_state_change(
            db=db,
            task=task,
            new_state=TaskState.RESOLVED.value,
            current_user_id=current_user.id,
            remarks=resolve_data.resolution_notes,
        )

        db.commit()
        db.refresh(task)
        return task

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error resolving task: {str(e)}")


@router.post("/{task_id}/close", response_model=TaskResponse)
def close_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Close a task (creator or admin only, must be resolved)"""
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        is_creator = is_task_creator(task, current_user)
        is_admin_user = is_admin(current_user)

        if not (is_creator or is_admin_user):
            raise HTTPException(status_code=403, detail="Only the task creator or an Admin can close this task.")

        if task.state != TaskState.RESOLVED:
            raise HTTPException(status_code=400, detail="Only resolved tasks can be closed")

        # Record state change and handle time tracking
        record_task_state_change(
            db=db,
            task=task,
            new_state=TaskState.CLOSED.value,
            current_user_id=current_user.id,
        )

        db.commit()
        db.refresh(task)
        return task

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error closing task: {str(e)}")


@router.post("/{task_id}/cancel", response_model=TaskResponse)
def cancel_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cancel a task (creator or admin only)"""
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        is_creator = is_task_creator(task, current_user)
        is_admin_user = is_admin(current_user)

        if not (is_creator or is_admin_user):
            raise HTTPException(status_code=403, detail="Only the task creator or an Admin can cancel this task.")

        if task.state in [TaskState.RESOLVED, TaskState.CLOSED, TaskState.CANCELED]:
            raise HTTPException(status_code=400, detail="Cannot cancel tasks in this state")

        # Record state change and handle time tracking
        record_task_state_change(
            db=db,
            task=task,
            new_state=TaskState.CANCELED.value,
            current_user_id=current_user.id,
        )

        db.commit()
        db.refresh(task)
        return task

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error canceling task: {str(e)}")


@router.post("/{task_id}/reopen", response_model=TaskResponse)
def reopen_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Reopen a task (creator or admin only, must be resolved)"""
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        is_creator = is_task_creator(task, current_user)
        is_admin_user = is_admin(current_user)

        if not (is_creator or is_admin_user):
            raise HTTPException(status_code=403, detail="Only the task creator or an Admin can reopen this task.")

        if task.state != TaskState.RESOLVED:
            raise HTTPException(status_code=400, detail="Only resolved tasks can be reopened")

        # Record state change and handle time tracking
        record_task_state_change(
            db=db,
            task=task,
            new_state=TaskState.REOPENED.value,
            current_user_id=current_user.id,
        )

        db.commit()
        db.refresh(task)
        return task

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error reopening task: {str(e)}")


@router.delete("/{task_id}")
def delete_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a task (admin only)"""
    try:
        if not is_admin(current_user):
            raise HTTPException(status_code=403, detail="Only Admin can delete this task.")

        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        db.delete(task)
        db.commit()
        return {"message": "Task deleted successfully"}

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error deleting task: {str(e)}")


# Role-scoped task assignment endpoints

@router.post("/assign", response_model=TaskAssignmentResponse)
def assign_task(
    task_data: TaskAssignmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Assign a task to an employee within the current user's scope.

    Assignment rules:
    - Admin can assign to any active employee or team lead.
    - Branch Manager can assign to any active employee or team lead in their branch.
    - Team Lead can assign to an active employee in their own team, or to themself.
    - No priority, due_date, estimated_time fields in this flow
    """
    try:
        current_user_is_admin = is_admin(current_user)
        current_user_is_branch_manager = (
            not current_user_is_admin
            and current_user.role == UserRole.BRANCH_MANAGER
        )
        current_user_is_team_lead = (
            not current_user_is_admin
            and current_user.role == UserRole.TEAM_LEAD
        )

        if not (current_user_is_admin or current_user_is_branch_manager or current_user_is_team_lead):
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to assign tasks."
            )

        if current_user_is_branch_manager and not current_user.branch_id:
            raise HTTPException(
                status_code=400,
                detail="Branch Manager must have branch assigned"
            )

        if current_user_is_team_lead and (not current_user.branch_id or not current_user.team_id):
            raise HTTPException(
                status_code=400,
                detail="Team Lead must have branch and team assigned"
            )

        # Verify assigned employee exists
        assigned_employee = db.query(User).filter(
            User.id == task_data.assigned_to_id,
            User.status == UserStatus.ACTIVE,
            User.is_deleted != True,
        ).first()
        if not assigned_employee:
            raise HTTPException(
                status_code=404,
                detail="Assigned employee not found or inactive"
            )

        is_self_assignment = assigned_employee.id == current_user.id

        valid_role_for_admin_or_manager = assigned_employee.role in [UserRole.EMPLOYEE, UserRole.TEAM_LEAD]
        valid_role_for_team_lead = assigned_employee.role == UserRole.EMPLOYEE or is_self_assignment

        if (
            (current_user_is_admin or current_user_is_branch_manager)
            and not valid_role_for_admin_or_manager
        ):
            raise HTTPException(
                status_code=400,
                detail="Can only assign tasks to employees or team leads"
            )

        if current_user_is_team_lead and not valid_role_for_team_lead:
            raise HTTPException(
                status_code=400,
                detail="Can only assign tasks to employees or yourself"
            )

        if not assigned_employee.branch_id or not assigned_employee.team_id:
            raise HTTPException(status_code=400, detail="Assigned employee must have branch and team assigned")

        if current_user_is_branch_manager and assigned_employee.branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Can only assign tasks inside your own branch")

        if current_user_is_team_lead and (
            assigned_employee.branch_id != current_user.branch_id or
            assigned_employee.team_id != current_user.team_id
        ):
            raise HTTPException(status_code=403, detail="Can only assign tasks inside your own team")

        branch = db.query(Branch).filter(Branch.id == assigned_employee.branch_id).first()
        team = db.query(Team).filter(
            Team.id == assigned_employee.team_id,
            Team.is_deleted != True,
        ).first()

        if not branch or not team:
            raise HTTPException(status_code=400, detail="Assigned employee branch or team is not available")

        # Generate task number
        last_task = db.query(Task).order_by(Task.id.desc()).first()
        task_number = generate_task_number(last_task.task_number if last_task else None)

        # Create task with ASSIGNED status
        new_task = Task(
            task_number=task_number,
            title=task_data.title,
            description=task_data.description,
            caller=current_user.full_name,
            created_by_id=current_user.id,
            assigned_to=assigned_employee.full_name,
            assigned_to_id=task_data.assigned_to_id,
            branch_id=assigned_employee.branch_id,
            team_id=assigned_employee.team_id,
            state=TaskState.NEW,
            task_date=task_data.scheduled_date.date() if task_data.scheduled_date else None,
            task_type=(task_data.task_type or "CUSTOM").upper(),
            # Set defaults for legacy task fields
            short_description=task_data.title[:100],
            category="Task Assignment",
            subcategory="Role Assignment",
            assignment_group=team.name,
        )

        db.add(new_task)
        db.commit()
        db.refresh(new_task)

        return TaskAssignmentResponse(
            id=new_task.id,
            title=new_task.title,
            description=new_task.description,
            task_date=new_task.task_date,
            branch_id=new_task.branch_id,
            branch_name=branch.name,
            team_id=new_task.team_id,
            team_name=team.name,
            assigned_to_id=new_task.assigned_to_id,
            assigned_employee_name=assigned_employee.full_name,
            created_by_id=new_task.created_by_id,
            created_by_name=current_user.full_name,
            state=get_task_display_state(new_task),
            start_time=new_task.start_time,
            end_time=new_task.end_time,
            actual_time_taken_seconds=new_task.actual_time_taken_seconds,
            completion_remark=new_task.completion_remark,
            created_at=new_task.created_at,
            updated_at=new_task.updated_at,
        )

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error assigning task: {str(e)}")


@router.patch("/{task_id}/start", response_model=EmployeeTaskResponse)
def start_task(
    task_id: int,
    request: TaskStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Employee starts or resumes an assigned task.

    Rules:
    - Employee must be assigned to task
    - Task must be New or On Hold
    - Only one task per employee can be In Progress at a time
    - Starting this task automatically moves other In Progress tasks to On Hold
    """
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        if task.assigned_to_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Only assigned employee can start this task."
            )

        if task.state == TaskState.IN_PROGRESS:
            raise HTTPException(status_code=400, detail="Task is already in progress.")

        if task.state in [TaskState.CLOSED, TaskState.CANCELED, TaskState.RESOLVED]:
            raise HTTPException(status_code=400, detail="This task cannot be started.")

        if task.state not in [TaskState.NEW, TaskState.ON_HOLD]:
            raise HTTPException(status_code=400, detail="Only assigned or held tasks can be started.")

        if not task.start_time:
            task.start_time = get_utc_now()

        put_other_employee_tasks_on_hold(
            db=db,
            employee_id=current_user.id,
            active_task_id=task.id,
            current_user_id=current_user.id,
        )

        record_task_state_change(
            db=db,
            task=task,
            new_state=TaskState.IN_PROGRESS.value,
            current_user_id=current_user.id,
            remarks="Task started by employee.",
        )

        db.commit()
        db.refresh(task)

        return build_employee_task_response(task, db)

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error starting task: {str(e)}")


@router.patch("/{task_id}/complete", response_model=EmployeeTaskResponse)
def complete_task(
    task_id: int,
    request: TaskCompleteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Employee completes an in-progress task.

    Employee task rules:
    - Employee must be assigned to task
    - Task status must be IN_PROGRESS
    - start_time must exist
    - end_time must be null
    - Sets end_time = now and status = COMPLETED
    - Calculates actual_time_taken_seconds = (end_time - start_time).total_seconds()
    - Cannot complete before start
    - Cannot complete twice
    """
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        if task.assigned_to_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Only assigned employee can complete this task."
            )

        # Verify task has been started
        if not task.start_time:
            raise HTTPException(
                status_code=400,
                detail="Task must be started before completion."
            )

        # Verify task status is IN_PROGRESS
        if task.state != TaskState.IN_PROGRESS:
            raise HTTPException(
                status_code=400,
                detail="Task must be in progress before completion."
            )

        completion_remark = request.completion_remark.strip()
        if not completion_remark:
            raise HTTPException(status_code=400, detail="Completion remark is required.")

        end_time = get_utc_now()
        task.end_time = end_time
        task.completed_at = end_time
        task.completion_remark = completion_remark

        record_task_state_change(
            db=db,
            task=task,
            new_state=TaskState.CLOSED.value,
            current_user_id=current_user.id,
            remarks=completion_remark,
        )

        # Calculate actual time taken in seconds
        # Normalize both datetimes to naive UTC to handle mixed timezone-aware/naive data
        if task.work_time_seconds:
            task.actual_time_taken_seconds = task.work_time_seconds
        elif task.start_time:
            try:
                start_time_normalized = normalize_to_naive_utc(task.start_time)
                end_time_normalized = normalize_to_naive_utc(end_time)

                if start_time_normalized and end_time_normalized:
                    time_delta = end_time_normalized - start_time_normalized
                    # Ensure non-negative (in case of clock skew or old bad data)
                    task.actual_time_taken_seconds = max(0, int(time_delta.total_seconds()))
                else:
                    task.actual_time_taken_seconds = 0
            except Exception as calc_err:
                # Log error but don't fail the entire operation
                # Set to 0 as safe fallback
                logger.error(f"Error calculating time delta: {str(calc_err)}")
                task.actual_time_taken_seconds = 0

        db.commit()
        db.refresh(task)

        return build_employee_task_response(task, db)

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error completing task: {str(e)}")


@router.patch("/{task_id}/hold", response_model=EmployeeTaskResponse)
def hold_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Employee manually moves their in-progress task to hold.
    """
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        if task.assigned_to_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Only assigned employee can hold this task."
            )

        if task.state != TaskState.IN_PROGRESS:
            raise HTTPException(
                status_code=400,
                detail="Only in-progress tasks can be moved to hold."
            )

        record_task_state_change(
            db=db,
            task=task,
            new_state=TaskState.ON_HOLD.value,
            current_user_id=current_user.id,
            remarks="Task manually moved to hold by employee.",
        )

        db.commit()
        db.refresh(task)

        return build_employee_task_response(task, db)

    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Error holding task: {str(e)}")


# Task Comments Endpoints

@router.get("/{task_id}/comments", response_model=TaskCommentListResponse)
def get_task_comments(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get all non-deleted comments for a task.

    Rules:
    - Admin can view comments on any task
    - Task creator can view comments
    - Assigned employee can view comments
    - Returns oldest comments first
    """
    # Check if task exists
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Check if user can access this task
    if not can_access_task(task, current_user):
        raise HTTPException(status_code=403, detail="Not allowed to view comments on this task")

    # Get non-deleted comments, sorted oldest first
    comments = db.query(TaskComment).filter(
        TaskComment.task_id == task_id,
        TaskComment.is_deleted == False
    ).order_by(TaskComment.created_at.asc()).all()

    # Build response with user details
    comment_responses = []
    for comment in comments:
        user = db.query(User).filter(User.id == comment.user_id).first()
        comment_responses.append(TaskCommentResponse(
            id=comment.id,
            task_id=comment.task_id,
            user_id=comment.user_id,
            user_name=user.full_name if user else "Unknown",
            user_role=user.role.value if user else "Unknown",
            comment_text=comment.comment_text,
            created_at=comment.created_at,
            updated_at=comment.updated_at
        ))

    return TaskCommentListResponse(
        total=len(comment_responses),
        comments=comment_responses
    )


@router.get("/{task_id}/details")
def get_task_details_for_modal(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get complete task details for read-only modal viewing.

    Authorization:
    - Admin/HR Admin: Can view any task
    - Branch Manager: Can view tasks in own branch
    - Team Lead: Can view tasks in own branch and team
    - Employee: Can view tasks assigned to self
    """
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    role = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role

    if has_admin_access(current_user):
        pass
    elif role == "Branch Manager":
        if task.branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Cannot view tasks outside your branch")
    elif role == "Team Lead":
        if task.branch_id != current_user.branch_id or task.team_id != current_user.team_id:
            raise HTTPException(status_code=403, detail="Cannot view tasks outside your team")
    elif role == "Employee":
        if task.assigned_to_id != current_user.id:
            raise HTTPException(status_code=403, detail="Can only view tasks assigned to you")
    else:
        raise HTTPException(status_code=403, detail="Unknown role")

    branch = db.query(Branch).filter(Branch.id == task.branch_id).first()
    team = db.query(Team).filter(Team.id == task.team_id).first()
    assigned_to = db.query(User).filter(User.id == task.assigned_to_id).first()
    created_by = db.query(User).filter(User.id == task.created_by_id).first()

    task_state = get_task_display_state(task)

    return {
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
        "status": task_state,
        "start_time": to_iso8601(task.start_time),
        "end_time": to_iso8601(task.end_time),
        "actual_time_taken_seconds": task.actual_time_taken_seconds,
        "completion_remark": task.completion_remark,
        "created_at": to_iso8601(task.created_at),
    }

@router.post("/{task_id}/comments", response_model=TaskCommentResponse)
def add_task_comment(
    task_id: int,
    request: TaskCommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Add a comment to a task.

    Rules:
    - Admin can comment on any task
    - Task creator can comment
    - Assigned employee can comment
    - Comment text is required and cannot be empty
    """
    # Validate comment text
    if not request.comment_text or not request.comment_text.strip():
        raise HTTPException(status_code=400, detail="Comment text is required")

    # Check if task exists
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Check if user can access this task
    if not can_access_task(task, current_user):
        raise HTTPException(status_code=403, detail="Not allowed to comment on this task")

    # Create comment
    comment = TaskComment(
        task_id=task_id,
        user_id=current_user.id,
        comment_text=request.comment_text.strip(),
        is_deleted=False,
        created_at=get_utc_now()
    )

    db.add(comment)
    db.commit()
    db.refresh(comment)

    # Create notifications for task recipients (task creator and assigned employee)
    # Do not notify the user who wrote the comment
    recipients = set()

    if task.created_by_id and task.created_by_id != current_user.id:
        recipients.add(task.created_by_id)

    if task.assigned_to_id and task.assigned_to_id != current_user.id:
        recipients.add(task.assigned_to_id)

    # Create notification for each recipient
    if recipients:
        task_title = task.short_description or "Task"
        commenter_name = current_user.full_name or "Someone"

        for recipient_id in recipients:
            create_notification(
                db=db,
                user_id=recipient_id,
                title=f"New Comment on Task {task.task_number}",
                message=f"{commenter_name} added a comment on task \"{task_title}\".",
                notification_type="TASK_COMMENT",
                reference_type="task",
                reference_id=task_id
            )

    return TaskCommentResponse(
        id=comment.id,
        task_id=comment.task_id,
        user_id=comment.user_id,
        user_name=current_user.full_name,
        user_role=current_user.role.value,
        comment_text=comment.comment_text,
        created_at=comment.created_at,
        updated_at=comment.updated_at
    )


@router.patch("/task-comments/{comment_id}", response_model=TaskCommentResponse)
def update_task_comment(
    comment_id: int,
    request: TaskCommentUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Edit a task comment.

    Rules:
    - Comment owner can edit own comment
    - Admin can edit any comment
    - Cannot edit deleted comments
    - Comment text is required and cannot be empty
    """
    # Validate comment text
    if not request.comment_text or not request.comment_text.strip():
        raise HTTPException(status_code=400, detail="Comment text is required")

    # Get comment
    comment = db.query(TaskComment).filter(TaskComment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    # Check if comment is deleted
    if comment.is_deleted:
        raise HTTPException(status_code=400, detail="Cannot edit deleted comment")

    # Check permission
    is_owner = comment.user_id == current_user.id
    if not is_owner and not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Not allowed to edit this comment")

    # Update comment
    comment.comment_text = request.comment_text.strip()
    comment.updated_at = get_utc_now()

    db.commit()
    db.refresh(comment)

    # Get user info
    user = db.query(User).filter(User.id == comment.user_id).first()

    return TaskCommentResponse(
        id=comment.id,
        task_id=comment.task_id,
        user_id=comment.user_id,
        user_name=user.full_name if user else "Unknown",
        user_role=user.role.value if user else "Unknown",
        comment_text=comment.comment_text,
        created_at=comment.created_at,
        updated_at=comment.updated_at
    )


@router.delete("/task-comments/{comment_id}")
def delete_task_comment(
    comment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Soft delete a task comment.

    Rules:
    - Comment owner can delete own comment
    - Admin can delete any comment
    - Sets is_deleted = true (soft delete)
    - Sets deleted_at timestamp
    - Sets deleted_by_id if user info available
    """
    # Get comment
    comment = db.query(TaskComment).filter(TaskComment.id == comment_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    # Check permission
    is_owner = comment.user_id == current_user.id
    if not is_owner and not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Not allowed to delete this comment")

    # Soft delete
    comment.is_deleted = True
    comment.deleted_at = get_utc_now()
    comment.deleted_by_id = current_user.id

    db.commit()

    return {"message": "Comment deleted successfully"}

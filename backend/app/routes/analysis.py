from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from ..database import get_db
from ..models import Task, TaskState, User, UserRole, Branch, Team, UserStatus
from ..schemas import (
    TaskAnalysisSummaryResponse,
    BranchAnalysisRow,
    TeamAnalysisRow,
    BranchAnalysisSummaryResponse,
    TeamAnalysisSummaryResponse,
    TaskAnalysisTaskRow,
    EmployeePerformanceEmployee,
    EmployeePerformanceRepeatRow,
    EmployeePerformanceResponse,
    EmployeePerformanceSummary,
    EmployeePerformanceTaskRow,
)
from ..security import get_current_user
from ..authorization import has_admin_access
from ..task_status import NOT_COMPLETED_STATUS, get_task_display_state

router = APIRouter(prefix="/api/task-analysis", tags=["analysis"])


def calculate_analysis_summary(tasks):
    """Calculate summary metrics from task list"""
    total_tasks = len(tasks)
    assigned_tasks = sum(1 for t in tasks if t.state == TaskState.NEW)
    in_progress_tasks = sum(1 for t in tasks if t.state == TaskState.IN_PROGRESS)
    completed_tasks = sum(1 for t in tasks if t.state == TaskState.CLOSED)

    total_time = sum(t.actual_time_taken_seconds or 0 for t in tasks if t.state == TaskState.CLOSED)
    avg_time = total_time / completed_tasks if completed_tasks > 0 else 0

    return {
        "total_tasks": total_tasks,
        "assigned_tasks": assigned_tasks,
        "in_progress_tasks": in_progress_tasks,
        "completed_tasks": completed_tasks,
        "total_actual_time_seconds": total_time,
        "average_actual_time_seconds": avg_time,
    }


def state_value(task):
    """Return a task state as a plain display string."""
    return get_task_display_state(task)


def user_status_value(user):
    return user.status.value if hasattr(user.status, "value") else str(user.status)


def user_role_value(user):
    return user.role.value if hasattr(user.role, "value") else str(user.role)


def task_title(task):
    return (task.title or task.short_description or "Untitled Task").strip()


def task_duration_seconds(task):
    return int(task.actual_time_taken_seconds or task.work_time_seconds or 0)


def get_branch_name(db: Session, branch_id):
    if not branch_id:
        return "N/A"
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    return branch.name if branch else "N/A"


def get_team_name(db: Session, team_id):
    if not team_id:
        return "N/A"
    team = db.query(Team).filter(
        Team.id == team_id,
        Team.is_deleted != True,
    ).first()
    return team.name if team else "N/A"


def scoped_employee_query(db: Session, current_user: User):
    """Employees visible to Admin/HR or Branch Manager."""
    query = db.query(User).filter(
        User.is_deleted != True,
        User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
    )

    if has_admin_access(current_user):
        return query

    if current_user.role == UserRole.BRANCH_MANAGER:
        if not current_user.branch_id:
            raise HTTPException(status_code=400, detail="Branch Manager must have a branch assigned")
        return query.filter(User.branch_id == current_user.branch_id)

    raise HTTPException(status_code=403, detail="You do not have permission to view employee performance.")


def ensure_employee_visible(db: Session, current_user: User, employee_id: int):
    employee = scoped_employee_query(db, current_user).filter(User.id == employee_id).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found or not available in your scope")
    return employee


def build_employee_response(db: Session, employee: User) -> EmployeePerformanceEmployee:
    return EmployeePerformanceEmployee(
        id=employee.id,
        full_name=employee.full_name,
        email=employee.email,
        role=user_role_value(employee),
        status=user_status_value(employee),
        branch_id=employee.branch_id,
        branch_name=get_branch_name(db, employee.branch_id),
        team_id=employee.team_id,
        team_name=get_team_name(db, employee.team_id),
    )


def build_performance_task_row(db: Session, task: Task) -> EmployeePerformanceTaskRow:
    created_by = db.query(User).filter(User.id == task.created_by_id).first() if task.created_by_id else None
    return EmployeePerformanceTaskRow(
        task_id=task.id,
        task_number=task.task_number,
        title=task_title(task),
        description=task.description or "",
        task_type=task.task_type or "CUSTOM",
        state=state_value(task),
        branch_name=get_branch_name(db, task.branch_id),
        team_name=get_team_name(db, task.team_id),
        created_by_name=created_by.full_name if created_by else None,
        start_time=task.start_time,
        end_time=task.end_time,
        created_at=task.created_at,
        task_date=task.task_date,
        actual_time_taken_seconds=int(task.actual_time_taken_seconds or 0),
        work_time_seconds=int(task.work_time_seconds or 0),
        time_taken_seconds=task_duration_seconds(task),
        completion_remark=task.completion_remark,
    )


@router.get("/summary", response_model=TaskAnalysisSummaryResponse)
def get_analysis_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get task analysis summary based on user role.

    PHASE 9 REQUIREMENT:
    - Admin: All tasks
    - Branch Manager: Own branch tasks
    - Team Lead: Own team tasks
    - Employee: 403 Forbidden
    """
    try:
        if has_admin_access(current_user):
            tasks = db.query(Task).all()
        elif current_user.role == UserRole.BRANCH_MANAGER:
            if not current_user.branch_id:
                raise HTTPException(status_code=400, detail="Branch Manager must have a branch assigned")
            tasks = db.query(Task).filter(Task.branch_id == current_user.branch_id).all()
        elif current_user.role == UserRole.TEAM_LEAD:
            if not current_user.team_id:
                raise HTTPException(status_code=400, detail="Team Lead must have a team assigned")
            tasks = db.query(Task).filter(Task.team_id == current_user.team_id).all()
        else:
            raise HTTPException(status_code=403, detail="You do not have permission to view this analysis.")

        summary = calculate_analysis_summary(tasks)
        return TaskAnalysisSummaryResponse(**summary)

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error calculating summary: {str(e)}")


@router.get("/branch-wise", response_model=list[BranchAnalysisRow])
def get_branch_wise_analysis(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get branch-wise task analysis.

    PHASE 9 REQUIREMENT:
    - Admin only
    - Returns analysis for each branch
    """
    try:
        if not has_admin_access(current_user):
            raise HTTPException(status_code=403, detail="You do not have permission to view this analysis.")

        # Get all branches
        branches = db.query(Branch).filter(Branch.is_active == True).all()

        result = []
        for branch in branches:
            tasks = db.query(Task).filter(Task.branch_id == branch.id).all()

            branch_summary = calculate_analysis_summary(tasks)

            result.append(BranchAnalysisRow(
                branch_id=branch.id,
                branch_name=branch.name,
                total_tasks=branch_summary["total_tasks"],
                assigned_tasks=branch_summary["assigned_tasks"],
                in_progress_tasks=branch_summary["in_progress_tasks"],
                completed_tasks=branch_summary["completed_tasks"],
                total_actual_time_seconds=branch_summary["total_actual_time_seconds"],
            ))

        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting branch-wise analysis: {str(e)}")


@router.get("/team-wise", response_model=list[TeamAnalysisRow])
def get_team_wise_analysis(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get team-wise task analysis.

    PHASE 9 REQUIREMENT:
    - Admin: All teams
    - Branch Manager: Teams in own branch
    """
    try:
        if has_admin_access(current_user):
            teams = db.query(Team).filter(
                Team.is_active == True,
                Team.is_deleted != True,
            ).all()
        elif current_user.role == UserRole.BRANCH_MANAGER:
            if not current_user.branch_id:
                raise HTTPException(status_code=400, detail="Branch Manager must have a branch assigned")
            teams = db.query(Team).filter(
                Team.branch_id == current_user.branch_id,
                Team.is_active == True,
                Team.is_deleted != True,
            ).all()
        else:
            raise HTTPException(status_code=403, detail="You do not have permission to view this analysis.")

        result = []
        for team in teams:
            branch = db.query(Branch).filter(Branch.id == team.branch_id).first()
            tasks = db.query(Task).filter(Task.team_id == team.id).all()

            team_summary = calculate_analysis_summary(tasks)

            result.append(TeamAnalysisRow(
                branch_id=team.branch_id,
                branch_name=branch.name if branch else "Unknown",
                team_id=team.id,
                team_name=team.name,
                total_tasks=team_summary["total_tasks"],
                assigned_tasks=team_summary["assigned_tasks"],
                in_progress_tasks=team_summary["in_progress_tasks"],
                completed_tasks=team_summary["completed_tasks"],
                total_actual_time_seconds=team_summary["total_actual_time_seconds"],
            ))

        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting team-wise analysis: {str(e)}")


@router.get("/my-team", response_model=TeamAnalysisSummaryResponse)
def get_my_team_analysis(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get own team analysis.

    PHASE 9 REQUIREMENT:
    - Team Lead only
    - Returns analysis for own team
    """
    try:
        if current_user.role != UserRole.TEAM_LEAD:
            raise HTTPException(status_code=403, detail="You do not have permission to view this analysis.")

        if not current_user.team_id:
            raise HTTPException(status_code=400, detail="Team Lead must have a team assigned")

        team = db.query(Team).filter(
            Team.id == current_user.team_id,
            Team.is_deleted != True,
        ).first()
        if not team:
            raise HTTPException(status_code=404, detail="Team not found")

        branch = db.query(Branch).filter(Branch.id == team.branch_id).first()

        tasks = db.query(Task).filter(Task.team_id == current_user.team_id).all()
        summary = calculate_analysis_summary(tasks)

        return TeamAnalysisSummaryResponse(
            team_id=team.id,
            team_name=team.name,
            branch_id=team.branch_id,
            branch_name=branch.name if branch else "Unknown",
            total_tasks=summary["total_tasks"],
            assigned_tasks=summary["assigned_tasks"],
            in_progress_tasks=summary["in_progress_tasks"],
            completed_tasks=summary["completed_tasks"],
            total_actual_time_seconds=summary["total_actual_time_seconds"],
            average_actual_time_seconds=summary["average_actual_time_seconds"],
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting team analysis: {str(e)}")


@router.get("/employees", response_model=list[EmployeePerformanceEmployee])
def get_employee_performance_employees(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    query_text: str = Query("", alias="query"),
    branch_id: int | None = Query(None),
    team_id: int | None = Query(None),
):
    """
    Get employees available for performance analysis.

    - Admin/HR: all Employee and Team Lead users
    - Branch Manager: Employee and Team Lead users in own branch
    """
    try:
        query = scoped_employee_query(db, current_user)

        if branch_id is not None:
            query = query.filter(User.branch_id == branch_id)

        if team_id is not None:
            query = query.filter(User.team_id == team_id)

        if query_text and query_text.strip():
            search = f"%{query_text.strip()}%"
            query = query.filter(or_(User.full_name.ilike(search), User.email.ilike(search)))

        employees = query.order_by(User.full_name).all()
        return [build_employee_response(db, employee) for employee in employees]

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting employees for performance analysis: {str(e)}")


@router.get("/employee-performance/{employee_id}", response_model=EmployeePerformanceResponse)
def get_employee_performance(
    employee_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
):
    """
    Get detailed task performance for one employee.

    Includes total tasks, completed tasks, total time, per-task time,
    repeated task counts, and the slowest tasks.
    """
    try:
        if start_date and end_date and start_date > end_date:
            raise HTTPException(status_code=400, detail="Start date cannot be after end date")

        employee = ensure_employee_visible(db, current_user, employee_id)

        tasks = db.query(Task).filter(
            Task.assigned_to_id == employee.id
        ).order_by(Task.created_at.desc()).all()

        def effective_task_date(task):
            if task.task_date:
                return task.task_date
            if task.created_at:
                return task.created_at.date()
            return None

        if start_date or end_date:
            filtered_tasks = []
            for task in tasks:
                current_task_date = effective_task_date(task)
                if not current_task_date:
                    continue
                if start_date and current_task_date < start_date:
                    continue
                if end_date and current_task_date > end_date:
                    continue
                filtered_tasks.append(task)
            tasks = filtered_tasks

        task_rows = [build_performance_task_row(db, task) for task in tasks]
        time_rows = [row for row in task_rows if row.time_taken_seconds > 0]
        total_time = sum(row.time_taken_seconds for row in task_rows)
        total_work_time = sum(row.work_time_seconds for row in task_rows)
        average_time = total_time / len(time_rows) if time_rows else 0
        longest_time = max((row.time_taken_seconds for row in task_rows), default=0)

        completed_tasks = sum(1 for row in task_rows if row.state == TaskState.CLOSED.value)
        assigned_tasks = sum(1 for row in task_rows if row.state == TaskState.NEW.value)
        in_progress_tasks = sum(1 for row in task_rows if row.state == TaskState.IN_PROGRESS.value)
        not_completed_tasks = sum(1 for row in task_rows if row.state == NOT_COMPLETED_STATUS)
        canceled_tasks = sum(1 for row in task_rows if row.state == TaskState.CANCELED.value)

        repeat_groups = {}
        for row in task_rows:
            key = row.title.strip().lower()
            if key not in repeat_groups:
                repeat_groups[key] = {
                    "title": row.title,
                    "task_type": row.task_type,
                    "rows": [],
                }
            repeat_groups[key]["rows"].append(row)

        repeat_analysis = []
        for group in repeat_groups.values():
            rows = group["rows"]
            total_group_time = sum(row.time_taken_seconds for row in rows)
            repeat_count = len(rows)
            completed_count = sum(1 for row in rows if row.state == TaskState.CLOSED.value)
            last_task_at = max((row.created_at for row in rows if row.created_at), default=None)

            repeat_analysis.append(EmployeePerformanceRepeatRow(
                title=group["title"],
                task_type=group["task_type"],
                repeat_count=repeat_count,
                completed_count=completed_count,
                total_time_seconds=total_group_time,
                average_time_seconds=total_group_time / repeat_count if repeat_count else 0,
                max_time_seconds=max((row.time_taken_seconds for row in rows), default=0),
                last_task_at=last_task_at,
            ))

        repeat_analysis.sort(
            key=lambda row: (-row.repeat_count, -row.total_time_seconds, row.title.lower())
        )

        slowest_tasks = sorted(
            [row for row in task_rows if row.time_taken_seconds > 0],
            key=lambda row: row.time_taken_seconds,
            reverse=True,
        )[:10]

        summary = EmployeePerformanceSummary(
            total_tasks=len(task_rows),
            completed_tasks=completed_tasks,
            assigned_tasks=assigned_tasks,
            in_progress_tasks=in_progress_tasks,
            not_completed_tasks=not_completed_tasks,
            canceled_tasks=canceled_tasks,
            total_time_seconds=total_time,
            total_work_time_seconds=total_work_time,
            average_time_seconds=average_time,
            longest_task_seconds=longest_time,
            repeated_task_groups=sum(1 for row in repeat_analysis if row.repeat_count > 1),
            tasks_with_time=len(time_rows),
        )

        return EmployeePerformanceResponse(
            employee=build_employee_response(db, employee),
            summary=summary,
            task_times=task_rows,
            repeat_analysis=repeat_analysis,
            slowest_tasks=slowest_tasks,
        )

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting employee performance: {str(e)}")


@router.get("/task-list", response_model=list[TaskAnalysisTaskRow])
def get_analysis_task_list(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get task list for analysis based on user role.

    PHASE 9 REQUIREMENT:
    - Admin: All tasks
    - Branch Manager: Own branch tasks
    - Team Lead: Own team tasks
    - Employee: 403 Forbidden
    """
    try:
        if has_admin_access(current_user):
            tasks = db.query(Task).order_by(Task.created_at.desc()).all()
        elif current_user.role == UserRole.BRANCH_MANAGER:
            if not current_user.branch_id:
                raise HTTPException(status_code=400, detail="Branch Manager must have a branch assigned")
            tasks = db.query(Task).filter(
                Task.branch_id == current_user.branch_id
            ).order_by(Task.created_at.desc()).all()
        elif current_user.role == UserRole.TEAM_LEAD:
            if not current_user.team_id:
                raise HTTPException(status_code=400, detail="Team Lead must have a team assigned")
            tasks = db.query(Task).filter(
                Task.team_id == current_user.team_id
            ).order_by(Task.created_at.desc()).all()
        else:
            raise HTTPException(status_code=403, detail="You do not have permission to view this analysis.")

        result = []
        for task in tasks:
            branch = db.query(Branch).filter(Branch.id == task.branch_id).first() if task.branch_id else None
            team = db.query(Team).filter(Team.id == task.team_id).first() if task.team_id else None
            assigned_user = db.query(User).filter(User.id == task.assigned_to_id).first() if task.assigned_to_id else None

            result.append(TaskAnalysisTaskRow(
                task_id=task.id,
                title=task.title or task.short_description,
                description=task.description,
                branch_name=branch.name if branch else "N/A",
                team_name=team.name if team else "N/A",
                assigned_employee_name=assigned_user.full_name if assigned_user else task.assigned_to or "Unassigned",
                state=get_task_display_state(task),
                start_time=task.start_time,
                end_time=task.end_time,
                actual_time_taken_seconds=task.actual_time_taken_seconds or 0,
                completion_remark=task.completion_remark,
                created_at=task.created_at,
            ))

        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting task list: {str(e)}")

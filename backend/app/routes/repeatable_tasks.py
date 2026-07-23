from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel
from typing import Optional

from ..database import get_db
from ..models import EmployeeRepeatableTask, RepeatableTask, UserRole, UserStatus
from ..security import get_current_user
from ..models import User
from ..authorization import has_admin_access

router = APIRouter(prefix="/api/repeatable-tasks", tags=["repeatable-tasks"])


class EmployeeRepeatableTaskCreate(BaseModel):
    assigned_to_id: int
    name: str
    description: Optional[str] = None


class EmployeeRepeatableTaskUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


def require_task_assignee(current_user: User, employee_id: int, db: Session) -> User:
    """Return an active employee/team lead inside the current user's assignment scope."""

    employee = db.query(User).filter(
        User.id == employee_id,
        User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
        User.status == UserStatus.ACTIVE,
        User.is_deleted != True,
    ).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee or Team Lead not found or inactive")

    if has_admin_access(current_user):
        return employee

    if current_user.role == UserRole.BRANCH_MANAGER:
        if not current_user.branch_id:
            raise HTTPException(status_code=400, detail="Branch Manager must have branch assigned")
        if employee.branch_id != current_user.branch_id:
            raise HTTPException(status_code=403, detail="Employee must belong to your own branch")
        return employee

    if current_user.role == UserRole.TEAM_LEAD:
        if not current_user.branch_id or not current_user.team_id:
            raise HTTPException(status_code=400, detail="Team Lead must have branch and team assigned")
        if employee.role != UserRole.EMPLOYEE and employee.id != current_user.id:
            raise HTTPException(status_code=403, detail="Team Lead can manage repeated tasks only for team employees or themself")
        if employee.branch_id != current_user.branch_id or employee.team_id != current_user.team_id:
            raise HTTPException(status_code=403, detail="Employee must belong to your own team")
        return employee

    raise HTTPException(status_code=403, detail="You cannot manage employee repeated tasks")


@router.get("/", response_model=list)
def get_repeatable_tasks(
    assigned_to_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Get repeatable tasks.

    - Without assigned_to_id: returns legacy global repeatable tasks.
    - With assigned_to_id: returns active tasks saved for that employee.

    Returns:
        list: List of active repeatable tasks
    """
    try:
        if assigned_to_id is not None:
            employee = require_task_assignee(current_user, assigned_to_id, db)
            tasks = db.query(EmployeeRepeatableTask).filter(
                EmployeeRepeatableTask.assigned_to_id == employee.id,
                EmployeeRepeatableTask.is_active == True,
            ).order_by(EmployeeRepeatableTask.name).all()

            return [
                {
                    "id": task.id,
                    "name": task.name,
                    "description": task.description,
                    "assigned_to_id": task.assigned_to_id,
                    "employee_name": employee.full_name,
                    "is_active": task.is_active,
                }
                for task in tasks
            ]

        tasks = db.query(RepeatableTask).filter(
            RepeatableTask.is_active == True
        ).order_by(RepeatableTask.name).all()

        return [
            {
                "id": task.id,
                "name": task.name,
                "description": task.description,
                "is_active": task.is_active,
            }
            for task in tasks
        ]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error fetching repeatable tasks: {str(e)}")


@router.post("/employee", response_model=dict)
def create_employee_repeatable_task(
    task_data: EmployeeRepeatableTaskCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a repeated task saved for a specific scoped employee/team lead."""
    try:
        employee = require_task_assignee(current_user, task_data.assigned_to_id, db)
        task_name = (task_data.name or "").strip()
        task_description = (task_data.description or "").strip() or task_name

        if not task_name:
            raise HTTPException(status_code=400, detail="Task name is required")

        duplicate = db.query(EmployeeRepeatableTask).filter(
            EmployeeRepeatableTask.assigned_to_id == employee.id,
            EmployeeRepeatableTask.is_active == True,
            func.lower(EmployeeRepeatableTask.name) == task_name.lower(),
        ).first()
        if duplicate:
            raise HTTPException(status_code=400, detail="This repeated task already exists for selected employee")

        new_task = EmployeeRepeatableTask(
            name=task_name,
            description=task_description,
            assigned_to_id=employee.id,
            created_by_id=current_user.id,
            branch_id=employee.branch_id,
            team_id=employee.team_id,
            is_active=True,
        )

        db.add(new_task)
        db.commit()
        db.refresh(new_task)

        return {
            "id": new_task.id,
            "name": new_task.name,
            "description": new_task.description,
            "assigned_to_id": new_task.assigned_to_id,
            "employee_name": employee.full_name,
            "is_active": new_task.is_active,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error creating repeated task: {str(e)}")


@router.patch("/employee/{task_id}", response_model=dict)
def update_employee_repeatable_task(
    task_id: int,
    task_data: EmployeeRepeatableTaskUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update a repeated task saved for a specific scoped employee/team lead."""
    try:
        repeatable_task = db.query(EmployeeRepeatableTask).filter(
            EmployeeRepeatableTask.id == task_id,
            EmployeeRepeatableTask.is_active == True,
        ).first()
        if not repeatable_task:
            raise HTTPException(status_code=404, detail="Repeated task not found")

        employee = require_task_assignee(current_user, repeatable_task.assigned_to_id, db)
        task_name = (
            task_data.name.strip()
            if task_data.name is not None
            else repeatable_task.name
        )

        if not task_name:
            raise HTTPException(status_code=400, detail="Task name is required")

        duplicate = db.query(EmployeeRepeatableTask).filter(
            EmployeeRepeatableTask.id != repeatable_task.id,
            EmployeeRepeatableTask.assigned_to_id == employee.id,
            EmployeeRepeatableTask.is_active == True,
            func.lower(EmployeeRepeatableTask.name) == task_name.lower(),
        ).first()
        if duplicate:
            raise HTTPException(status_code=400, detail="This repeated task already exists for selected employee")

        repeatable_task.name = task_name
        if task_data.description is not None:
            repeatable_task.description = task_data.description.strip() or task_name

        db.commit()
        db.refresh(repeatable_task)

        return {
            "id": repeatable_task.id,
            "name": repeatable_task.name,
            "description": repeatable_task.description,
            "assigned_to_id": repeatable_task.assigned_to_id,
            "employee_name": employee.full_name,
            "is_active": repeatable_task.is_active,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Error updating repeated task: {str(e)}")

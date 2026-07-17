"""
Branch Manager Controlled Access Routes

This module provides APIs for Branch Managers to manage only their own branch data.
- Branch Teams: Create, read, update, delete, activate/deactivate teams in own branch
- Branch Employees: Create, read, update, activate/deactivate employees in own branch

Backend enforces:
- Branch Manager can only manage data where branch_id == current_user.branch_id
- Branch Manager can only create/assign EMPLOYEE role (not ADMIN or BRANCH_MANAGER)
- Cannot move teams or employees to other branches
- Team deletion is a soft-delete so historical task records stay intact
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import and_
from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import date, datetime

from ..database import get_db
from ..models import User, UserRole, UserStatus, Team, Branch, Task, TaskState
from ..security import get_current_user, hash_password
from ..team_utils import is_team_deleted, soft_delete_team, sync_team_name_to_members
from ..authorization import has_admin_access

router = APIRouter(tags=["branch_manager"], prefix="/api/branch-manager")


# ============================================================================
# SCHEMAS
# ============================================================================

class BranchTeamBase(BaseModel):
    name: str
    team_lead_id: Optional[int] = None
    is_active: Optional[bool] = True


class BranchTeamCreate(BaseModel):
    name: str
    team_lead_id: Optional[int] = None
    is_active: Optional[bool] = True


class BranchTeamUpdate(BaseModel):
    name: Optional[str] = None
    team_lead_id: Optional[int] = None
    is_active: Optional[bool] = None


class BranchTeamResponse(BaseModel):
    id: int
    name: str
    branch_id: int
    branch_name: Optional[str] = None
    team_lead_id: Optional[int] = None
    team_lead_name: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class BranchEmployeeCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    team_id: int
    status: Optional[str] = "Active"
    date_of_birth: Optional[date] = None


class BranchEmployeeUpdate(BaseModel):
    full_name: Optional[str] = None
    team_id: Optional[int] = None
    status: Optional[str] = None
    password: Optional[str] = None


class BranchEmployeeResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    status: str
    branch_id: int
    branch_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class TeamLeadListResponse(BaseModel):
    id: int
    full_name: str
    email: str
    status: str
    role_display: Optional[str] = None  # "Employee" or "Team Lead"

    class Config:
        from_attributes = True


class EmployeeStatusUpdate(BaseModel):
    status: str


class BranchResponse(BaseModel):
    branch_id: int
    branch_name: str
    branch_code: Optional[str] = None

    class Config:
        from_attributes = True


class TeamUserResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    role_display: Optional[str] = None
    status: str
    branch_id: int
    team_id: int
    team_name: Optional[str] = None

    class Config:
        from_attributes = True


class TaskDetailsResponse(BaseModel):
    id: int
    task_number: str
    title: Optional[str] = None
    short_description: str
    description: str
    category: str
    subcategory: str
    impact: str
    urgency: str
    priority: str
    state: str
    assignment_group: str
    assigned_to: Optional[str] = None
    assigned_to_id: Optional[int] = None
    assigned_employee_name: Optional[str] = None
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    caller: str
    created_by_id: Optional[int] = None
    created_by_name: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    actual_time_taken_seconds: int = 0
    completion_remark: Optional[str] = None
    resolution_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

def require_branch_manager(current_user: User = Depends(get_current_user)) -> User:
    """Dependency to require Branch Manager role"""
    if current_user.role.value != "Branch Manager":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Branch Manager access required"
        )
    if not current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Branch Manager must have a branch assigned"
        )
    return current_user


def enrich_team_response(team: Team, db: Session) -> dict:
    """Enrich team data with branch name and team lead name"""
    branch_name = None
    team_lead_name = None

    if team.branch_id:
        branch = db.query(Branch).filter(Branch.id == team.branch_id).first()
        if branch:
            branch_name = branch.name

    if team.team_lead_id:
        team_lead = db.query(User).filter(User.id == team.team_lead_id).first()
        if team_lead:
            team_lead_name = team_lead.full_name

    return {
        "id": team.id,
        "name": team.name,
        "branch_id": team.branch_id,
        "branch_name": branch_name,
        "team_lead_id": team.team_lead_id,
        "team_lead_name": team_lead_name,
        "is_active": team.is_active,
        "created_at": team.created_at,
        "updated_at": team.updated_at,
    }


def clear_team_lead_from_other_branch_teams(
    db: Session,
    user_id: int,
    branch_id: int,
    keep_team_id: Optional[int] = None,
):
    """Ensure a branch user leads only the selected team."""
    query = db.query(Team).filter(
        Team.team_lead_id == user_id,
        Team.branch_id == branch_id,
        Team.is_deleted != True,
    )
    if keep_team_id is not None:
        query = query.filter(Team.id != keep_team_id)

    for other_team in query.all():
        other_team.team_lead_id = None


def assign_branch_team_lead(db: Session, team: Team, team_lead: User):
    """Promote and attach a same-branch active user as Team Lead."""
    if team.team_lead_id and team.team_lead_id != team_lead.id:
        old_lead = db.query(User).filter(User.id == team.team_lead_id).first()
        if old_lead and old_lead.role == UserRole.TEAM_LEAD:
            old_lead.role = UserRole.EMPLOYEE

    clear_team_lead_from_other_branch_teams(
        db,
        user_id=team_lead.id,
        branch_id=team.branch_id,
        keep_team_id=team.id,
    )
    team_lead.role = UserRole.TEAM_LEAD
    team_lead.branch_id = team.branch_id
    team_lead.team_id = team.id
    team_lead.team = team.name
    team_lead.email_verified = True
    team.team_lead_id = team_lead.id


def clear_branch_team_lead_assignment(db: Session, user: User):
    """Remove a user from team-lead slots in their branch."""
    if not user.branch_id:
        return

    clear_team_lead_from_other_branch_teams(
        db,
        user_id=user.id,
        branch_id=user.branch_id,
    )


def normalize_user_status(status_value: Optional[str]) -> UserStatus:
    """Accept both enum names (ACTIVE) and display values (Active)."""
    if not status_value:
        return UserStatus.ACTIVE

    cleaned_status = status_value.strip()
    try:
        if cleaned_status in UserStatus.__members__:
            return UserStatus[cleaned_status]
        return UserStatus(cleaned_status)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status: {status_value}"
        )


# ============================================================================
# BRANCH TEAMS ROUTES
# ============================================================================

@router.get("/teams", response_model=List[BranchTeamResponse])
def get_branch_teams(
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
    is_active: Optional[bool] = None,
):
    """
    Get all teams in Branch Manager's own branch.

    Returns only teams where team.branch_id == current_user.branch_id
    """
    query = db.query(Team).filter(
        Team.branch_id == current_user.branch_id,
        Team.is_deleted != True,
    )

    if is_active is not None:
        query = query.filter(Team.is_active == is_active)

    teams = query.order_by(Team.name).all()
    return [enrich_team_response(team, db) for team in teams]


@router.get("/teams/{team_id}", response_model=BranchTeamResponse)
def get_branch_team(
    team_id: int,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Get a specific team in Branch Manager's branch.

    Rules:
    - Team must belong to Branch Manager's branch (team.branch_id == current_user.branch_id)
    - Returns 403 if team belongs to different branch
    """
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team or is_team_deleted(team):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    if team.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage teams in your own branch"
        )

    return enrich_team_response(team, db)


@router.post("/teams", response_model=BranchTeamResponse, status_code=status.HTTP_201_CREATED)
def create_branch_team(
    team_data: BranchTeamCreate,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Create a new team in Branch Manager's own branch.

    Rules:
    - Team is automatically created in current_user.branch_id (backend enforces)
    - Team name must not be empty
    - Team name must be unique within the branch
    - team_lead_id (if provided) must be a TEAM_LEAD in the same branch
    - Cannot create team in another branch (branch_id is ignored from frontend)

    Validation errors:
    - 400: Team name empty, team exists in branch, team lead not found, team lead in different branch
    - 403: Attempted to assign team lead from different branch
    """
    # Validate team name is not empty
    if not team_data.name or not team_data.name.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Team name cannot be empty"
        )

    # Check for duplicate team name within same branch
    existing_team = db.query(Team).filter(
        and_(
            Team.name == team_data.name.strip(),
            Team.branch_id == current_user.branch_id,
            Team.is_deleted != True,
        )
    ).first()
    if existing_team:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Team with name '{team_data.name}' already exists in your branch"
        )

    # Validate team lead if provided
    team_lead_id = None
    if team_data.team_lead_id:
        team_lead = db.query(User).filter(User.id == team_data.team_lead_id).first()
        if not team_lead:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"User with ID {team_data.team_lead_id} not found"
            )

        # Allow both EMPLOYEE and TEAM_LEAD roles
        if team_lead.role.value not in ["Employee", "Team Lead"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"User {team_data.team_lead_id} must be Employee or Team Lead"
            )

        if team_lead.status != UserStatus.ACTIVE or getattr(team_lead, "is_deleted", False):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected user must be active to become Team Lead"
            )

        if team_lead.branch_id not in (None, current_user.branch_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Team Lead must belong to your own branch"
            )

        team_lead_id = team_data.team_lead_id

    # Create team - FORCE branch_id from current user
    new_team = Team(
        name=team_data.name.strip(),
        branch_id=current_user.branch_id,  # Force: cannot be changed
        team_lead_id=team_lead_id,
        is_active=team_data.is_active if team_data.is_active is not None else True
    )

    db.add(new_team)
    db.flush()  # Get the team ID before assigning team_lead
    db.refresh(new_team)

    # If team lead was selected, update their team_id
    if team_lead_id:
        team_lead_user = db.query(User).filter(User.id == team_lead_id).first()
        if team_lead_user:
            assign_branch_team_lead(db, new_team, team_lead_user)

    db.commit()
    db.refresh(new_team)

    return enrich_team_response(new_team, db)


@router.put("/teams/{team_id}", response_model=BranchTeamResponse)
def update_branch_team(
    team_id: int,
    team_data: BranchTeamUpdate,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Update a team in Branch Manager's branch.

    Rules:
    - Team must belong to Branch Manager's branch
    - Can update: name, team_lead_id, is_active
    - Cannot move team to another branch (branch_id changes are ignored)
    - Team name must remain unique within branch
    - Team lead must be from same branch if changed

    Validation errors:
    - 403: Team belongs to different branch
    - 400: Invalid team lead, duplicate name, or invalid data
    """
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team or is_team_deleted(team):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    if team.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage teams in your own branch"
        )

    # Update name if provided
    if team_data.name is not None:
        if not team_data.name or not team_data.name.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team name cannot be empty"
            )

        # Check for duplicate in same branch (exclude current team)
        existing = db.query(Team).filter(
            and_(
                Team.name == team_data.name.strip(),
                Team.branch_id == current_user.branch_id,
                Team.id != team_id,
                Team.is_deleted != True,
            )
        ).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Team with name '{team_data.name}' already exists in your branch"
            )

        team.name = team_data.name.strip()
        sync_team_name_to_members(db, team)

    # Update team lead if provided
    if team_data.team_lead_id is not None:
        if team_data.team_lead_id == 0:
            # Clear the team lead and demote old team lead
            if team.team_lead_id:
                old_lead = db.query(User).filter(User.id == team.team_lead_id).first()
                if old_lead and old_lead.role.value == "Team Lead":
                    old_lead.role = UserRole.EMPLOYEE
            team.team_lead_id = None
        else:
            team_lead = db.query(User).filter(User.id == team_data.team_lead_id).first()
            if not team_lead:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"User with ID {team_data.team_lead_id} not found"
                )

            # Allow both EMPLOYEE and TEAM_LEAD roles
            if team_lead.role.value not in ["Employee", "Team Lead"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"User {team_data.team_lead_id} must be Employee or Team Lead"
                )

            if team_lead.status != UserStatus.ACTIVE or getattr(team_lead, "is_deleted", False):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected user must be active to become Team Lead"
                )

            if team_lead.branch_id not in (None, current_user.branch_id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Team Lead must belong to your own branch"
                )

            assign_branch_team_lead(db, team, team_lead)

    # Update status if provided
    if team_data.is_active is not None:
        team.is_active = team_data.is_active

    db.commit()
    db.refresh(team)

    return enrich_team_response(team, db)


@router.patch("/teams/{team_id}/status", response_model=BranchTeamResponse)
def update_branch_team_status(
    team_id: int,
    status_data: dict,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Activate or deactivate a team in Branch Manager's branch.

    Rules:
    - Team must belong to Branch Manager's branch
    - Can only activate/deactivate (no permanent deletion)
    - No branch_id change allowed

    Validation errors:
    - 403: Team belongs to different branch
    - 404: Team not found
    """
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team or is_team_deleted(team):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    if team.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage teams in your own branch"
        )

    if "is_active" in status_data:
        team.is_active = status_data["is_active"]

    db.commit()
    db.refresh(team)

    return enrich_team_response(team, db)


@router.delete("/teams/{team_id}", status_code=status.HTTP_200_OK)
def delete_branch_team(
    team_id: int,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Delete a team in Branch Manager's branch.

    The team is soft-deleted, hidden from all active dropdowns/lists, and users
    assigned to it are detached. Historical tasks keep their old team_id.
    """
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team or is_team_deleted(team):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    if team.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete teams in your own branch"
        )

    team_name = team.name
    soft_delete_team(db, team, deleted_by_id=current_user.id)
    db.commit()

    return {
        "success": True,
        "message": f"Team '{team_name}' has been deleted",
    }


# ============================================================================
# BRANCH EMPLOYEES ROUTES
# ============================================================================

@router.get("/employees", response_model=List[BranchEmployeeResponse])
def get_branch_employees(
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
    status: Optional[str] = None,
    team_id: Optional[int] = None,
):
    """
    Get all EMPLOYEE and TEAM_LEAD users in Branch Manager's own branch.

    Team Lead is also an employee/member, so both roles are included.

    Returns only users where:
    - user.branch_id == current_user.branch_id
    - user.role IN (EMPLOYEE, TEAM_LEAD)
    """
    query = db.query(User).filter(
        and_(
            User.branch_id == current_user.branch_id,
            User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
            User.is_deleted != True
        )
    )

    if status is not None:
        query = query.filter(User.status == normalize_user_status(status))

    if team_id is not None:
        query = query.filter(User.team_id == team_id)

    employees = query.order_by(User.full_name).all()

    result = []
    for emp in employees:
        branch_name = None
        team_name = None

        if emp.branch_id:
            branch = db.query(Branch).filter(Branch.id == emp.branch_id).first()
            if branch:
                branch_name = branch.name

        if emp.team_id:
            team = db.query(Team).filter(
                Team.id == emp.team_id,
                Team.is_deleted != True,
            ).first()
            if team:
                team_name = team.name

        result.append({
            "id": emp.id,
            "full_name": emp.full_name,
            "email": emp.email,
            "role": emp.role.value,
            "status": emp.status.value,
            "branch_id": emp.branch_id,
            "branch_name": branch_name,
            "team_id": emp.team_id,
            "team_name": team_name,
            "created_at": emp.created_at,
        })

    return result


@router.get("/employees/{employee_id}", response_model=BranchEmployeeResponse)
def get_branch_employee(
    employee_id: int,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Get a specific EMPLOYEE or TEAM_LEAD in Branch Manager's branch.

    Team Lead is also an employee/member, so both roles can be retrieved.

    Rules:
    - User must belong to Branch Manager's branch
    - User role must be EMPLOYEE or TEAM_LEAD
    - Returns 403 if user belongs to different branch or is not EMPLOYEE/TEAM_LEAD role
    """
    employee = db.query(User).filter(User.id == employee_id).first()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Employee with ID {employee_id} not found"
        )

    if employee.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage employees in your own branch"
        )

    if employee.role.value not in ["Employee", "Team Lead"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage Employee and Team Lead role users"
        )

    branch_name = None
    team_name = None

    if employee.branch_id:
        branch = db.query(Branch).filter(Branch.id == employee.branch_id).first()
        if branch:
            branch_name = branch.name

    if employee.team_id:
        team = db.query(Team).filter(
            Team.id == employee.team_id,
            Team.is_deleted != True,
        ).first()
        if team:
            team_name = team.name

    return {
        "id": employee.id,
        "full_name": employee.full_name,
        "email": employee.email,
        "role": employee.role.value,
        "status": employee.status.value,
        "branch_id": employee.branch_id,
        "branch_name": branch_name,
        "team_id": employee.team_id,
        "team_name": team_name,
        "created_at": employee.created_at,
    }


@router.post("/employees", response_model=BranchEmployeeResponse, status_code=status.HTTP_201_CREATED)
def create_branch_employee(
    emp_data: BranchEmployeeCreate,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Create a new EMPLOYEE in Branch Manager's own branch.

    Rules:
    - Role is AUTOMATICALLY set to EMPLOYEE (cannot be changed)
    - Branch is AUTOMATICALLY set to current_user.branch_id (cannot be changed)
    - Email must be unique globally
    - Team must belong to Branch Manager's branch
    - Password must be provided and will be hashed
    - Cannot create ADMIN or BRANCH_MANAGER role

    Validation errors:
    - 400: Missing required fields, invalid email, team not in branch, duplicate email
    - 403: Team belongs to different branch
    """
    # Validate required fields
    if not emp_data.full_name or not emp_data.full_name.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Full name is required"
        )

    if not emp_data.email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email is required"
        )

    if not emp_data.password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password is required"
        )

    # Check for duplicate email
    existing_user = db.query(User).filter(User.email == emp_data.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Email '{emp_data.email}' is already in use"
        )

    # Validate team
    if not emp_data.team_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Team ID is required"
        )

    team = db.query(Team).filter(Team.id == emp_data.team_id).first()
    if not team or is_team_deleted(team):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Team with ID {emp_data.team_id} not found"
        )

    if not team.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected team is inactive"
        )

    if team.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Team must belong to your own branch"
        )

    # Create employee - FORCE role and branch_id
    hashed_password = hash_password(emp_data.password)
    new_employee = User(
        full_name=emp_data.full_name.strip(),
        email=emp_data.email.strip().lower(),
        hashed_password=hashed_password,
        role=UserRole.EMPLOYEE,  # Force: cannot be changed
        branch_id=current_user.branch_id,  # Force: cannot be changed
        team_id=emp_data.team_id,
        team=team.name,
        status=normalize_user_status(emp_data.status),
        date_of_birth=emp_data.date_of_birth,
        email_verified=True  # Branch Manager creates verified employees
    )

    db.add(new_employee)
    db.commit()
    db.refresh(new_employee)

    branch_name = db.query(Branch).filter(Branch.id == new_employee.branch_id).first()
    branch_name = branch_name.name if branch_name else None

    team_name = team.name

    return {
        "id": new_employee.id,
        "full_name": new_employee.full_name,
        "email": new_employee.email,
        "role": new_employee.role.value,
        "status": new_employee.status.value,
        "branch_id": new_employee.branch_id,
        "branch_name": branch_name,
        "team_id": new_employee.team_id,
        "team_name": team_name,
        "created_at": new_employee.created_at,
    }


@router.put("/employees/{employee_id}", response_model=BranchEmployeeResponse)
def update_branch_employee(
    employee_id: int,
    emp_data: BranchEmployeeUpdate,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Update an EMPLOYEE or TEAM_LEAD in Branch Manager's branch.

    Team Lead is also an employee/member, so both roles can be updated.

    Rules:
    - User must belong to Branch Manager's branch
    - Can update: full_name, team_id, status, password (optional)
    - Cannot change role (locked to current role)
    - Cannot move user to another branch
    - If new team_id provided, team must be in same branch
    - If password provided, it will be hashed; if empty/not provided, old password kept

    Validation errors:
    - 403: User belongs to different branch or not EMPLOYEE/TEAM_LEAD role
    - 400: Invalid team
    - 404: User not found
    """
    employee = db.query(User).filter(User.id == employee_id).first()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Employee with ID {employee_id} not found"
        )

    if employee.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage employees in your own branch"
        )

    if employee.role.value not in ["Employee", "Team Lead"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage Employee and Team Lead role users"
        )

    # Update full name if provided
    if emp_data.full_name is not None:
        if not emp_data.full_name or not emp_data.full_name.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Full name cannot be empty"
            )
        employee.full_name = emp_data.full_name.strip()

    # Update team if provided
    if emp_data.team_id is not None:
        team = db.query(Team).filter(Team.id == emp_data.team_id).first()
        if not team or is_team_deleted(team):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Team with ID {emp_data.team_id} not found"
            )

        if not team.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected team is inactive"
            )

        if team.branch_id != current_user.branch_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Team must belong to your own branch"
            )

        employee.team_id = emp_data.team_id
        employee.team = team.name
        if employee.role == UserRole.TEAM_LEAD:
            assign_branch_team_lead(db, team, employee)

    # Update status if provided
    if emp_data.status is not None:
        employee.status = normalize_user_status(emp_data.status)

    # Update password if provided
    if emp_data.password is not None and emp_data.password.strip():
        employee.hashed_password = hash_password(emp_data.password)

    db.commit()
    db.refresh(employee)

    branch_name = None
    team_name = None

    if employee.branch_id:
        branch = db.query(Branch).filter(Branch.id == employee.branch_id).first()
        if branch:
            branch_name = branch.name

    if employee.team_id:
        team = db.query(Team).filter(
            Team.id == employee.team_id,
            Team.is_deleted != True,
        ).first()
        if team:
            team_name = team.name

    return {
        "id": employee.id,
        "full_name": employee.full_name,
        "email": employee.email,
        "role": employee.role.value,
        "status": employee.status.value,
        "branch_id": employee.branch_id,
        "branch_name": branch_name,
        "team_id": employee.team_id,
        "team_name": team_name,
        "created_at": employee.created_at,
    }


@router.patch("/employees/{employee_id}/status", response_model=BranchEmployeeResponse)
def update_branch_employee_status(
    employee_id: int,
    status_data: EmployeeStatusUpdate,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Activate or deactivate an EMPLOYEE or TEAM_LEAD in Branch Manager's branch.

    Team Lead is also an employee/member, so both roles can be status-updated.

    Rules:
    - User must belong to Branch Manager's branch
    - Can only activate/deactivate (no permanent deletion)
    - User role must be EMPLOYEE or TEAM_LEAD

    Validation errors:
    - 403: User belongs to different branch or not EMPLOYEE/TEAM_LEAD role
    - 404: User not found
    - 400: Invalid status
    """
    employee = db.query(User).filter(User.id == employee_id).first()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Employee with ID {employee_id} not found"
        )

    if employee.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage employees in your own branch"
        )

    if employee.role.value not in ["Employee", "Team Lead"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage Employee and Team Lead role users"
        )

    employee.status = normalize_user_status(status_data.status)
    if employee.role == UserRole.TEAM_LEAD:
        if employee.status == UserStatus.ACTIVE and employee.team_id:
            team = db.query(Team).filter(
                Team.id == employee.team_id,
                Team.branch_id == current_user.branch_id,
                Team.is_deleted != True,
            ).first()
            if team:
                assign_branch_team_lead(db, team, employee)
        else:
            clear_branch_team_lead_assignment(db, employee)

    db.commit()
    db.refresh(employee)

    branch_name = None
    team_name = None

    if employee.branch_id:
        branch = db.query(Branch).filter(Branch.id == employee.branch_id).first()
        if branch:
            branch_name = branch.name

    if employee.team_id:
        team = db.query(Team).filter(
            Team.id == employee.team_id,
            Team.is_deleted != True,
        ).first()
        if team:
            team_name = team.name

    return {
        "id": employee.id,
        "full_name": employee.full_name,
        "email": employee.email,
        "role": employee.role.value,
        "status": employee.status.value,
        "branch_id": employee.branch_id,
        "branch_name": branch_name,
        "team_id": employee.team_id,
        "team_name": team_name,
        "created_at": employee.created_at,
    }


@router.delete("/employees/{employee_id}", status_code=status.HTTP_200_OK)
def delete_branch_employee(
    employee_id: int,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Permanently delete an EMPLOYEE or TEAM_LEAD in Branch Manager's branch.

    Rules:
    - User must belong to Branch Manager's branch
    - User role must be EMPLOYEE or TEAM_LEAD
    - Cannot delete self
    - Cannot delete Admin or HR Admin users
    - Related user data is cleaned up so the email can be reused

    Returns success message after complete deletion.

    Validation errors:
    - 403: Cannot manage this user
    - 404: User not found
    """
    target_user = db.query(User).filter(User.id == employee_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Employee with ID {employee_id} not found"
        )

    # Check: User must be in same branch
    if target_user.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete employees in your own branch"
        )

    # Check: User must be EMPLOYEE or TEAM_LEAD role
    if target_user.role.value not in ["Employee", "Team Lead"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete Employee and Team Lead role users"
        )

    # Check: Cannot delete self
    if target_user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot delete your own account"
        )

    # Check: Cannot delete Admin or HR users
    if has_admin_access(target_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot delete Admin or HR users"
        )

    target_name = target_user.full_name

    try:
        from ..user_deletion import delete_user_by_id
        summary = delete_user_by_id(employee_id, db, current_user)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        )

    return {
        "message": f"Employee '{target_name}' and related data have been successfully deleted",
        "deleted_records": summary.get("records_deleted", {}),
    }


# ============================================================================
# MY BRANCH ENDPOINT (Global Branch Auto-Fill)
# ============================================================================

@router.get("/my-branch", response_model=BranchResponse)
def get_my_branch(
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Get the logged-in Branch Manager's assigned branch.

    Used by frontend to auto-fill branch field on all pages.

    Rules:
    - Returns current_user.branch_id (never changes)
    - 400 if Branch Manager has no branch assigned
    """
    if not current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Branch Manager is not assigned to any branch"
        )

    branch = db.query(Branch).filter(Branch.id == current_user.branch_id).first()
    if not branch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Branch not found"
        )

    return {
        "branch_id": branch.id,
        "branch_name": branch.name,
        "branch_code": branch.code if hasattr(branch, 'code') else None,
    }


# ============================================================================
# TEAM USERS ENDPOINT (Cascading Dropdown - After Team Selected)
# ============================================================================

@router.get("/team-users", response_model=List[TeamUserResponse])
def get_team_users(
    team_id: int,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Get all users from a selected team (EMPLOYEE + TEAM_LEAD roles).

    Used for employee/user dropdowns after team selection in forms.

    Parameters:
    - team_id (required): ID of the team to get users from

    Returns users where:
    - user.branch_id == current_user.branch_id
    - user.team_id == team_id
    - user.role IN (EMPLOYEE, TEAM_LEAD)
    - user.status == ACTIVE

    Do NOT return:
    - ADMIN
    - BRANCH_MANAGER
    - users from other branches
    - users from other teams

    If no users found: returns [] with 200 (not an error)
    """
    # Validate team_id is provided
    if not team_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="team_id parameter is required"
        )

    # Validate team exists and belongs to current user's branch
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team or is_team_deleted(team):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    if team.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Team does not belong to your branch"
        )

    # Get users from this specific team (EMPLOYEE and TEAM_LEAD)
    users = db.query(User).filter(
        and_(
            User.branch_id == current_user.branch_id,
            User.team_id == team_id,
            User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
            User.status == UserStatus.ACTIVE,
            User.is_deleted != True,
        )
    ).order_by(User.full_name).all()

    result = []
    for user in users:
        # Get team name
        team_name = None
        if user.team_id:
            team_obj = db.query(Team).filter(
                Team.id == user.team_id,
                Team.is_deleted != True,
            ).first()
            if team_obj:
                team_name = team_obj.name

        result.append({
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role.value,
            "role_display": user.role.value,  # "Employee" or "Team Lead"
            "status": user.status.value,
            "branch_id": user.branch_id,
            "team_id": user.team_id,
            "team_name": team_name,
        })

    return result


# ============================================================================
# HELPER ENDPOINTS
# ============================================================================

@router.get("/team-leads", response_model=List[TeamLeadListResponse])
def get_branch_team_leads(
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Get all Team Leads in Branch Manager's own branch.

    Used for dropdown/selection when assigning team leads to teams.
    Returns only active Team Leads in the same branch.
    """
    team_leads = db.query(User).filter(
        and_(
            User.branch_id == current_user.branch_id,
            User.role == UserRole.TEAM_LEAD,
            User.status == UserStatus.ACTIVE
        )
    ).order_by(User.full_name).all()

    return [
        {
            "id": tl.id,
            "full_name": tl.full_name,
            "email": tl.email,
            "status": tl.status.value,
        }
        for tl in team_leads
    ]


@router.get("/team-lead-options", response_model=List[TeamLeadListResponse])
def get_branch_team_lead_options(
    team_id: Optional[int] = None,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Get eligible users for Team Lead assignment in Branch Manager's own branch.

    If team_id is provided, users from that team are ordered first, but all
    active Employee/Team Lead users from the branch are returned so the manager
    can change a lead even when the selected employee currently sits in another
    team.

    Parameters:
    - team_id (required): ID of the team to get eligible leads for

    Rules:
    - Only active users from own branch
    - Include both EMPLOYEE and TEAM_LEAD roles
    - Do not include ADMIN or BRANCH_MANAGER
    - Employees can be promoted to Team Lead when selected
    """
    # Validate team_id is provided
    if team_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="team_id parameter is required"
        )

    # Validate team exists and belongs to current user's branch
    team = db.query(Team).filter(Team.id == team_id).first()
    if not team or is_team_deleted(team):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    if team.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Team does not belong to your branch"
        )

    # Get eligible users from the whole branch. This lets managers move a lead
    # between teams in one save, while still staying inside their own branch.
    eligible_users = db.query(User).filter(
        and_(
            User.branch_id == current_user.branch_id,
            User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
            User.status == UserStatus.ACTIVE,
            User.is_deleted != True,
        )
    ).order_by(User.full_name).all()

    eligible_users = sorted(
        eligible_users,
        key=lambda u: (0 if u.team_id == team_id else 1, (u.full_name or "").lower()),
    )

    result = []
    for user in eligible_users:
        user_team = db.query(Team).filter(
            Team.id == user.team_id,
            Team.is_deleted != True,
        ).first() if user.team_id else None
        result.append({
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "status": user.status.value,
            "role_display": (
                f"{user.role.value} - {user_team.name}"
                if user_team and user.team_id != team_id
                else user.role.value
            ),
        })

    return result


# ============================================================================
# TASK DETAILS ENDPOINT (Read-Only View)
# ============================================================================

def enrich_task_details(task: Task, db: Session) -> dict:
    """Enrich task data with resolved names for IDs"""
    branch_name = "Deleted Branch"
    team_name = None
    assigned_employee_name = None
    created_by_name = None

    if task.branch_id:
        branch = db.query(Branch).filter(Branch.id == task.branch_id).first()
        if branch:
            branch_name = branch.name

    if task.team_id:
        team = db.query(Team).filter(Team.id == task.team_id).first()
        if team:
            team_name = team.name

    if task.assigned_to_id:
        assigned_user = db.query(User).filter(User.id == task.assigned_to_id).first()
        if assigned_user:
            assigned_employee_name = assigned_user.full_name
        else:
            assigned_employee_name = "Deleted User"

    if task.created_by_id:
        creator = db.query(User).filter(User.id == task.created_by_id).first()
        if creator:
            created_by_name = creator.full_name
        else:
            created_by_name = "Deleted User"

    return {
        "id": task.id,
        "task_number": task.task_number,
        "title": task.title,
        "short_description": task.short_description,
        "description": task.description,
        "category": task.category,
        "subcategory": task.subcategory,
        "impact": task.impact.value if task.impact else "N/A",
        "urgency": task.urgency.value if task.urgency else "N/A",
        "priority": task.priority.value if task.priority else "N/A",
        "state": task.state.value if task.state else "N/A",
        "assignment_group": task.assignment_group,
        "assigned_to": task.assigned_to,
        "assigned_to_id": task.assigned_to_id,
        "assigned_employee_name": assigned_employee_name,
        "branch_id": task.branch_id,
        "branch_name": branch_name,
        "team_id": task.team_id,
        "team_name": team_name,
        "caller": task.caller,
        "created_by_id": task.created_by_id,
        "created_by_name": created_by_name,
        "start_time": task.start_time,
        "end_time": task.end_time,
        "actual_time_taken_seconds": task.actual_time_taken_seconds or 0,
        "completion_remark": task.completion_remark,
        "resolution_notes": task.resolution_notes,
        "created_at": task.created_at,
        "updated_at": task.updated_at,
    }


@router.get("/tasks/{task_id}", response_model=TaskDetailsResponse)
def get_task_details(
    task_id: int,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """
    Get detailed view of a single task for Branch Manager.

    Authorization Rules:
    - Task must belong to Branch Manager's branch (task.branch_id == current_user.branch_id)
    - Returns 403 if task belongs to different branch
    - Returns 404 if task not found

    Returns read-only task details with all enriched data:
    - Branch name, Team name, Assigned employee name, Creator name
    - Handles deleted relations gracefully
    - No edit/delete/reassign buttons allowed (enforced on frontend)
    """
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Task with ID {task_id} not found"
        )

    # CRITICAL: Branch Manager can only view tasks from their own branch
    if task.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view tasks from your own branch"
        )

    return enrich_task_details(task, db)

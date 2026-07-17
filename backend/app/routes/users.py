"""
User Management API Routes

This module provides REST APIs for managing users with role-based branch/team assignment.
Only Admin users can create, update, and manage users.
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, UserRole, UserStatus, Branch, Team
from ..schemas import UserResponse
from ..security import require_admin, get_current_user, hash_password
from ..authorization import has_admin_access
from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import date, datetime

router = APIRouter(tags=["users"])


# ============================================================================
# SCHEMAS
# ============================================================================

class UserCreate(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: str  # Accept as string and normalize: "Admin", "Branch Manager", "Team Lead", "Employee"
    branch_id: Optional[int] = None
    team_id: Optional[int] = None
    status: Optional[str] = "Active"
    date_of_birth: Optional[date] = None
    is_hr: bool = False
    is_hr_admin: bool = False


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    role: Optional[str] = None
    branch_id: Optional[int] = None
    team_id: Optional[int] = None
    status: Optional[str] = None
    password: Optional[str] = None
    date_of_birth: Optional[date] = None
    is_hr: Optional[bool] = None
    is_hr_admin: Optional[bool] = None


class UserStatusUpdate(BaseModel):
    status: str


class UserListResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    status: str
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    is_hr: bool = False
    is_hr_admin: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


class UserDetailResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    status: str
    branch_id: Optional[int] = None
    team_id: Optional[int] = None
    is_hr: bool = False
    is_hr_admin: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


class TeamLeadResponse(BaseModel):
    id: int
    full_name: str
    email: str

    class Config:
        from_attributes = True


class EmployeeResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    branch_id: Optional[int] = None
    team_id: Optional[int] = None

    class Config:
        from_attributes = True


# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

def normalize_role(role_str: str) -> str:
    """Normalize role string to enum value"""
    if not role_str:
        raise ValueError("Role cannot be empty")

    role_map = {
        "admin": "ADMIN",
        "Admin": "ADMIN",
        "ADMIN": "ADMIN",
        "branch manager": "BRANCH_MANAGER",
        "Branch Manager": "BRANCH_MANAGER",
        "BRANCH_MANAGER": "BRANCH_MANAGER",
        "team lead": "TEAM_LEAD",
        "Team Lead": "TEAM_LEAD",
        "TEAM_LEAD": "TEAM_LEAD",
        "employee": "EMPLOYEE",
        "Employee": "EMPLOYEE",
        "EMPLOYEE": "EMPLOYEE",
    }

    normalized = role_map.get(role_str)
    if not normalized:
        raise ValueError(f"Invalid role '{role_str}'. Must be Admin, Branch Manager, Team Lead, or Employee")

    return normalized


def normalize_status(status_str: Optional[str]) -> UserStatus:
    """Normalize status input to the SQLAlchemy enum."""
    if not status_str:
        return UserStatus.ACTIVE

    status_key = status_str.strip()
    status_map = {
        "active": UserStatus.ACTIVE,
        "ACTIVE": UserStatus.ACTIVE,
        "Active": UserStatus.ACTIVE,
        "inactive": UserStatus.INACTIVE,
        "INACTIVE": UserStatus.INACTIVE,
        "Inactive": UserStatus.INACTIVE,
        "suspended": UserStatus.SUSPENDED,
        "SUSPENDED": UserStatus.SUSPENDED,
        "Suspended": UserStatus.SUSPENDED,
        "pending verification": UserStatus.PENDING_VERIFICATION,
        "PENDING_VERIFICATION": UserStatus.PENDING_VERIFICATION,
        "Pending Verification": UserStatus.PENDING_VERIFICATION,
    }

    normalized = status_map.get(status_key) or status_map.get(status_key.lower())
    if not normalized:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status '{status_str}'"
        )
    return normalized


def clear_user_team_lead_links(db: Session, user: User):
    """Remove a user from any team-lead slot."""
    teams = db.query(Team).filter(
        Team.team_lead_id == user.id,
        Team.is_deleted != True,
    ).all()
    for team in teams:
        team.team_lead_id = None


def sync_user_team_name(db: Session, user: User) -> Optional[Team]:
    """Keep the legacy User.team string aligned with team_id."""
    if not user.team_id:
        user.team = None
        return None

    team = db.query(Team).filter(
        Team.id == user.team_id,
        Team.is_deleted != True,
    ).first()
    user.team = team.name if team else None
    return team


def sync_user_role_links(db: Session, user: User):
    """
    Keep User.role/team_id and Team.team_lead_id in sync.

    Admin user management is the source for role changes, so when a user becomes
    Team Lead we also assign them as the lead for that team.
    """
    team = sync_user_team_name(db, user)

    if getattr(user, "is_deleted", False) or user.status != UserStatus.ACTIVE:
        clear_user_team_lead_links(db, user)
        return

    if user.role != UserRole.TEAM_LEAD:
        clear_user_team_lead_links(db, user)
        return

    if not user.team_id:
        return

    if not team:
        return

    if user.branch_id != team.branch_id:
        user.branch_id = team.branch_id

    if team.team_lead_id and team.team_lead_id != user.id:
        old_lead = db.query(User).filter(User.id == team.team_lead_id).first()
        if old_lead and old_lead.role == UserRole.TEAM_LEAD:
            old_lead.role = UserRole.EMPLOYEE

    clear_user_team_lead_links(db, user)
    team.team_lead_id = user.id
    user.email_verified = True


def purge_deleted_email_owner(db: Session, email: str, admin_user: Optional[User] = None) -> Optional[User]:
    """Remove an old soft-deleted account so its email can be reused."""
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user and getattr(existing_user, "is_deleted", False):
        from ..user_deletion import delete_user_by_id
        delete_user_by_id(existing_user.id, db, admin_user)
        return None
    return existing_user


def validate_branch_and_team(db: Session, role: str, branch_id: Optional[int], team_id: Optional[int]):
    """Validate branch and team based on role requirements"""
    if role == "ADMIN":
        # Admin: branch and team optional
        if branch_id:
            branch = db.query(Branch).filter(Branch.id == branch_id).first()
            if not branch:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Branch with ID {branch_id} not found"
                )
        if team_id:
            team = db.query(Team).filter(
                Team.id == team_id,
                Team.is_deleted != True,
            ).first()
            if not team:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Team with ID {team_id} not found"
                )
        return

    if role == "BRANCH_MANAGER":
        # Branch Manager: branch required, team optional
        if not branch_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Branch is required for Branch Manager"
            )
        branch = db.query(Branch).filter(Branch.id == branch_id).first()
        if not branch:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Branch with ID {branch_id} not found"
            )
        # If team provided, validate it belongs to branch
        if team_id:
            team = db.query(Team).filter(
                Team.id == team_id,
                Team.is_deleted != True,
            ).first()
            if not team:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Team with ID {team_id} not found"
                )
            if team.branch_id != branch_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected team does not belong to selected branch"
                )
        return

    if role in ["TEAM_LEAD", "EMPLOYEE"]:
        # Team Lead and Employee: both branch and team required
        if not branch_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Branch is required for {role.replace('_', ' ')}"
            )
        if not team_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Team is required for {role.replace('_', ' ')}"
            )

        branch = db.query(Branch).filter(Branch.id == branch_id).first()
        if not branch:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Branch with ID {branch_id} not found"
            )

        team = db.query(Team).filter(
            Team.id == team_id,
            Team.is_deleted != True,
        ).first()
        if not team:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Team with ID {team_id} not found"
            )

        if team.branch_id != branch_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected team does not belong to selected branch"
            )
        return


def enrich_user_response(user: User, db: Session) -> dict:
    """Enrich user data with branch and team names"""
    branch_name = None
    team_name = None

    if user.branch_id:
        branch = db.query(Branch).filter(Branch.id == user.branch_id).first()
        if branch:
            branch_name = branch.name

    if user.team_id:
        team = db.query(Team).filter(
            Team.id == user.team_id,
            Team.is_deleted != True,
        ).first()
        if team:
            team_name = team.name

    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "status": user.status,
        "branch_id": user.branch_id,
        "branch_name": branch_name,
        "team_id": user.team_id,
        "team_name": team_name,
        "is_hr": bool(getattr(user, "is_hr", False)),
        "is_hr_admin": bool(getattr(user, "is_hr_admin", False)),
        "created_at": user.created_at,
    }


# ============================================================================
# ROUTES
# ============================================================================

@router.get("/me")
def get_current_user_info(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get current authenticated user info with branch and team names"""
    # Get branch name if exists
    branch_name = "N/A"
    if current_user.branch_id:
        branch = db.query(Branch).filter(Branch.id == current_user.branch_id).first()
        if branch:
            branch_name = branch.name

    # Get team name if exists
    team_name = "N/A"
    if current_user.team_id:
        team = db.query(Team).filter(
            Team.id == current_user.team_id,
            Team.is_deleted != True,
        ).first()
        if team:
            team_name = team.name

    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "role": current_user.role.value if current_user.role else None,
        "status": current_user.status.value if current_user.status else None,
        "branch_id": current_user.branch_id,
        "branch_name": branch_name,
        "team_id": current_user.team_id,
        "team_name": team_name,
        "is_hr": bool(getattr(current_user, "is_hr", False)),
        "is_hr_admin": bool(getattr(current_user, "is_hr_admin", False)),
        "created_at": current_user.created_at,
    }


@router.get("/", response_model=List[UserListResponse])
def list_users(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    branch_id: Optional[int] = Query(None),
    team_id: Optional[int] = Query(None),
):
    """
    Get all users (Admin only).

    Optional filters:
    - branch_id: Filter by branch
    - team_id: Filter by team

    Excludes soft-deleted users (is_deleted=true).
    """
    query = db.query(User).filter(User.is_deleted != True)

    if branch_id is not None:
        query = query.filter(User.branch_id == branch_id)

    if team_id is not None:
        query = query.filter(User.team_id == team_id)

    users = query.order_by(User.full_name).all()

    # Enrich each user with branch and team names
    return [enrich_user_response(user, db) for user in users]


@router.post("/", response_model=UserListResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    user_data: UserCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Create a new user (Admin only).

    Fields:
    - full_name (required): User full name
    - email (required): User email, must be unique
    - password (required): User password
    - role (required): Admin, Branch Manager, Team Lead, or Employee
    - branch_id (required for BRANCH_MANAGER, TEAM_LEAD, EMPLOYEE; optional for ADMIN)
    - team_id (required for TEAM_LEAD, EMPLOYEE; optional for ADMIN, BRANCH_MANAGER)
    - status (optional): Active or Inactive (default Active)
    - date_of_birth (optional): User date of birth

    Validation:
    - Email must be unique
    - Role must be valid
    - Branch must exist if provided
    - Team must exist and belong to selected branch if provided
    - Role-specific field requirements enforced
    """
    # Normalize and validate role
    try:
        normalized_role = normalize_role(user_data.role)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    # Check if email already exists. Old soft-deleted rows are purged so the
    # address can be registered/created again.
    existing_user = purge_deleted_email_owner(db, user_data.email, admin)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # Validate branch and team based on role
    validate_branch_and_team(db, normalized_role, user_data.branch_id, user_data.team_id)

    status_value = normalize_status(user_data.status)

    # Create new user
    new_user = User(
        full_name=user_data.full_name,
        email=user_data.email,
        hashed_password=hash_password(user_data.password),
        role=UserRole[normalized_role],
        branch_id=user_data.branch_id,
        team_id=user_data.team_id,
        status=status_value,
        email_verified=True,
        date_of_birth=user_data.date_of_birth,
        is_hr=user_data.is_hr,
        is_hr_admin=user_data.is_hr_admin,
    )

    db.add(new_user)
    db.flush()
    sync_user_role_links(db, new_user)
    db.commit()
    db.refresh(new_user)

    return enrich_user_response(new_user, db)


class BirthdayResponse(BaseModel):
    id: int
    full_name: str
    email: str
    date_of_birth: Optional[date] = None
    is_today: bool = False

    class Config:
        from_attributes = True


@router.get("/birthdays", response_model=List[BirthdayResponse])
def get_birthdays(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    month: int = Query(None, ge=1, le=12)
):
    """
    Get birthdays for the specified month.

    Accessible to all authenticated users.
    Returns team members' birthdays based on user role:
    - Admin: all employees in all branches
    - Branch Manager: employees in own branch
    - Team Lead: employees in own team
    - Employee: employees in own team
    """
    today = date.today()
    current_month = today.month

    # Use provided month or default to current month
    filter_month = month if month else current_month

    # Base query - get all users with date_of_birth set
    query = db.query(User).filter(User.date_of_birth.isnot(None))

    # Role-based filtering
    if has_admin_access(current_user):
        # Admin sees all employees
        query = query.filter(User.role == UserRole.EMPLOYEE)

    elif current_user.role == UserRole.BRANCH_MANAGER:
        # Branch Manager sees employees in their branch
        if not current_user.branch_id:
            return []
        query = query.filter(
            User.branch_id == current_user.branch_id,
            User.role == UserRole.EMPLOYEE
        )

    elif current_user.role == UserRole.TEAM_LEAD:
        # Team Lead sees employees in their team
        if not current_user.team_id:
            return []
        query = query.filter(
            User.team_id == current_user.team_id,
            User.role == UserRole.EMPLOYEE
        )

    else:  # EMPLOYEE
        # Employees see their team members
        if not current_user.team_id:
            return []
        query = query.filter(
            User.team_id == current_user.team_id,
            User.role == UserRole.EMPLOYEE
        )

    users = query.order_by(User.full_name).all()

    # Filter by month and mark today's birthdays
    results = []
    for user in users:
        if user.date_of_birth:
            user_month = user.date_of_birth.month
            if user_month == filter_month:
                # Check if birthday is today
                is_today = (
                    user.date_of_birth.month == today.month and
                    user.date_of_birth.day == today.day
                )
                results.append(BirthdayResponse(
                    id=user.id,
                    full_name=user.full_name,
                    email=user.email,
                    date_of_birth=user.date_of_birth,
                    is_today=is_today
                ))

    return results


@router.get("/{user_id}", response_model=UserListResponse)
def get_user(
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Get user by ID (Admin only)"""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    return enrich_user_response(user, db)


@router.put("/{user_id}", response_model=UserListResponse)
def update_user(
    user_id: int,
    user_update: UserUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Update user (Admin only).

    Can update:
    - full_name
    - role
    - branch_id
    - team_id
    - status
    - password (optional, if not provided or empty, keeps existing password)
    - date_of_birth

    Rules:
    - Cannot deactivate the only active Admin
    - Cannot change own role if only Admin
    - Role changes trigger branch/team validation
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Prevent self-role change for only active admin
    if user.id == admin.id and user_update.role:
        try:
            normalized_new_role = normalize_role(user_update.role)
            if UserRole[normalized_new_role] != user.role:
                active_admins = db.query(User).filter(
                    User.role == UserRole.ADMIN,
                    User.status == UserStatus.ACTIVE
                ).count()
                if active_admins == 1:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Cannot change role of the only active Admin"
                    )
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(e)
            )

    # Update role if provided
    if user_update.role:
        try:
            normalized_role = normalize_role(user_update.role)
            user.role = UserRole[normalized_role]
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(e)
            )

    # Update branch and team if provided (with validation)
    if user_update.branch_id is not None or user_update.team_id is not None:
        branch_id = user_update.branch_id if user_update.branch_id is not None else user.branch_id
        team_id = user_update.team_id if user_update.team_id is not None else user.team_id
        current_role = (
            user.role.name
            if user_update.role is None and hasattr(user.role, "name")
            else normalize_role(str(user.role))
            if user_update.role is None
            else normalize_role(user_update.role)
        )

        validate_branch_and_team(db, current_role, branch_id, team_id)

        if user_update.branch_id is not None:
            user.branch_id = user_update.branch_id
        if user_update.team_id is not None:
            user.team_id = user_update.team_id

    # Update other fields
    if user_update.full_name:
        user.full_name = user_update.full_name

    if user_update.status:
        new_status = normalize_status(user_update.status)
        # Prevent deactivating only active admin
        if new_status != UserStatus.ACTIVE and user.role == UserRole.ADMIN:
            active_admins = db.query(User).filter(
                User.role == UserRole.ADMIN,
                User.status == UserStatus.ACTIVE
            ).count()
            if active_admins == 1:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cannot deactivate the only active Admin"
                )
        user.status = new_status

    if user_update.password and user_update.password.strip():
        user.hashed_password = hash_password(user_update.password)

    if user_update.date_of_birth is not None:
        user.date_of_birth = user_update.date_of_birth

    if user_update.is_hr is not None:
        user.is_hr = user_update.is_hr

    if user_update.is_hr_admin is not None:
        user.is_hr_admin = user_update.is_hr_admin

    sync_user_role_links(db, user)
    db.commit()
    db.refresh(user)

    return enrich_user_response(user, db)


@router.patch("/{user_id}/status", response_model=UserListResponse)
def update_user_status(
    user_id: int,
    status_update: UserStatusUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Activate/Deactivate user (Admin only).

    Rules:
    - Cannot deactivate the only active Admin
    - Cannot deactivate current logged-in Admin if it would lock the system
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Prevent deactivating only active admin
    new_status = normalize_status(status_update.status)
    if new_status != UserStatus.ACTIVE and user.role == UserRole.ADMIN:
        active_admins = db.query(User).filter(
            User.role == UserRole.ADMIN,
            User.status == UserStatus.ACTIVE
        ).count()
        if active_admins == 1:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot deactivate the only active Admin"
            )

    user.status = new_status
    sync_user_role_links(db, user)
    db.commit()
    db.refresh(user)

    return enrich_user_response(user, db)


@router.get("/team-leads/list", response_model=List[TeamLeadResponse])
def get_team_leads(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Get all team leads (Admin only)"""
    team_leads = db.query(User).filter(User.role == UserRole.TEAM_LEAD).order_by(User.full_name).all()
    return team_leads


@router.get("/employees/list", response_model=List[EmployeeResponse])
def get_employees(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    branch_id: Optional[int] = Query(None),
    team_id: Optional[int] = Query(None),
):
    """
    Get employee-like task assignees based on user role.

    - Admin: all employees and team leads, with optional branch_id/team_id filters
    - Branch Manager: employees and team leads in own branch only
    - Team Lead: employees and team leads in own team only
    - Employee: empty list
    """
    query = db.query(User).filter(
        User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
        User.status == UserStatus.ACTIVE,
        User.is_deleted != True,
    )

    # Role-based filtering
    if has_admin_access(current_user):
        if branch_id is not None:
            query = query.filter(User.branch_id == branch_id)
        if team_id is not None:
            query = query.filter(User.team_id == team_id)

    elif current_user.role == UserRole.BRANCH_MANAGER:
        if not current_user.branch_id:
            return []
        query = query.filter(User.branch_id == current_user.branch_id)
        if team_id is not None:
            team = db.query(Team).filter(
                Team.id == team_id,
                Team.branch_id == current_user.branch_id,
                Team.is_deleted != True,
            ).first()
            if not team:
                return []
            query = query.filter(User.team_id == team_id)

    elif current_user.role == UserRole.TEAM_LEAD:
        if not current_user.team_id:
            return []
        query = query.filter(User.team_id == current_user.team_id)

    else:  # EMPLOYEE
        return []

    employees = query.order_by(User.full_name).all()
    return employees


# ============================================================================
# HR ADMIN ACCESS MANAGEMENT
# ============================================================================

class HRAdminResponse(BaseModel):
    message: str


@router.post("/{user_id}/grant-hr-admin", response_model=HRAdminResponse, status_code=status.HTTP_200_OK)
def grant_hr_admin(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Grant HR Admin access to a user.

    Only Admin users can grant HR Admin access.
    HR Admin users will have identical access/permissions as Admin users.

    Rules:
    - Only Admin can grant HR Admin
    - Cannot grant HR Admin to non-existent users
    - Can grant to any role (including other Admins)

    Returns success message.

    Validation errors:
    - 403: Caller is not Admin
    - 404: User not found
    """
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} not found"
        )

    target_user.is_hr_admin = True
    db.add(target_user)
    db.commit()

    return {
        "message": f"HR Admin access granted to {target_user.full_name}"
    }


@router.post("/{user_id}/revoke-hr-admin", response_model=HRAdminResponse, status_code=status.HTTP_200_OK)
def revoke_hr_admin(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Revoke HR Admin access from a user.

    Only Admin users can revoke HR Admin access.
    Protects the last active Admin from being demoted.

    Rules:
    - Only Admin can revoke HR Admin
    - Cannot revoke last Admin (if user is ADMIN role and only admin left)
    - Can revoke HR Admin from any user including other admins

    Returns success message.

    Validation errors:
    - 403: Caller is not Admin, or attempting to revoke last admin
    - 404: User not found
    """
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} not found"
        )

    # Protect last admin: count active admins (role=ADMIN and is_deleted!=true)
    if target_user.role == UserRole.ADMIN:
        admin_count = db.query(User).filter(
            User.role == UserRole.ADMIN,
            User.is_deleted != True
        ).count()

        if admin_count == 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot revoke the last active Admin's access"
            )

    target_user.is_hr_admin = False
    db.add(target_user)
    db.commit()

    return {
        "message": f"HR Admin access revoked from {target_user.full_name}"
    }


# ============================================================================
# DELETE USER ENDPOINT (Admin only)
# ============================================================================

@router.delete("/{user_id}/delete", status_code=status.HTTP_200_OK)
def delete_user(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Permanently delete a user and their related data (Admin only).

    Rules:
    - Only Admin can delete users
    - Cannot delete last active Admin
    - Complete delete: removes the user row and clears/deletes related records

    Returns success message.

    Validation errors:
    - 403: Caller is not Admin
    - 400: Attempting to delete last Admin
    - 404: User not found
    """
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} not found"
        )

    # Protect last admin: cannot delete if this is the last active Admin
    if target_user.role == UserRole.ADMIN:
        admin_count = db.query(User).filter(
            User.role == UserRole.ADMIN,
            User.is_deleted != True
        ).count()

        if admin_count == 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete the last active Admin user"
            )

    target_name = target_user.full_name

    try:
        from ..user_deletion import delete_user_by_id
        summary = delete_user_by_id(user_id, db, current_user)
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
        "message": f"User '{target_name}' and related data have been successfully deleted",
        "deleted_records": summary.get("records_deleted", {}),
    }

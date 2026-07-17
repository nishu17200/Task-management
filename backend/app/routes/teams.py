"""
Team Management API Routes

This module provides REST APIs for managing teams.
Only Admin users can create, update, and manage teams.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import and_
from ..database import get_db
from ..models import Team, Branch, User, UserRole, UserStatus
from ..security import require_admin
from ..authorization import has_admin_access
from ..team_utils import is_team_deleted, soft_delete_team, sync_team_name_to_members
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

router = APIRouter(tags=["teams"])


# ============================================================================
# SCHEMAS
# ============================================================================

class TeamBase(BaseModel):
    name: str
    branch_id: int
    team_lead_id: Optional[int] = None
    is_active: bool = True


class TeamCreate(BaseModel):
    name: str
    branch_id: int
    team_lead_id: Optional[int] = None
    is_active: Optional[bool] = True


class TeamUpdate(BaseModel):
    name: Optional[str] = None
    branch_id: Optional[int] = None
    team_lead_id: Optional[int] = None
    is_active: Optional[bool] = None


class TeamStatusUpdate(BaseModel):
    is_active: bool


class TeamResponse(BaseModel):
    id: int
    name: str
    branch_id: int
    team_lead_id: Optional[int] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    branch_name: Optional[str] = None
    team_lead_name: Optional[str] = None

    class Config:
        from_attributes = True


# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

def check_admin_permission(admin: User):
    """Check if user has Admin-level access."""
    if not has_admin_access(admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to manage teams."
        )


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
        "team_lead_id": team.team_lead_id,
        "is_active": team.is_active,
        "created_at": team.created_at,
        "updated_at": team.updated_at,
        "branch_name": branch_name,
        "team_lead_name": team_lead_name,
    }


def clear_team_lead_from_other_teams(db: Session, user_id: int, keep_team_id: Optional[int] = None):
    """Ensure one user is lead for only one team."""
    query = db.query(Team).filter(
        Team.team_lead_id == user_id,
        Team.is_deleted != True,
    )
    if keep_team_id is not None:
        query = query.filter(Team.id != keep_team_id)

    for other_team in query.all():
        other_team.team_lead_id = None


def assign_user_as_team_lead(db: Session, team: Team, user: User):
    """Promote/attach a user as the lead for a team."""
    if team.team_lead_id and team.team_lead_id != user.id:
        old_team_lead = db.query(User).filter(User.id == team.team_lead_id).first()
        if old_team_lead and old_team_lead.role == UserRole.TEAM_LEAD:
            old_team_lead.role = UserRole.EMPLOYEE

    clear_team_lead_from_other_teams(db, user.id, keep_team_id=team.id)
    user.role = UserRole.TEAM_LEAD
    user.branch_id = team.branch_id
    user.team_id = team.id
    user.team = team.name
    user.email_verified = True
    team.team_lead_id = user.id


# ============================================================================
# ROUTES
# ============================================================================

@router.get("/", response_model=List[TeamResponse])
def get_all_teams(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    branch_id: Optional[int] = None,
    is_active: Optional[bool] = None,
):
    """
    Get all teams (Admin only).
    Returns all teams including inactive ones.

    Optional filters:
    - branch_id: Filter by branch
    - is_active: Filter by active status
    """
    check_admin_permission(admin)

    query = db.query(Team).filter(Team.is_deleted != True)

    if branch_id is not None:
        query = query.filter(Team.branch_id == branch_id)

    if is_active is not None:
        query = query.filter(Team.is_active == is_active)

    teams = query.order_by(Team.name).all()

    # Enrich each team with branch and team lead names
    return [enrich_team_response(team, db) for team in teams]


@router.get("/active", response_model=List[TeamResponse])
def get_active_teams(
    db: Session = Depends(get_db),
    branch_id: Optional[int] = None,
):
    """
    Get active teams only.
    Public endpoint - available to all users including unauthenticated.

    Optional filter:
    - branch_id: Filter by branch (useful for registration dropdowns)
    """
    query = db.query(Team).filter(
        Team.is_active == True,
        Team.is_deleted != True,
    )

    if branch_id is not None:
        query = query.filter(Team.branch_id == branch_id)

    teams = query.order_by(Team.name).all()

    # Enrich each team with branch and team lead names
    return [enrich_team_response(team, db) for team in teams]


@router.get("/team-users", response_model=List)
def get_team_users(
    branch_id: int,
    team_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Get all users (EMPLOYEE and TEAM_LEAD) from a specific team.

    Used by Admin Team Management form to populate Team Lead dropdown.

    Parameters:
    - branch_id (required): Branch ID
    - team_id (required): Team ID

    Returns users where:
    - user.branch_id == branch_id
    - user.team_id == team_id
    - user.role IN (EMPLOYEE, TEAM_LEAD)
    - user.status == ACTIVE

    Do NOT return:
    - ADMIN
    - BRANCH_MANAGER
    - users from other branches
    - users from other teams
    - inactive users
    """
    check_admin_permission(admin)

    # Verify team exists and belongs to the branch
    team = db.query(Team).filter(
        Team.id == team_id,
        Team.branch_id == branch_id,
        Team.is_deleted != True,
    ).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found in branch {branch_id}"
        )

    # Return active branch users. Users from the selected team are ordered
    # first, but admins can pick another branch employee and move/promote them
    # to this team in one save.
    users = db.query(User).filter(
        and_(
            User.branch_id == branch_id,
            User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
            User.status == UserStatus.ACTIVE,
            User.is_deleted != True,
        )
    ).order_by(User.full_name).all()

    users = sorted(
        users,
        key=lambda u: (0 if u.team_id == team_id else 1, (u.full_name or "").lower()),
    )

    result = []
    for u in users:
        user_team = db.query(Team).filter(
            Team.id == u.team_id,
            Team.is_deleted != True,
        ).first() if u.team_id else None
        result.append({
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role.value,  # "Employee" or "Team Lead"
            "team_name": user_team.name if user_team else None,
            "status": u.status.value,
            "branch_id": u.branch_id,
            "team_id": u.team_id,
        })

    return result


@router.get("/by-branch/{branch_id}", response_model=List[TeamResponse])
def get_teams_by_branch(
    branch_id: int,
    db: Session = Depends(get_db),
):
    """
    Get active teams for a specific branch.
    Public endpoint - available to all users including unauthenticated.
    Useful for dropdowns and team selection in registration.
    """
    # Verify branch exists
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Branch with ID {branch_id} not found"
        )

    teams = db.query(Team).filter(
        Team.branch_id == branch_id,
        Team.is_active == True,
        Team.is_deleted != True,
    ).order_by(Team.name).all()

    # Enrich each team with branch and team lead names
    return [enrich_team_response(team, db) for team in teams]


@router.post("/", response_model=TeamResponse, status_code=status.HTTP_201_CREATED)
def create_team(
    team_data: TeamCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Create a new team (Admin only).

    Fields:
    - name: Team name (required, must be unique within branch)
    - branch_id: Branch ID (required, branch must exist)
    - team_lead_id: User ID of team lead (optional, must have TEAM_LEAD role)
    - is_active: Whether team is active (default: true)

    Rules:
    - Team name must not be empty
    - Branch must exist
    - Duplicate team names not allowed within same branch
    - Team lead (if provided) must have TEAM_LEAD role
    - Team lead (if provided) should be in same branch if branch_id exists on user
    """
    check_admin_permission(admin)

    # Validate team name is not empty
    if not team_data.name or not team_data.name.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Team name cannot be empty"
        )

    # Verify branch exists
    branch = db.query(Branch).filter(Branch.id == team_data.branch_id).first()
    if not branch:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Branch with ID {team_data.branch_id} not found"
        )

    # Check for duplicate team name within same branch
    existing_team = db.query(Team).filter(
        Team.name == team_data.name,
        Team.branch_id == team_data.branch_id,
        Team.is_deleted != True,
    ).first()
    if existing_team:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Team with name '{team_data.name}' already exists in this branch"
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

        if team_lead.status != UserStatus.ACTIVE or getattr(team_lead, "is_deleted", False):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected user must be active to become Team Lead."
            )

        # Check if user has EMPLOYEE or TEAM_LEAD role (can be promoted from EMPLOYEE to TEAM_LEAD)
        if team_lead.role.value not in ["Employee", "Team Lead"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected user cannot be assigned as Team Lead."
            )

        # Verify team lead belongs to same branch (if branch_id is set on user)
        if team_lead.branch_id and team_lead.branch_id != team_data.branch_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected user does not belong to this branch."
            )

        team_lead_id = team_data.team_lead_id

    # Create new team
    new_team = Team(
        name=team_data.name.strip(),
        branch_id=team_data.branch_id,
        team_lead_id=team_lead_id,
        is_active=team_data.is_active if team_data.is_active is not None else True
    )

    db.add(new_team)
    db.flush()
    db.refresh(new_team)

    if team_lead_id:
        team_lead = db.query(User).filter(User.id == team_lead_id).first()
        if team_lead:
            assign_user_as_team_lead(db, new_team, team_lead)

    db.commit()
    db.refresh(new_team)

    return enrich_team_response(new_team, db)


@router.get("/{team_id}", response_model=TeamResponse)
def get_team(
    team_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Get a specific team by ID (Admin only).
    """
    check_admin_permission(admin)

    team = db.query(Team).filter(
        Team.id == team_id,
        Team.is_deleted != True,
    ).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    return enrich_team_response(team, db)


@router.put("/{team_id}", response_model=TeamResponse)
def update_team(
    team_id: int,
    team_data: TeamUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Update a team (Admin only).

    Can update:
    - name: New team name (must not be duplicate within branch)
    - branch_id: Move team to different branch
    - team_lead_id: Assign or change team lead
    - is_active: Active status
    """
    check_admin_permission(admin)

    team = db.query(Team).filter(
        Team.id == team_id,
        Team.is_deleted != True,
    ).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    # Update team name if provided
    if team_data.name is not None:
        if not team_data.name.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Team name cannot be empty"
            )

        # Check for duplicate name within the target branch
        target_branch_id = team_data.branch_id if team_data.branch_id is not None else team.branch_id
        if team_data.name != team.name:
            existing = db.query(Team).filter(
                Team.name == team_data.name,
                Team.branch_id == target_branch_id,
                Team.id != team_id,
                Team.is_deleted != True,
            ).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Team with name '{team_data.name}' already exists in this branch"
                )
        team.name = team_data.name.strip()
        sync_team_name_to_members(db, team)

    # Update branch if provided
    if team_data.branch_id is not None:
        branch = db.query(Branch).filter(Branch.id == team_data.branch_id).first()
        if not branch:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Branch with ID {team_data.branch_id} not found"
            )

        # Re-check duplicate name in new branch
        if team_data.name or team.name:
            check_name = team_data.name if team_data.name else team.name
            existing = db.query(Team).filter(
                Team.name == check_name,
                Team.branch_id == team_data.branch_id,
                Team.id != team_id,
                Team.is_deleted != True,
            ).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Team with name '{check_name}' already exists in this branch"
                )

        team.branch_id = team_data.branch_id

    # Update team lead if provided
    if team_data.team_lead_id is not None:
        if team_data.team_lead_id:  # Not None and not 0
            team_lead = db.query(User).filter(User.id == team_data.team_lead_id).first()
            if not team_lead:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"User with ID {team_data.team_lead_id} not found"
                )

            if team_lead.status != UserStatus.ACTIVE or getattr(team_lead, "is_deleted", False):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected user must be active to become Team Lead."
                )

            # Check if user has EMPLOYEE or TEAM_LEAD role (can be promoted from EMPLOYEE to TEAM_LEAD)
            if team_lead.role.value not in ["Employee", "Team Lead"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected user cannot be assigned as Team Lead."
                )

            # Verify team lead belongs to the target branch. If the user is
            # unassigned, attaching them here completes the role link.
            target_branch_id = team_data.branch_id if team_data.branch_id is not None else team.branch_id
            if team_lead.branch_id is not None and team_lead.branch_id != target_branch_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected user does not belong to this branch."
                )

            assign_user_as_team_lead(db, team, team_lead)
        else:
            # Allow clearing team lead (set to None)
            # Demote old team lead if it exists
            if team.team_lead_id:
                old_team_lead = db.query(User).filter(User.id == team.team_lead_id).first()
                if old_team_lead and old_team_lead.role == UserRole.TEAM_LEAD:
                    old_team_lead.role = UserRole.EMPLOYEE
            team.team_lead_id = None

    # Update active status
    if team_data.is_active is not None:
        team.is_active = team_data.is_active

    db.commit()
    db.refresh(team)

    return enrich_team_response(team, db)


@router.delete("/{team_id}", status_code=status.HTTP_200_OK)
def delete_team(
    team_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Delete a team from active management (Admin only).

    The team is soft-deleted so historical tasks keep their original references.
    Users assigned to the deleted team are detached and any team lead is demoted
    back to Employee.
    """
    check_admin_permission(admin)

    team = db.query(Team).filter(Team.id == team_id).first()
    if not team or is_team_deleted(team):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    team_name = team.name
    soft_delete_team(db, team, deleted_by_id=admin.id)
    db.commit()

    return {
        "success": True,
        "message": f"Team '{team_name}' has been deleted",
    }


@router.get("/{team_id}/details")
def get_team_details(
    team_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Get team details with members (Admin only).

    Returns:
    - Team information
    - Summary: total members, active members, inactive members
    - Members list: EMPLOYEE and TEAM_LEAD only
    """
    check_admin_permission(admin)

    # Verify team exists
    team = db.query(Team).filter(
        Team.id == team_id,
        Team.is_deleted != True,
    ).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    # Get branch info
    branch = db.query(Branch).filter(Branch.id == team.branch_id).first()
    branch_name = branch.name if branch else "N/A"

    # Get team lead
    team_lead_name = "N/A"
    if team.team_lead_id:
        team_lead = db.query(User).filter(User.id == team.team_lead_id).first()
        if team_lead:
            team_lead_name = team_lead.full_name

    # Get team members (EMPLOYEE and TEAM_LEAD only)
    members = db.query(User).filter(
        and_(
            User.branch_id == team.branch_id,
            User.team_id == team.id,
            User.role.in_([UserRole.EMPLOYEE, UserRole.TEAM_LEAD]),
            User.status == UserStatus.ACTIVE,
            User.is_deleted != True,
        )
    ).order_by(User.full_name).all()

    # Calculate summary
    total_members = len(members)
    active_members = sum(1 for m in members if m.status == UserStatus.ACTIVE)
    inactive_members = sum(1 for m in members if m.status == UserStatus.INACTIVE)

    return {
        "team": {
            "id": team.id,
            "name": team.name,
            "branch_id": team.branch_id,
            "branch_name": branch_name,
            "team_lead_id": team.team_lead_id,
            "team_lead_name": team_lead_name,
            "is_active": team.is_active,
            "created_at": team.created_at,
        },
        "summary": {
            "total_members": total_members,
            "active_members": active_members,
            "inactive_members": inactive_members,
        },
        "members": [
            {
                "id": m.id,
                "full_name": m.full_name,
                "email": m.email,
                "role": m.role.value,
                "status": m.status.value,
                "branch_id": m.branch_id,
                "branch_name": branch_name,
                "team_id": m.team_id,
                "team_name": team.name,
                "created_at": m.created_at,
            }
            for m in members
        ],
    }


@router.patch("/{team_id}/status", response_model=TeamResponse)
def update_team_status(
    team_id: int,
    status_data: TeamStatusUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Activate/Deactivate a team (Admin only).

    Only allows toggling the is_active status.
    Does not allow deletion - provides soft deactivation.
    Does not affect existing tasks or other data.
    """
    check_admin_permission(admin)

    team = db.query(Team).filter(
        Team.id == team_id,
        Team.is_deleted != True,
    ).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID {team_id} not found"
        )

    team.is_active = status_data.is_active
    db.commit()
    db.refresh(team)

    return enrich_team_response(team, db)

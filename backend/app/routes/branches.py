"""
Branch Management API Routes

This module provides REST APIs for managing branches.
Only Admin users can create, update, and manage branches.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Branch, User, UserRole
from ..security import require_admin, get_current_user
from ..authorization import has_admin_access
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

router = APIRouter(tags=["branches"])


# ============================================================================
# SCHEMAS
# ============================================================================

class BranchBase(BaseModel):
    name: str
    code: Optional[str] = None
    is_active: bool = True


class BranchCreate(BranchBase):
    pass


class BranchUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    is_active: Optional[bool] = None


class BranchStatusUpdate(BaseModel):
    is_active: bool


class BranchResponse(BranchBase):
    id: int
    created_at: datetime
    updated_at: datetime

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
            detail="You do not have permission to manage branches."
        )


# ============================================================================
# ROUTES
# ============================================================================

@router.get("/", response_model=List[BranchResponse])
def get_all_branches(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Get all branches (Admin only).
    Returns all branches including inactive ones.
    """
    check_admin_permission(admin)
    branches = db.query(Branch).order_by(Branch.name).all()
    return branches


@router.get("/active", response_model=List[BranchResponse])
def get_active_branches(
    db: Session = Depends(get_db)
):
    """
    Get active branches only.
    Public endpoint - available to all users including unauthenticated.
    Useful for dropdowns and branch selection in registration.
    """
    branches = db.query(Branch).filter(Branch.is_active == True).order_by(Branch.name).all()
    return branches


@router.post("/", response_model=BranchResponse, status_code=status.HTTP_201_CREATED)
def create_branch(
    branch_data: BranchCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Create a new branch (Admin only).

    Fields:
    - name: Branch name (required, must be unique)
    - code: Branch code (optional, must be unique if provided)
    - is_active: Whether branch is active (default: true)
    """
    check_admin_permission(admin)

    # Validate branch name is not empty
    if not branch_data.name or not branch_data.name.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Branch name cannot be empty"
        )

    # Check for duplicate branch name
    existing_branch = db.query(Branch).filter(Branch.name == branch_data.name).first()
    if existing_branch:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Branch with name '{branch_data.name}' already exists"
        )

    # Check for duplicate branch code if provided
    if branch_data.code and branch_data.code.strip():
        existing_code = db.query(Branch).filter(Branch.code == branch_data.code).first()
        if existing_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Branch with code '{branch_data.code}' already exists"
            )

    # Create new branch
    new_branch = Branch(
        name=branch_data.name.strip(),
        code=branch_data.code.strip() if branch_data.code else None,
        is_active=branch_data.is_active
    )

    db.add(new_branch)
    db.commit()
    db.refresh(new_branch)

    return new_branch


@router.get("/{branch_id}", response_model=BranchResponse)
def get_branch(
    branch_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Get a specific branch by ID (Admin only).
    """
    check_admin_permission(admin)

    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Branch with ID {branch_id} not found"
        )

    return branch


@router.put("/{branch_id}", response_model=BranchResponse)
def update_branch(
    branch_id: int,
    branch_data: BranchUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Update a branch (Admin only).

    Can update:
    - name: New branch name (must not be duplicate)
    - code: New branch code (must not be duplicate if provided)
    - is_active: Active status
    """
    check_admin_permission(admin)

    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Branch with ID {branch_id} not found"
        )

    # Prevent deletion by changing name to empty
    if branch_data.name is not None:
        if not branch_data.name.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Branch name cannot be empty"
            )

        # Check for duplicate name (if different from current)
        if branch_data.name != branch.name:
            existing = db.query(Branch).filter(Branch.name == branch_data.name).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Branch with name '{branch_data.name}' already exists"
                )
        branch.name = branch_data.name.strip()

    # Check for duplicate code if provided (if different from current)
    if branch_data.code is not None:
        if branch_data.code.strip():
            if branch_data.code != branch.code:
                existing = db.query(Branch).filter(Branch.code == branch_data.code).first()
                if existing:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Branch with code '{branch_data.code}' already exists"
                    )
            branch.code = branch_data.code.strip()
        else:
            branch.code = None

    # Update active status
    if branch_data.is_active is not None:
        branch.is_active = branch_data.is_active

    db.commit()
    db.refresh(branch)

    return branch


@router.patch("/{branch_id}/status", response_model=BranchResponse)
def update_branch_status(
    branch_id: int,
    status_data: BranchStatusUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Activate/Deactivate a branch (Admin only).

    Only allows toggling the is_active status.
    Does not allow deletion - provides soft deactivation.
    """
    check_admin_permission(admin)

    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Branch with ID {branch_id} not found"
        )

    branch.is_active = status_data.is_active
    db.commit()
    db.refresh(branch)

    return branch

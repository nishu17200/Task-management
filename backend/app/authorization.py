"""
Authorization helpers for role-based access control.

Provides centralized authorization logic to enforce backend security.
"""

from .models import User, UserRole


def has_admin_access(user: User) -> bool:
    """
    Check if user has admin-level access.

    Returns True if:
    - User role is Admin, OR
    - User has is_hr flag set to True, OR
    - User has is_hr_admin flag set to True, OR
    - User belongs to the HR team

    Args:
        user: User object from database

    Returns:
        bool: True if user has admin access
    """
    if user is None:
        return False

    # Check if role is Admin
    role = user.role.value if hasattr(user.role, 'value') else str(user.role)
    if role == "Admin":
        return True

    # HR users should have the same access surface as Admin.
    if hasattr(user, 'is_hr') and user.is_hr:
        return True

    if hasattr(user, 'is_hr_admin') and user.is_hr_admin:
        return True

    team = getattr(user, 'team', None)
    team_name = getattr(team, 'name', team)
    if isinstance(team_name, str) and team_name.strip().lower() == "hr":
        return True

    return False


def is_branch_manager(user: User) -> bool:
    """Check if user is a Branch Manager"""
    if user is None:
        return False
    role = user.role.value if hasattr(user.role, 'value') else str(user.role)
    return role == "Branch Manager"


def is_team_lead(user: User) -> bool:
    """Check if user is a Team Lead"""
    if user is None:
        return False
    role = user.role.value if hasattr(user.role, 'value') else str(user.role)
    return role == "Team Lead"


def is_employee(user: User) -> bool:
    """Check if user is an Employee"""
    if user is None:
        return False
    role = user.role.value if hasattr(user.role, 'value') else str(user.role)
    return role == "Employee"


def is_active_user(user: User) -> bool:
    """Check if user is not deleted and not inactive"""
    if user is None:
        return False
    # Check if user is soft-deleted
    if hasattr(user, 'is_deleted') and user.is_deleted:
        return False
    return True


def can_manage_user(manager: User, target_user: User) -> bool:
    """
    Check if manager can manage target_user.

    Branch Manager can manage:
    - Employee and Team Lead in the same branch
    - Cannot manage self
    - Cannot manage Admin or HR Admin

    Args:
        manager: The user attempting the action
        target_user: The user being managed

    Returns:
        bool: True if manager can manage target_user
    """
    if manager is None or target_user is None:
        return False

    # Cannot manage self
    if manager.id == target_user.id:
        return False

    # Only Branch Manager can use this
    if not is_branch_manager(manager):
        return False

    # Target must be in same branch
    if manager.branch_id != target_user.branch_id:
        return False

    # Target must be Employee or Team Lead
    target_role = target_user.role.value if hasattr(target_user.role, 'value') else str(target_user.role)
    if target_role not in ["Employee", "Team Lead"]:
        return False

    # Cannot manage Admin or HR Admin
    if has_admin_access(target_user):
        return False

    return True


__all__ = [
    'has_admin_access',
    'is_branch_manager',
    'is_team_lead',
    'is_employee',
    'is_active_user',
    'can_manage_user',
]

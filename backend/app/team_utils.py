"""Team consistency helpers shared by admin and branch-manager routes."""

from typing import Optional

from sqlalchemy.orm import Session

from .models import Team, User, UserRole
from .timezone_utils import get_utc_now


def is_team_deleted(team: Team) -> bool:
    """Return True when a team is soft-deleted."""
    return bool(getattr(team, "is_deleted", False))


def sync_team_name_to_members(db: Session, team: Team) -> None:
    """Keep the legacy User.team string aligned with Team.name."""
    members = db.query(User).filter(User.team_id == team.id).all()
    for member in members:
        member.team = team.name


def detach_user_from_team(user: User, team_id: int) -> None:
    """Remove a user from a deleted team and demote team lead if needed."""
    if user.team_id == team_id:
        user.team_id = None
        user.team = None
    if user.role == UserRole.TEAM_LEAD:
        user.role = UserRole.EMPLOYEE


def soft_delete_team(db: Session, team: Team, deleted_by_id: Optional[int] = None) -> None:
    """
    Hide a team without breaking historical task references.

    Assigned users are detached so they do not keep logging into or filtering by
    a team that managers/admins have removed from active management.
    """
    team_id = team.id

    members = db.query(User).filter(User.team_id == team_id).all()
    for member in members:
        detach_user_from_team(member, team_id)

    if team.team_lead_id:
        lead = db.query(User).filter(User.id == team.team_lead_id).first()
        if lead:
            detach_user_from_team(lead, team_id)

    team.team_lead_id = None
    team.is_active = False
    team.is_deleted = True
    team.deleted_at = get_utc_now()
    team.deleted_by_id = deleted_by_id

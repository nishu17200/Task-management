from sqlalchemy.orm import Session
from .models import User, UserRole, UserStatus, DailyWorkType, Branch, Team, Task
from .database import SessionLocal
from .security import hash_password, verify_password
import os


def create_first_admin():
    """
    Create first admin user if it doesn't exist.
    Idempotent - safe to run multiple times.

    This runs AFTER role normalization migration, so SQLAlchemy ORM is safe.
    """
    db = SessionLocal()
    try:
        admin_email = os.getenv("DEFAULT_ADMIN_EMAIL", "admin@example.com").strip().lower()
        admin_password = os.getenv("DEFAULT_ADMIN_PASSWORD", "Admin@123")

        # Step 1: Check if admin@example.com already exists by email
        existing_admin = db.query(User).filter(User.email == admin_email).first()

        if existing_admin:
            # Admin exists - verify and update if needed
            print(f"[OK] Default admin already exists: {existing_admin.email}")

            # Check if updates needed
            needs_update = False

            # Ensure role is normalized to ADMIN
            if existing_admin.role != UserRole.ADMIN:
                try:
                    existing_admin.role = UserRole.ADMIN
                    print(f"  -> Updated role to ADMIN")
                    needs_update = True
                except Exception as e:
                    print(f"  [WARNING] Could not update role: {str(e)}")

            # Ensure email is verified
            if not existing_admin.email_verified:
                existing_admin.email_verified = True
                print(f"  -> Marked email as verified")
                needs_update = True

            # Ensure status is ACTIVE
            try:
                if existing_admin.status != UserStatus.ACTIVE:
                    existing_admin.status = UserStatus.ACTIVE
                    print(f"  -> Updated status to ACTIVE")
                    needs_update = True
            except Exception as e:
                print(f"  [WARNING] Could not update status: {str(e)}")

            # Ensure the documented default admin password stays usable after
            # deploys/cold starts. Without this, a stale hash in production can
            # lock out the default admin even though startup reports it exists.
            if not verify_password(admin_password, existing_admin.hashed_password):
                try:
                    existing_admin.hashed_password = hash_password(admin_password)
                    print("  -> Reset default admin password to configured startup password")
                    needs_update = True
                except Exception as e:
                    print(f"  [WARNING] Could not reset default admin password: {str(e)}")

            if getattr(existing_admin, "is_deleted", False):
                existing_admin.is_deleted = False
                existing_admin.deleted_at = None
                existing_admin.deleted_by_id = None
                print("  -> Restored default admin from deleted state")
                needs_update = True

            # Commit any updates
            if needs_update:
                db.commit()
                print(f"  -> Changes committed")

            return

        # Step 2: If no admin exists, create new one
        print(f"[INFO] Creating default admin user...")

        # Hash the password
        try:
            hashed_pwd = hash_password(admin_password)
        except Exception as e:
            print(f"[ERROR] Failed to hash password: {str(e)}")
            db.rollback()
            return

        # Create first admin user
        admin_user = User(
            full_name="System Admin",
            email=admin_email,
            hashed_password=hashed_pwd,
            role=UserRole.ADMIN,
            status=UserStatus.ACTIVE,
            email_verified=True,
        )

        db.add(admin_user)
        db.commit()
        db.refresh(admin_user)

        # Verify the password hash works
        password_valid = verify_password(admin_password, admin_user.hashed_password)
        if password_valid:
            print(f"[OK] Default admin created successfully")
            print(f"  Email: {admin_email}")
            print(f"  Password: {admin_password}")
            print(f"  Role: {admin_user.role}")
            print(f"  Status: {admin_user.status}")
        else:
            print(f"[ERROR] Password verification failed after creating admin")

    except Exception as e:
        db.rollback()
        error_msg = str(e)

        # Provide specific guidance for common errors
        if "UNIQUE constraint failed" in error_msg and "email" in error_msg:
            print(f"[WARNING] Admin email already exists (UNIQUE constraint)")
            print(f"  This is expected if admin was created in a previous run")
            # This is handled by the earlier check, so it shouldn't reach here
            # But if it does, it's not critical - just skip
            return

        print(f"[ERROR] Error creating first admin: {error_msg}")
    finally:
        db.close()


def initialize_daily_work_types():
    """Initialize default daily work types if they don't exist"""
    db = SessionLocal()
    try:
        # Check if work types already exist
        existing_count = db.query(DailyWorkType).count()
        if existing_count > 0:
            print("[OK] Daily work types already exist")
            return

        # Create default work types
        work_types = [
            DailyWorkType(name="Listing", description="Product listing and catalog management", is_active=True),
            DailyWorkType(name="Account", description="Account management and setup", is_active=True),
            DailyWorkType(name="Other", description="Other miscellaneous work", is_active=True),
        ]

        db.add_all(work_types)
        db.commit()
        print("[OK] Default daily work types created successfully")

    except Exception as e:
        db.rollback()
        print(f"[WARNING] Error initializing daily work types: {str(e)}")
    finally:
        db.close()


def initialize_default_branches():
    """
    Initialize default branches if they don't exist.
    Idempotent - safe to run multiple times.

    Creates three approved branches:
    - Haridwar
    - Delhi
    - Hyderabad
    """
    db = SessionLocal()
    try:
        # Approved branch names
        approved_branches = [
            {"name": "Haridwar", "code": "HARIDWAR"},
            {"name": "Delhi", "code": "DELHI"},
            {"name": "Hyderabad", "code": "HYDERABAD"},
        ]

        # For each branch, check if it exists and create if not
        created_count = 0
        for branch_data in approved_branches:
            existing_branch = db.query(Branch).filter(Branch.name == branch_data["name"]).first()
            if not existing_branch:
                new_branch = Branch(
                    name=branch_data["name"],
                    code=branch_data["code"],
                    is_active=True
                )
                db.add(new_branch)
                created_count += 1

        if created_count > 0:
            db.commit()
            print(f"[OK] Created {created_count} default branches")
        else:
            print("[OK] All default branches already exist")

    except Exception as e:
        db.rollback()
        print(f"[WARNING] Error initializing default branches: {str(e)}")
    finally:
        db.close()


def initialize_default_teams():
    """
    Initialize default teams if they don't exist.
    Teams belong to branches, so each team is assigned to each branch.
    Creates: 9 teams x 3 branches = 27 total records (idempotent).
    """
    db = SessionLocal()
    try:
        # Default team names used for a new installation.
        approved_teams = [
            "IT Team",
            "Account Team",
            "Social Media Team",
            "Inventory Team",
            "Marketing Team",
            "HR",
            "Order Processing Team",
            "Packaging Team",
            "Sales Team",
        ]

        # Get all active branches
        branches = db.query(Branch).filter(Branch.is_active == True).all()
        if not branches:
            print("[WARNING] No active branches found - cannot seed teams")
            return

        # For each branch, create all approved teams (if they don't exist)
        created_count = 0
        for branch in branches:
            for team_name in approved_teams:
                # Check if this team already exists in this branch
                existing_team = db.query(Team).filter(
                    (Team.name == team_name) &
                    (Team.branch_id == branch.id)
                ).first()

                if not existing_team:
                    # Create team for this branch
                    new_team = Team(
                        name=team_name,
                        branch_id=branch.id,
                        is_active=True
                    )
                    db.add(new_team)
                    created_count += 1

        if created_count > 0:
            db.commit()
            print(f"[OK] Created {created_count} default teams (9 teams x {len(branches)} branches)")
        else:
            print("[OK] All default teams already exist for all branches")

    except Exception as e:
        db.rollback()
        print(f"[WARNING] Error initializing default teams: {str(e)}")
    finally:
        db.close()


def repair_role_integrity():
    """
    Repair role/branch/team links without recreating data.

    This keeps old records usable after role-management changes:
    - Deleted users are never left Active
    - Team.team_lead_id and User.team_id stay in sync
    - Active manager-level users are verified so admin-created accounts can log in
    - Tasks missing branch/team inherit it from assigned user or creator
    """
    db = SessionLocal()
    repaired = {
        "deleted_users_deactivated": 0,
        "manager_accounts_verified": 0,
        "invalid_team_leads_cleared": 0,
        "team_leads_synced": 0,
        "conflicting_team_leads_demoted": 0,
        "tasks_backfilled": 0,
    }

    try:
        for user in db.query(User).filter(User.is_deleted == True).all():
            if user.status != UserStatus.INACTIVE:
                user.status = UserStatus.INACTIVE
                repaired["deleted_users_deactivated"] += 1

        protected_roles = [UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.TEAM_LEAD]
        for user in db.query(User).filter(
            User.role.in_(protected_roles),
            User.status == UserStatus.ACTIVE,
            User.is_deleted != True,
        ).all():
            if not user.email_verified:
                user.email_verified = True
                repaired["manager_accounts_verified"] += 1

        for team in db.query(Team).filter(Team.is_deleted != True).all():
            if not team.team_lead_id:
                continue

            lead = db.query(User).filter(User.id == team.team_lead_id).first()
            lead_invalid = (
                not lead
                or getattr(lead, "is_deleted", False)
                or lead.status != UserStatus.ACTIVE
                or lead.role not in [UserRole.EMPLOYEE, UserRole.TEAM_LEAD]
                or lead.branch_id != team.branch_id
            )

            if lead_invalid:
                team.team_lead_id = None
                repaired["invalid_team_leads_cleared"] += 1
                continue

            changed = False
            if lead.role == UserRole.EMPLOYEE:
                lead.role = UserRole.TEAM_LEAD
                changed = True
            if lead.team_id != team.id:
                lead.team_id = team.id
                changed = True
            if not lead.email_verified:
                lead.email_verified = True
                changed = True
            if changed:
                repaired["team_leads_synced"] += 1

        active_team_leads = db.query(User).filter(
            User.role == UserRole.TEAM_LEAD,
            User.status == UserStatus.ACTIVE,
            User.is_deleted != True,
        ).all()

        for lead in active_team_leads:
            if not lead.branch_id or not lead.team_id:
                continue

            team = db.query(Team).filter(
                Team.id == lead.team_id,
                Team.branch_id == lead.branch_id,
                Team.is_deleted != True,
            ).first()
            if not team:
                continue

            if team.team_lead_id in (None, lead.id):
                if team.team_lead_id != lead.id:
                    team.team_lead_id = lead.id
                    repaired["team_leads_synced"] += 1
                if not lead.email_verified:
                    lead.email_verified = True
            else:
                lead.role = UserRole.EMPLOYEE
                repaired["conflicting_team_leads_demoted"] += 1

        for task in db.query(Task).filter(
            (Task.branch_id == None) | (Task.team_id == None)
        ).all():
            source_user = None
            if task.assigned_to_id:
                source_user = db.query(User).filter(User.id == task.assigned_to_id).first()
            if not source_user and task.created_by_id:
                source_user = db.query(User).filter(User.id == task.created_by_id).first()

            if not source_user:
                continue

            changed = False
            if not task.branch_id and source_user.branch_id:
                task.branch_id = source_user.branch_id
                changed = True
            if not task.team_id and source_user.team_id:
                task.team_id = source_user.team_id
                changed = True
            if changed:
                repaired["tasks_backfilled"] += 1

        db.commit()
        print(
            "[OK] Role integrity repair complete: "
            + ", ".join(f"{key}={value}" for key, value in repaired.items())
        )
    except Exception as e:
        db.rollback()
        print(f"[WARNING] Role integrity repair skipped due to error: {str(e)}")
    finally:
        db.close()

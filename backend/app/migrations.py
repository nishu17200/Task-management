"""
Smart Auto Database Migration System

Automatically checks and upgrades database schema on every backend startup.
- No Alembic needed
- No manual SQL execution
- No database recreation
- Completely automatic and idempotent
- Safe to run unlimited times
"""

from sqlalchemy import text, inspect
from typing import List, Callable, Dict, Optional
import logging
from datetime import datetime

logger = logging.getLogger(__name__)


def is_mysql(engine) -> bool:
    """Return True for MySQL/MariaDB engines."""
    return engine.dialect.name in {"mysql", "mariadb"}


def integer_primary_key(engine) -> str:
    """Return database-specific integer autoincrement primary key syntax."""
    if is_mysql(engine):
        return "INTEGER PRIMARY KEY AUTO_INCREMENT"
    return "INTEGER PRIMARY KEY AUTOINCREMENT"


def insert_ignore_statement(engine, table_name: str, columns: str) -> str:
    """Return database-specific insert-ignore syntax."""
    if is_mysql(engine):
        return f"INSERT IGNORE INTO {table_name} ({columns})"
    return f"INSERT OR IGNORE INTO {table_name} ({columns})"


class Migration:
    """Represents a single database migration"""

    def __init__(self, name: str, description: str, migrate_func: Callable):
        self.name = name
        self.description = description
        self.migrate_func = migrate_func
        self.executed_at = None
        self.status = "pending"

    def execute(self, engine) -> bool:
        """Execute the migration"""
        try:
            self.migrate_func(engine)
            self.status = "completed"
            self.executed_at = datetime.now()
            logger.info(f"✓ Migration '{self.name}' completed")
            return True
        except Exception as e:
            self.status = "failed"
            logger.error(f"✗ Migration '{self.name}' failed: {str(e)}")
            raise


def column_exists(engine, table_name: str, column_name: str) -> bool:
    """Check if a column exists in a table"""
    try:
        inspector = inspect(engine)
        if table_name not in inspector.get_table_names():
            return False
        columns = inspector.get_columns(table_name)
        return any(col['name'] == column_name for col in columns)
    except Exception as e:
        logger.error(f"Error checking column: {str(e)}")
        return False


def table_exists(engine, table_name: str) -> bool:
    """Check if a table exists"""
    try:
        inspector = inspect(engine)
        return table_name in inspector.get_table_names()
    except Exception as e:
        logger.error(f"Error checking table: {str(e)}")
        return False


def add_column_if_missing(engine, table_name: str, column_name: str, column_type: str, default_value=None) -> bool:
    """Safely add a column if it doesn't exist"""
    if column_exists(engine, table_name, column_name):
        logger.info(f"Column '{column_name}' already exists")
        return True

    try:
        with engine.connect() as conn:
            if default_value is not None:
                sql = f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_type} DEFAULT {default_value}"
            else:
                sql = f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_type} NULL"
            conn.execute(text(sql))
            conn.commit()
            logger.info(f"Added column '{column_name}' to '{table_name}'")
            return True
    except Exception as e:
        logger.error(f"Error adding column: {str(e)}")
        raise


def create_migration_history_table(engine) -> bool:
    """Create migration history table if it doesn't exist"""
    if table_exists(engine, "migration_history"):
        return True

    try:
        with engine.connect() as conn:
            pk_sql = integer_primary_key(engine)
            sql = f"""
            CREATE TABLE migration_history (
                id {pk_sql},
                migration_name VARCHAR(255) UNIQUE NOT NULL,
                description TEXT,
                executed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                status VARCHAR(50) DEFAULT 'completed'
            )
            """
            conn.execute(text(sql))
            conn.commit()
            logger.info("Created migration_history table")
            return True
    except Exception as e:
        logger.error(f"Error creating migration_history table: {str(e)}")
        raise


def is_migration_executed(engine, migration_name: str) -> bool:
    """Check if a migration was already executed"""
    try:
        with engine.connect() as conn:
            result = conn.execute(
                text("SELECT 1 FROM migration_history WHERE migration_name = :name"),
                {"name": migration_name}
            )
            return result.fetchone() is not None
    except Exception:
        return False


def record_migration(engine, migration_name: str, description: str) -> bool:
    """Record that a migration was executed"""
    try:
        with engine.connect() as conn:
            sql = f"""
            {insert_ignore_statement(engine, "migration_history", "migration_name, description, status")}
            VALUES (:name, :desc, 'completed')
            """
            conn.execute(text(sql), {"name": migration_name, "desc": description})
            conn.commit()
            return True
    except Exception as e:
        logger.error(f"Error recording migration: {str(e)}")
        return False


# ============================================================================
# MIGRATION DEFINITIONS
# ============================================================================

def migration_001_add_time_tracking_columns(engine):
    """Add time tracking columns to tasks table"""
    logger.info("Executing Migration 001: Add time tracking columns")

    add_column_if_missing(engine, "tasks", "work_time_seconds", "INTEGER", default_value="0")
    add_column_if_missing(engine, "tasks", "hold_time_seconds", "INTEGER", default_value="0")
    add_column_if_missing(engine, "tasks", "reopen_count", "INTEGER", default_value="0")

    logger.info("Migration 001 completed")


def migration_002_create_task_state_history_table(engine):
    """Create task_state_history table"""
    logger.info("Executing Migration 002: Create task_state_history table")

    if table_exists(engine, "task_state_history"):
        logger.info("Table 'task_state_history' already exists")
        return

    try:
        with engine.connect() as conn:
            pk_sql = integer_primary_key(engine)
            sql = f"""
            CREATE TABLE task_state_history (
                id {pk_sql},
                task_id INTEGER NOT NULL,
                old_state VARCHAR(50),
                new_state VARCHAR(50) NOT NULL,
                changed_by_id INTEGER,
                changed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                remarks TEXT
            )
            """
            conn.execute(text(sql))
            conn.execute(text("CREATE INDEX idx_task_state_history_task_id ON task_state_history(task_id)"))
            conn.execute(text("CREATE INDEX idx_task_state_history_changed_at ON task_state_history(changed_at)"))
            conn.commit()
            logger.info("Created task_state_history table")
    except Exception as e:
        logger.error(f"Error: {str(e)}")
        raise

    logger.info("Migration 002 completed")


def migration_003_create_attendance_records_table(engine):
    """Create attendance_records table for Attendance Phase 1"""
    logger.info("Executing Migration 003: Create attendance_records table")

    if table_exists(engine, "attendance_records"):
        logger.info("Table 'attendance_records' already exists")
        return

    try:
        with engine.connect() as conn:
            pk_sql = integer_primary_key(engine)
            sql = f"""
            CREATE TABLE attendance_records (
                id {pk_sql},
                user_id INTEGER NOT NULL,
                date DATE NOT NULL,
                check_in_time DATETIME,
                check_out_time DATETIME,
                total_work_seconds INTEGER DEFAULT 0 NOT NULL,
                work_mode VARCHAR(50) DEFAULT 'OFFICE' NOT NULL,
                status VARCHAR(50) DEFAULT 'PRESENT' NOT NULL,
                wfh_reason TEXT,
                admin_remark TEXT,
                approved_by_id INTEGER,
                approved_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL
            )
            """
            conn.execute(text(sql))
            conn.execute(text("CREATE INDEX idx_attendance_records_user_id ON attendance_records(user_id)"))
            conn.execute(text("CREATE INDEX idx_attendance_records_date ON attendance_records(date)"))
            conn.commit()
            logger.info("Created attendance_records table")
    except Exception as e:
        logger.error(f"Error: {str(e)}")
        raise

    logger.info("Migration 003 completed")


def migration_phase_1_database_foundation(engine):
    """Phase 1: Role-Based Task Management System - Database Foundation

    Creates branches, teams tables and adds branch_id, team_id to users and tasks.
    Safely handles existing data without disruption.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 1 DATABASE FOUNDATION MIGRATION")
    logger.info("=" * 80)

    # Step 1: Create branches table if missing
    if not table_exists(engine, "branches"):
        try:
            with engine.connect() as conn:
                pk_sql = integer_primary_key(engine)
                sql = f"""
                CREATE TABLE branches (
                    id {pk_sql},
                    name VARCHAR(100) UNIQUE NOT NULL,
                    code VARCHAR(50) UNIQUE,
                    is_active BOOLEAN DEFAULT 1 NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL
                )
                """
                conn.execute(text(sql))
                conn.execute(text("CREATE INDEX idx_branches_name ON branches(name)"))
                conn.execute(text("CREATE INDEX idx_branches_code ON branches(code)"))
                conn.commit()
                logger.info("✓ Created table 'branches'")
        except Exception as e:
            logger.error(f"✗ Error creating branches table: {str(e)}")
            raise
    else:
        logger.info("✓ Table 'branches' already exists")

    # Step 2: Create teams table if missing
    if not table_exists(engine, "teams"):
        try:
            with engine.connect() as conn:
                pk_sql = integer_primary_key(engine)
                sql = f"""
                CREATE TABLE teams (
                    id {pk_sql},
                    name VARCHAR(100) NOT NULL,
                    branch_id INTEGER,
                    team_lead_id INTEGER,
                    is_active BOOLEAN DEFAULT 1 NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
                    FOREIGN KEY (branch_id) REFERENCES branches(id),
                    FOREIGN KEY (team_lead_id) REFERENCES users(id)
                )
                """
                conn.execute(text(sql))
                conn.execute(text("CREATE INDEX idx_teams_name ON teams(name)"))
                conn.execute(text("CREATE INDEX idx_teams_branch_id ON teams(branch_id)"))
                conn.execute(text("CREATE INDEX idx_teams_team_lead_id ON teams(team_lead_id)"))
                conn.commit()
                logger.info("✓ Created table 'teams'")
        except Exception as e:
            logger.error(f"✗ Error creating teams table: {str(e)}")
            raise
    else:
        logger.info("✓ Table 'teams' already exists")

    # Step 3: Add missing columns to users table
    users_cols_added = 0
    if not column_exists(engine, "users", "branch_id"):
        add_column_if_missing(engine, "users", "branch_id", "INTEGER", default_value="NULL")
        logger.info("✓ Added column 'users.branch_id'")
        users_cols_added += 1
    else:
        logger.info("✓ Column 'users.branch_id' already exists")

    if not column_exists(engine, "users", "team_id"):
        add_column_if_missing(engine, "users", "team_id", "INTEGER", default_value="NULL")
        logger.info("✓ Added column 'users.team_id'")
        users_cols_added += 1
    else:
        logger.info("✓ Column 'users.team_id' already exists")

    # Step 4: Add missing columns to tasks table
    tasks_cols_added = 0
    if not column_exists(engine, "tasks", "branch_id"):
        add_column_if_missing(engine, "tasks", "branch_id", "INTEGER", default_value="NULL")
        logger.info("✓ Added column 'tasks.branch_id'")
        tasks_cols_added += 1
    else:
        logger.info("✓ Column 'tasks.branch_id' already exists")

    if not column_exists(engine, "tasks", "team_id"):
        add_column_if_missing(engine, "tasks", "team_id", "INTEGER", default_value="NULL")
        logger.info("✓ Added column 'tasks.team_id'")
        tasks_cols_added += 1
    else:
        logger.info("✓ Column 'tasks.team_id' already exists")

    if not column_exists(engine, "tasks", "title"):
        add_column_if_missing(engine, "tasks", "title", "VARCHAR(255)", default_value="NULL")
        logger.info("✓ Added column 'tasks.title'")
        tasks_cols_added += 1
    else:
        logger.info("✓ Column 'tasks.title' already exists")

    if not column_exists(engine, "tasks", "start_time"):
        add_column_if_missing(engine, "tasks", "start_time", "DATETIME", default_value="NULL")
        logger.info("✓ Added column 'tasks.start_time'")
        tasks_cols_added += 1
    else:
        logger.info("✓ Column 'tasks.start_time' already exists")

    if not column_exists(engine, "tasks", "end_time"):
        add_column_if_missing(engine, "tasks", "end_time", "DATETIME", default_value="NULL")
        logger.info("✓ Added column 'tasks.end_time'")
        tasks_cols_added += 1
    else:
        logger.info("✓ Column 'tasks.end_time' already exists")

    if not column_exists(engine, "tasks", "actual_time_taken_seconds"):
        add_column_if_missing(engine, "tasks", "actual_time_taken_seconds", "INTEGER", default_value="0")
        logger.info("✓ Added column 'tasks.actual_time_taken_seconds'")
        tasks_cols_added += 1
    else:
        logger.info("✓ Column 'tasks.actual_time_taken_seconds' already exists")

    if not column_exists(engine, "tasks", "completed_at"):
        add_column_if_missing(engine, "tasks", "completed_at", "DATETIME", default_value="NULL")
        logger.info("✓ Added column 'tasks.completed_at'")
        tasks_cols_added += 1
    else:
        logger.info("✓ Column 'tasks.completed_at' already exists")

    # Step 5: Seed default branches
    try:
        with engine.connect() as conn:
            default_branches = ['Delhi', 'Haridwar', 'Hyderabad']
            for branch_name in default_branches:
                result = conn.execute(
                    text("SELECT id FROM branches WHERE name = :name"),
                    {"name": branch_name}
                )
                if not result.fetchone():
                    conn.execute(
                        text("INSERT INTO branches (name, is_active, created_at, updated_at) VALUES (:name, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"),
                        {"name": branch_name}
                    )
                    logger.info(f"✓ Created default branch '{branch_name}'")
                else:
                    logger.info(f"✓ Default branch '{branch_name}' already exists")
            conn.commit()
    except Exception as e:
        logger.error(f"✗ Error seeding branches: {str(e)}")
        raise

    logger.info("=" * 80)
    logger.info("PHASE 1 DATABASE FOUNDATION MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")


def migration_phase_7_team_lead_task_assignment_columns(engine):
    """Phase 7: Team Lead Task Assignment - Add task_type and task_date columns

    Adds task_type and task_date columns for task assignment feature.
    Allows Team Lead to assign repeatable and custom tasks with dates.
    Idempotent and safe to run multiple times.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 7 TEAM LEAD TASK ASSIGNMENT MIGRATION")
    logger.info("=" * 80)

    if not table_exists(engine, "tasks"):
        logger.info("✓ Tasks table doesn't exist yet, skipping task_type/task_date columns")
        logger.info("=" * 80)
        logger.info("PHASE 7 TEAM LEAD TASK ASSIGNMENT MIGRATION COMPLETED")
        logger.info("=" * 80)
        logger.info("")
        return

    # Add task_type column if missing
    if not column_exists(engine, "tasks", "task_type"):
        try:
            add_column_if_missing(engine, "tasks", "task_type", "VARCHAR(50)", default_value="'CUSTOM'")
            logger.info("✓ Added column 'tasks.task_type'")
        except Exception as e:
            logger.error(f"✗ Error adding task_type column: {str(e)}")
            raise
    else:
        logger.info("✓ Column 'tasks.task_type' already exists")

    # Add task_date column if missing
    if not column_exists(engine, "tasks", "task_date"):
        try:
            add_column_if_missing(engine, "tasks", "task_date", "DATE")
            logger.info("✓ Added column 'tasks.task_date'")
        except Exception as e:
            logger.error(f"✗ Error adding task_date column: {str(e)}")
            raise
    else:
        logger.info("✓ Column 'tasks.task_date' already exists")

    logger.info("=" * 80)
    logger.info("PHASE 7 TEAM LEAD TASK ASSIGNMENT MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")


def migration_phase_2_role_system_upgrade(engine):
    """Phase 2: User Role System Upgrade - Normalize Role Values

    Standardizes role values from old format to new BRD format.
    Uses raw SQL to avoid SQLAlchemy enum validation crashes.

    Role Mappings (case-insensitive normalization):
    - admin, ADMIN, Admin -> Admin
    - employee, EMPLOYEE, Employee -> Employee
    - branch manager, BRANCH_MANAGER, Branch Manager -> Branch Manager
    - team lead, TEAM_LEAD, Team Lead -> Team Lead
    - manager, Manager -> Employee (fallback)
    - null, empty string -> Employee (fallback)

    This migration is idempotent and safe to run multiple times.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 2 ROLE SYSTEM UPGRADE MIGRATION - Role Normalization")
    logger.info("=" * 80)

    if not table_exists(engine, "users"):
        logger.info("✓ Users table doesn't exist yet, skipping role normalization")
        logger.info("=" * 80)
        logger.info("PHASE 2 ROLE SYSTEM UPGRADE MIGRATION COMPLETED")
        logger.info("=" * 80)
        logger.info("")
        return

    # Normalize role values in users table using raw SQL
    # NOTE: SQLAlchemy with native_enum=False stores enum NAMES (ADMIN, EMPLOYEE, etc),
    # not display values. So we normalize to uppercase names.
    try:
        with engine.begin() as conn:
            # Step 1: Check current role values before normalization
            try:
                result = conn.execute(text("SELECT DISTINCT role FROM users WHERE role IS NOT NULL"))
                current_roles = sorted({row[0] for row in result if row[0]})
                logger.info(f"✓ Role normalization migration started")
                logger.info(f"  Current role values in DB: {current_roles}")
            except Exception as e:
                logger.warning(f"  Could not read current roles: {str(e)}")
                current_roles = []

            # Step 2: Normalize all role variations to SQLAlchemy enum NAMES
            # SQLAlchemy with native_enum=False stores: ADMIN, BRANCH_MANAGER, TEAM_LEAD, EMPLOYEE
            # Maps: (old_value, new_value, description)
            normalizations = [
                # Admin role variations -> ADMIN (enum name)
                ("admin", "ADMIN", "admin -> ADMIN"),
                ("Admin", "ADMIN", "Admin -> ADMIN"),
                ("ADMIN", "ADMIN", "ADMIN (already correct)"),

                # Employee role variations -> EMPLOYEE (enum name)
                ("employee", "EMPLOYEE", "employee -> EMPLOYEE"),
                ("Employee", "EMPLOYEE", "Employee -> EMPLOYEE"),
                ("EMPLOYEE", "EMPLOYEE", "EMPLOYEE (already correct)"),

                # Branch Manager role variations -> BRANCH_MANAGER (enum name)
                ("branch manager", "BRANCH_MANAGER", "branch manager -> BRANCH_MANAGER"),
                ("branch_manager", "BRANCH_MANAGER", "branch_manager -> BRANCH_MANAGER"),
                ("Branch Manager", "BRANCH_MANAGER", "Branch Manager -> BRANCH_MANAGER"),
                ("BRANCH_MANAGER", "BRANCH_MANAGER", "BRANCH_MANAGER (already correct)"),

                # Team Lead role variations -> TEAM_LEAD (enum name)
                ("team lead", "TEAM_LEAD", "team lead -> TEAM_LEAD"),
                ("team_lead", "TEAM_LEAD", "team_lead -> TEAM_LEAD"),
                ("Team Lead", "TEAM_LEAD", "Team Lead -> TEAM_LEAD"),
                ("TEAM_LEAD", "TEAM_LEAD", "TEAM_LEAD (already correct)"),

                # Manager -> EMPLOYEE (fallback)
                ("manager", "EMPLOYEE", "manager -> EMPLOYEE (legacy)"),
                ("Manager", "EMPLOYEE", "Manager -> EMPLOYEE (legacy)"),
            ]

            updated_count = 0
            for old_val, new_val, desc in normalizations:
                try:
                    # Use raw UPDATE statement with proper SQL escaping
                    result = conn.execute(
                        text(f"UPDATE users SET role = :new_val WHERE role = :old_val"),
                        {"old_val": old_val, "new_val": new_val}
                    )
                    affected = result.rowcount if hasattr(result, 'rowcount') else 0
                    if affected > 0:
                        logger.info(f"  ✓ {desc}: Updated {affected} users")
                        updated_count += affected
                except Exception as e:
                    logger.debug(f"  {desc} skipped (value not found): {str(e)}")

            # Step 3: Handle NULL and empty string roles -> EMPLOYEE
            try:
                result = conn.execute(
                    text("UPDATE users SET role = :emp_val WHERE role IS NULL OR role = ''"),
                    {"emp_val": "EMPLOYEE"}
                )
                affected = result.rowcount if hasattr(result, 'rowcount') else 0
                if affected > 0:
                    logger.info(f"  ✓ NULL/empty role -> EMPLOYEE: Updated {affected} users")
                    updated_count += affected
            except Exception as e:
                logger.debug(f"  NULL role normalization skipped: {str(e)}")

            # Step 4: Final verification - all roles should now be valid enum NAMES
            try:
                result = conn.execute(text("SELECT DISTINCT role FROM users WHERE role IS NOT NULL ORDER BY role"))
                final_roles = sorted({row[0] for row in result if row[0]})
                valid_roles = {"ADMIN", "EMPLOYEE", "BRANCH_MANAGER", "TEAM_LEAD"}
                invalid_roles = set(final_roles) - valid_roles

                if invalid_roles:
                    logger.warning(f"  ⚠ Invalid roles still exist: {invalid_roles}")
                    # Try to fix remaining invalid roles to EMPLOYEE as fallback
                    for invalid in invalid_roles:
                        try:
                            result = conn.execute(
                                text(f"UPDATE users SET role = :emp_val WHERE role = :old_val"),
                                {"old_val": invalid, "emp_val": "EMPLOYEE"}
                            )
                            affected = result.rowcount if hasattr(result, 'rowcount') else 0
                            if affected > 0:
                                logger.info(f"  ✓ Fixed invalid role '{invalid}' -> EMPLOYEE: {affected} users")
                        except Exception as e:
                            logger.error(f"  ✗ Could not fix invalid role '{invalid}': {str(e)}")

                logger.info(f"  ✓ Final role values: {final_roles}")
            except Exception as e:
                logger.warning(f"  Could not read final roles: {str(e)}")

            logger.info(f"  ✓ Total users updated: {updated_count}")

    except Exception as e:
        logger.error(f"✗ Error normalizing roles: {str(e)}")
        logger.warning(f"  Continuing despite normalization issue...")

    logger.info("=" * 80)
    logger.info("PHASE 2 ROLE SYSTEM UPGRADE MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")


def migration_phase_4_task_archive_columns(engine):
    """Phase 4: Task Archive System - Add is_archived and archived_at columns

    Adds columns to support the task archive retention cycle:
    - is_archived: Boolean flag, default False
    - archived_at: DateTime of archival, nullable

    Allows soft-delete of old tasks without losing data.
    Idempotent and safe to run multiple times.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 4 TASK ARCHIVE COLUMNS MIGRATION")
    logger.info("=" * 80)

    if not table_exists(engine, "tasks"):
        logger.info("✓ Tasks table doesn't exist yet, skipping archive columns")
        logger.info("=" * 80)
        logger.info("PHASE 4 TASK ARCHIVE COLUMNS MIGRATION COMPLETED")
        logger.info("=" * 80)
        logger.info("")
        return

    # Add is_archived column if missing
    if not column_exists(engine, "tasks", "is_archived"):
        try:
            add_column_if_missing(engine, "tasks", "is_archived", "BOOLEAN", default_value="0")
            logger.info("✓ Added column 'tasks.is_archived'")
        except Exception as e:
            logger.error(f"✗ Error adding is_archived column: {str(e)}")
            raise
    else:
        logger.info("✓ Column 'tasks.is_archived' already exists")

    # Add archived_at column if missing
    if not column_exists(engine, "tasks", "archived_at"):
        try:
            add_column_if_missing(engine, "tasks", "archived_at", "DATETIME")
            logger.info("✓ Added column 'tasks.archived_at'")
        except Exception as e:
            logger.error(f"✗ Error adding archived_at column: {str(e)}")
            raise
    else:
        logger.info("✓ Column 'tasks.archived_at' already exists")

    logger.info("=" * 80)
    logger.info("PHASE 4 TASK ARCHIVE COLUMNS MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")


def migration_phase_5_user_soft_delete_columns(engine):
    """Phase 5: User Soft Delete - Add is_deleted, deleted_at, and deleted_by_id columns

    Adds columns to support soft-delete for users:
    - is_deleted: Boolean flag, default False
    - deleted_at: DateTime of deletion, nullable
    - deleted_by_id: ID of user who deleted this user, nullable

    Allows Branch Manager to soft-delete employees without losing audit trail.
    Idempotent and safe to run multiple times.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 5 USER SOFT DELETE COLUMNS MIGRATION")
    logger.info("=" * 80)

    if not table_exists(engine, "users"):
        logger.info("✓ Users table doesn't exist yet, skipping soft delete columns")
        logger.info("=" * 80)
        logger.info("PHASE 5 USER SOFT DELETE COLUMNS MIGRATION COMPLETED")
        logger.info("=" * 80)
        logger.info("")
        return

    # Add is_deleted column if missing
    if not column_exists(engine, "users", "is_deleted"):
        try:
            add_column_if_missing(engine, "users", "is_deleted", "BOOLEAN", default_value="0")
            logger.info("✓ Added column 'users.is_deleted'")
        except Exception as e:
            logger.error(f"✗ Error adding is_deleted column: {str(e)}")
            raise
    else:
        logger.info("✓ Column 'users.is_deleted' already exists")

    # Add deleted_at column if missing
    if not column_exists(engine, "users", "deleted_at"):
        try:
            add_column_if_missing(engine, "users", "deleted_at", "DATETIME")
            logger.info("✓ Added column 'users.deleted_at'")
        except Exception as e:
            logger.error(f"✗ Error adding deleted_at column: {str(e)}")
            raise
    else:
        logger.info("✓ Column 'users.deleted_at' already exists")

    # Add deleted_by_id column if missing
    if not column_exists(engine, "users", "deleted_by_id"):
        try:
            add_column_if_missing(engine, "users", "deleted_by_id", "INTEGER")
            logger.info("✓ Added column 'users.deleted_by_id'")
        except Exception as e:
            logger.error(f"✗ Error adding deleted_by_id column: {str(e)}")
            raise
    else:
        logger.info("✓ Column 'users.deleted_by_id' already exists")

    logger.info("=" * 80)
    logger.info("PHASE 5 USER SOFT DELETE COLUMNS MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")


def migration_phase_6_user_hr_admin_column(engine):
    """Phase 6: HR Admin Permission - Add is_hr_admin column

    Adds column to support HR admin-equivalent access:
    - is_hr_admin: Boolean flag, default False

    Allows Admin to grant Admin-level permissions to HR users.
    Idempotent and safe to run multiple times.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 6 USER HR ADMIN COLUMN MIGRATION")
    logger.info("=" * 80)

    if not table_exists(engine, "users"):
        logger.info("✓ Users table doesn't exist yet, skipping HR admin column")
        logger.info("=" * 80)
        logger.info("PHASE 6 USER HR ADMIN COLUMN MIGRATION COMPLETED")
        logger.info("=" * 80)
        logger.info("")
        return

    # Add is_hr_admin column if missing
    if not column_exists(engine, "users", "is_hr_admin"):
        try:
            add_column_if_missing(engine, "users", "is_hr_admin", "BOOLEAN", default_value="0")
            logger.info("✓ Added column 'users.is_hr_admin'")
        except Exception as e:
            logger.error(f"✗ Error adding is_hr_admin column: {str(e)}")
            raise
    else:
        logger.info("✓ Column 'users.is_hr_admin' already exists")

    logger.info("=" * 80)
    logger.info("PHASE 6 USER HR ADMIN COLUMN MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")


def migration_phase_8_task_completion_remark_column(engine):
    """Phase 8: Employee completion remarks for tasks.

    Adds a nullable text column used when an assigned employee completes a task.
    The remark explains whether the work was smooth or what problem they faced.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 8 TASK COMPLETION REMARK COLUMN MIGRATION")
    logger.info("=" * 80)

    if not table_exists(engine, "tasks"):
        logger.info("Tasks table doesn't exist yet, skipping completion_remark column")
        logger.info("=" * 80)
        logger.info("PHASE 8 TASK COMPLETION REMARK COLUMN MIGRATION COMPLETED")
        logger.info("=" * 80)
        logger.info("")
        return

    add_column_if_missing(engine, "tasks", "completion_remark", "TEXT")

    logger.info("=" * 80)
    logger.info("PHASE 8 TASK COMPLETION REMARK COLUMN MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")


# ============================================================================
# MIGRATION REGISTRY
# ============================================================================

MIGRATIONS: List[Migration] = [
    Migration(
        name="001_add_time_tracking_columns",
        description="Add time tracking columns to tasks table",
        migrate_func=migration_001_add_time_tracking_columns
    ),
    Migration(
        name="002_create_task_state_history_table",
        description="Create task_state_history table",
        migrate_func=migration_002_create_task_state_history_table
    ),
    Migration(
        name="003_create_attendance_records_table",
        description="Create attendance_records table for Attendance Phase 1",
        migrate_func=migration_003_create_attendance_records_table
    ),
    Migration(
        name="phase_1_database_foundation",
        description="Phase 1: Role-Based Task Management System - Database Foundation",
        migrate_func=migration_phase_1_database_foundation
    ),
    Migration(
        name="phase_2_role_system_upgrade",
        description="Phase 2: User Role System Upgrade - Normalize Role Values",
        migrate_func=migration_phase_2_role_system_upgrade
    ),
    Migration(
        name="phase_7_team_lead_task_assignment_columns",
        description="Phase 7: Team Lead Task Assignment - Add task_type and task_date columns",
        migrate_func=migration_phase_7_team_lead_task_assignment_columns
    ),
    Migration(
        name="phase_4_task_archive_columns",
        description="Phase 4: Task Archive System - Add is_archived and archived_at columns",
        migrate_func=migration_phase_4_task_archive_columns
    ),
    Migration(
        name="phase_5_user_soft_delete_columns",
        description="Phase 5: User Soft Delete - Add is_deleted, deleted_at, and deleted_by_id columns",
        migrate_func=migration_phase_5_user_soft_delete_columns
    ),
    Migration(
        name="phase_6_user_hr_admin_column",
        description="Phase 6: User HR Admin Permission - Add is_hr_admin column",
        migrate_func=migration_phase_6_user_hr_admin_column
    ),
    Migration(
        name="phase_8_task_completion_remark_column",
        description="Phase 8: Task Completion Remark - Add completion_remark column",
        migrate_func=migration_phase_8_task_completion_remark_column
    ),
]


def run_migrations(engine) -> Dict:
    """Run all pending migrations automatically"""
    import time
    start_time = time.time()

    logger.info("=" * 80)
    logger.info("Starting database migrations")
    logger.info("=" * 80)

    executed = []
    skipped = []
    failed = []

    try:
        create_migration_history_table(engine)

        for migration in MIGRATIONS:
            try:
                if is_migration_executed(engine, migration.name):
                    logger.info(f"⊘ Migration '{migration.name}' already executed")
                    skipped.append(migration.name)
                    continue

                logger.info(f"→ Executing migration '{migration.name}'")
                migration.execute(engine)
                record_migration(engine, migration.name, migration.description)
                executed.append(migration.name)

            except Exception as e:
                logger.error(f"✗ Migration '{migration.name}' failed")
                failed.append({'name': migration.name, 'error': str(e)})
                continue

        elapsed_time = time.time() - start_time

        logger.info("=" * 80)
        logger.info(f"Migrations complete: {len(executed)} executed, {len(skipped)} skipped, {len(failed)} failed")
        logger.info(f"Time: {elapsed_time:.2f}s")
        logger.info("=" * 80)

        return {
            'success': len(failed) == 0,
            'executed': executed,
            'skipped': skipped,
            'failed': failed,
            'total_time': elapsed_time
        }

    except Exception as e:
        logger.error(f"Fatal migration error: {str(e)}")
        raise


def get_migration_status(engine) -> Dict:
    """Get migration status"""
    executed_migrations = []

    try:
        with engine.connect() as conn:
            result = conn.execute(
                text("SELECT migration_name, executed_at, status FROM migration_history ORDER BY executed_at")
            )
            for row in result:
                executed_migrations.append({
                    'name': row[0],
                    'executed_at': row[1],
                    'status': row[2]
                })
    except Exception:
        pass

    pending_migrations = [
        m.name for m in MIGRATIONS
        if m.name not in [e['name'] for e in executed_migrations]
    ]

    return {
        'executed': executed_migrations,
        'pending': pending_migrations,
        'total_migrations': len(MIGRATIONS)
    }


# ============================================================================
# SMART AUTO MIGRATION SCHEMA
# ============================================================================

class ColumnDefinition:
    """Represents a column definition for auto-migration"""

    def __init__(self, name: str, type_: str, default: Optional[str] = None, nullable: bool = True):
        self.name = name
        self.type_ = type_
        self.default = default
        self.nullable = nullable

    def to_sql(self) -> str:
        """Convert to SQL column definition for ALTER TABLE ADD COLUMN"""
        parts = [self.name, self.type_]

        if self.default is not None:
            parts.append(f"DEFAULT {self.default}")
        elif not self.nullable:
            parts.append("NOT NULL")
        else:
            parts.append("NULL")

        return " ".join(parts)


# ============================================================================
# DEFINE REQUIRED DATABASE SCHEMA
# ============================================================================

REQUIRED_SCHEMA = {
    "branches": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("name", "VARCHAR(100)", nullable=False),
        ColumnDefinition("code", "VARCHAR(50)"),
        ColumnDefinition("is_active", "BOOLEAN", default="1"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
    ],
    "teams": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("name", "VARCHAR(100)", nullable=False),
        ColumnDefinition("branch_id", "INTEGER"),
        ColumnDefinition("team_lead_id", "INTEGER"),
        ColumnDefinition("is_active", "BOOLEAN", default="1"),
        ColumnDefinition("is_deleted", "BOOLEAN", default="0"),
        ColumnDefinition("deleted_at", "DATETIME"),
        ColumnDefinition("deleted_by_id", "INTEGER"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
    ],
    "users": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("full_name", "VARCHAR(255)", nullable=False),
        ColumnDefinition("email", "VARCHAR(255)", nullable=False),
        ColumnDefinition("hashed_password", "VARCHAR(255)", nullable=False),
        ColumnDefinition("role", "VARCHAR(50)", default="'Employee'"),
        ColumnDefinition("status", "VARCHAR(50)", default="'Pending Verification'"),
        ColumnDefinition("email_verified", "BOOLEAN", default="0"),
        ColumnDefinition("team", "VARCHAR(100)"),
        ColumnDefinition("date_of_birth", "DATE"),
        ColumnDefinition("verification_token", "VARCHAR(255)"),
        ColumnDefinition("verification_token_expires_at", "DATETIME"),
        ColumnDefinition("is_hr", "BOOLEAN", default="0"),
        ColumnDefinition("branch_id", "INTEGER"),
        ColumnDefinition("team_id", "INTEGER"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
    ],
    "tasks": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("task_number", "VARCHAR(50)", nullable=False),
        ColumnDefinition("caller", "VARCHAR(255)", nullable=False),
        ColumnDefinition("created_by_id", "INTEGER"),
        ColumnDefinition("assigned_to", "VARCHAR(255)"),
        ColumnDefinition("assigned_to_id", "INTEGER"),
        ColumnDefinition("assignment_group", "VARCHAR(100)", nullable=False),
        ColumnDefinition("short_description", "VARCHAR(500)", nullable=False),
        ColumnDefinition("description", "TEXT", nullable=False),
        ColumnDefinition("category", "VARCHAR(100)", nullable=False),
        ColumnDefinition("subcategory", "VARCHAR(100)", nullable=False),
        ColumnDefinition("impact", "VARCHAR(50)", default="'Medium'"),
        ColumnDefinition("urgency", "VARCHAR(50)", default="'Medium'"),
        ColumnDefinition("priority", "VARCHAR(50)", default="'P3'"),
        ColumnDefinition("state", "VARCHAR(50)", default="'New'", nullable=False),
        ColumnDefinition("resolution_notes", "TEXT"),
        ColumnDefinition("resolved_by_id", "INTEGER"),
        ColumnDefinition("resolved_at", "DATETIME"),
        ColumnDefinition("closed_by_id", "INTEGER"),
        ColumnDefinition("closed_at", "DATETIME"),
        ColumnDefinition("cancelled_by_id", "INTEGER"),
        ColumnDefinition("cancelled_at", "DATETIME"),
        ColumnDefinition("reopened_by_id", "INTEGER"),
        ColumnDefinition("reopened_at", "DATETIME"),
        ColumnDefinition("branch_id", "INTEGER"),
        ColumnDefinition("team_id", "INTEGER"),
        ColumnDefinition("title", "VARCHAR(255)"),
        ColumnDefinition("task_type", "VARCHAR(50)", default="'CUSTOM'"),
        ColumnDefinition("task_date", "DATE"),
        ColumnDefinition("start_time", "DATETIME"),
        ColumnDefinition("end_time", "DATETIME"),
        ColumnDefinition("actual_time_taken_seconds", "INTEGER", default="0"),
        ColumnDefinition("completed_at", "DATETIME"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
        ColumnDefinition("work_time_seconds", "INTEGER", default="0"),
        ColumnDefinition("hold_time_seconds", "INTEGER", default="0"),
        ColumnDefinition("reopen_count", "INTEGER", default="0"),
        ColumnDefinition("work_started_at", "DATETIME"),
        ColumnDefinition("hold_started_at", "DATETIME"),
    ],
    "task_state_history": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("task_id", "INTEGER", nullable=False),
        ColumnDefinition("old_state", "VARCHAR(50)"),
        ColumnDefinition("new_state", "VARCHAR(50)", nullable=False),
        ColumnDefinition("changed_by_id", "INTEGER"),
        ColumnDefinition("changed_at", "DATETIME", nullable=False),
        ColumnDefinition("remarks", "TEXT"),
    ],
    "employee_repeatable_tasks": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("name", "VARCHAR(255)", nullable=False),
        ColumnDefinition("description", "TEXT"),
        ColumnDefinition("assigned_to_id", "INTEGER", nullable=False),
        ColumnDefinition("created_by_id", "INTEGER"),
        ColumnDefinition("branch_id", "INTEGER"),
        ColumnDefinition("team_id", "INTEGER"),
        ColumnDefinition("is_active", "BOOLEAN", default="1"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
    ],
    "attendance_records": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("user_id", "INTEGER", nullable=False),
        ColumnDefinition("date", "DATE", nullable=False),
        ColumnDefinition("check_in_time", "DATETIME"),
        ColumnDefinition("check_out_time", "DATETIME"),
        ColumnDefinition("total_work_seconds", "INTEGER", default="0"),
        ColumnDefinition("work_mode", "VARCHAR(50)", default="'OFFICE'"),
        ColumnDefinition("status", "VARCHAR(50)", default="'PRESENT'"),
        ColumnDefinition("wfh_reason", "TEXT"),
        ColumnDefinition("admin_remark", "TEXT"),
        ColumnDefinition("approved_by_id", "INTEGER"),
        ColumnDefinition("approved_at", "DATETIME"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
    ],
    "attendance_requests": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("user_id", "INTEGER", nullable=False),
        ColumnDefinition("request_type", "VARCHAR(50)", nullable=False),
        ColumnDefinition("request_date", "DATE", nullable=False),
        ColumnDefinition("reason", "TEXT", nullable=False),
        ColumnDefinition("other_request_text", "TEXT"),
        ColumnDefinition("status", "VARCHAR(50)", default="'PENDING'"),
        ColumnDefinition("reviewed_by_id", "INTEGER"),
        ColumnDefinition("reviewed_at", "DATETIME"),
        ColumnDefinition("admin_remark", "TEXT"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
    ],
    "notifications": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("user_id", "INTEGER", nullable=False),
        ColumnDefinition("title", "VARCHAR(255)", nullable=False),
        ColumnDefinition("message", "TEXT", nullable=False),
        ColumnDefinition("notification_type", "VARCHAR(100)", nullable=False),
        ColumnDefinition("reference_type", "VARCHAR(100)"),
        ColumnDefinition("reference_id", "INTEGER"),
        ColumnDefinition("is_read", "BOOLEAN", default="0"),
        ColumnDefinition("date_key", "VARCHAR(50)"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("read_at", "DATETIME"),
    ],
    "email_logs": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("user_id", "INTEGER"),
        ColumnDefinition("email_to", "VARCHAR(255)", nullable=False),
        ColumnDefinition("subject", "VARCHAR(255)", nullable=False),
        ColumnDefinition("template_type", "VARCHAR(100)", nullable=False),
        ColumnDefinition("reference_type", "VARCHAR(100)"),
        ColumnDefinition("reference_id", "INTEGER"),
        ColumnDefinition("status", "VARCHAR(50)", default="'PENDING'"),
        ColumnDefinition("sent_at", "DATETIME"),
        ColumnDefinition("error_message", "TEXT"),
        ColumnDefinition("date_key", "VARCHAR(50)"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
    ],
    "task_comments": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("task_id", "INTEGER", nullable=False),
        ColumnDefinition("user_id", "INTEGER", nullable=False),
        ColumnDefinition("comment_text", "TEXT", nullable=False),
        ColumnDefinition("is_deleted", "BOOLEAN", default="0"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME"),
        ColumnDefinition("deleted_at", "DATETIME"),
        ColumnDefinition("deleted_by_id", "INTEGER"),
    ],
    "task_attachments": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("task_id", "INTEGER", nullable=False),
        ColumnDefinition("uploaded_by_id", "INTEGER", nullable=False),
        ColumnDefinition("original_filename", "VARCHAR(255)", nullable=False),
        ColumnDefinition("stored_filename", "VARCHAR(255)", nullable=False),
        ColumnDefinition("file_path", "VARCHAR(1000)", nullable=False),
        ColumnDefinition("file_size", "INTEGER", nullable=False),
        ColumnDefinition("content_type", "VARCHAR(255)", nullable=False),
        ColumnDefinition("is_deleted", "BOOLEAN", default="0"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("deleted_at", "DATETIME"),
        ColumnDefinition("deleted_by_id", "INTEGER"),
    ],
    "daily_work_types": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("name", "VARCHAR(150)", nullable=False),
        ColumnDefinition("description", "TEXT"),
        ColumnDefinition("default_team", "VARCHAR(100)"),
        ColumnDefinition("unit_label", "VARCHAR(50)"),
        ColumnDefinition("is_active", "BOOLEAN", default="1"),
        ColumnDefinition("created_by_id", "INTEGER"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME"),
    ],
    "daily_work_entries": [
        ColumnDefinition("id", "INTEGER", nullable=False),
        ColumnDefinition("work_date", "DATE", nullable=False),
        ColumnDefinition("employee_id", "INTEGER", nullable=False),
        ColumnDefinition("team", "VARCHAR(100)"),
        ColumnDefinition("work_type_id", "INTEGER"),
        ColumnDefinition("work_type_name", "VARCHAR(150)"),
        ColumnDefinition("work_title", "VARCHAR(255)", nullable=False),
        ColumnDefinition("platform", "VARCHAR(100)"),
        ColumnDefinition("reference_no", "VARCHAR(150)"),
        ColumnDefinition("quantity", "INTEGER", default="0"),
        ColumnDefinition("status", "VARCHAR(50)", default="'PENDING'"),
        ColumnDefinition("priority", "VARCHAR(50)"),
        ColumnDefinition("assigned_by_id", "INTEGER"),
        ColumnDefinition("is_self_entry", "BOOLEAN", default="1"),
        ColumnDefinition("start_time", "DATETIME"),
        ColumnDefinition("end_time", "DATETIME"),
        ColumnDefinition("time_spent_seconds", "INTEGER", default="0"),
        ColumnDefinition("remarks", "TEXT"),
        ColumnDefinition("admin_remark", "TEXT"),
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME"),
        ColumnDefinition("completed_at", "DATETIME"),
        ColumnDefinition("cancelled_at", "DATETIME"),
    ],
}


def auto_migrate_schema(engine) -> Dict:
    """
    Smart auto-migration: checks and upgrades database schema automatically.

    Process:
    1. Check each required table
    2. If missing: create it (or log warning for system tables)
    3. If exists: check each required column
    4. If column missing: add it with appropriate defaults
    5. Never delete data or recreate tables

    Safe to run unlimited times - completely idempotent.

    Returns:
        Dict with migration summary:
        {
            'success': bool,
            'tables_checked': int,
            'tables_created': int,
            'columns_added': int,
            'columns_existing': int,
            'errors': [list of errors]
        }
    """
    import time
    start_time = time.time()

    logger.info("")
    logger.info("=" * 50)
    logger.info("DATABASE AUTO MIGRATION")
    logger.info("=" * 50)

    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    existing_columns_map = {}

    # Build map of existing columns for all tables
    for table_name in existing_tables:
        existing_columns_map[table_name] = {
            col['name'] for col in inspector.get_columns(table_name)
        }

    tables_checked = 0
    tables_created = 0
    columns_added = 0
    columns_existing = 0
    errors = []

    # Process each required table
    for table_name, required_columns in REQUIRED_SCHEMA.items():
        tables_checked += 1

        # Check if table exists
        if table_name not in existing_tables:
            logger.warning(f"! Table '{table_name}' not found (will be created by SQLAlchemy)")
            tables_created += 1
            continue

        logger.info(f"✓ Table '{table_name}' exists")

        # Get existing columns for this table
        existing_cols = existing_columns_map.get(table_name, set())

        # Check and add missing columns
        for col_def in required_columns:
            if col_def.name in existing_cols:
                logger.info(f"  ✓ Column '{col_def.name}' already exists")
                columns_existing += 1
            else:
                try:
                    # Add the missing column
                    sql = f"ALTER TABLE {table_name} ADD COLUMN {col_def.to_sql()}"
                    with engine.connect() as conn:
                        conn.execute(text(sql))
                        conn.commit()
                    logger.info(f"  ✓ Column '{col_def.name}' added")
                    columns_added += 1
                except Exception as e:
                    error_msg = f"Failed to add column '{col_def.name}' to '{table_name}': {str(e)}"
                    logger.error(f"  ✗ {error_msg}")
                    errors.append(error_msg)

    elapsed_time = time.time() - start_time

    logger.info("")
    logger.info("=" * 50)
    logger.info(f"MIGRATION SUMMARY")
    logger.info("=" * 50)
    logger.info(f"Tables checked: {tables_checked}")
    logger.info(f"Tables created: {tables_created}")
    logger.info(f"Columns added: {columns_added}")
    logger.info(f"Columns existing: {columns_existing}")
    logger.info(f"Errors: {len(errors)}")
    logger.info(f"Time: {elapsed_time:.2f}s")
    logger.info("=" * 50)
    logger.info("")

    return {
        'success': len(errors) == 0,
        'tables_checked': tables_checked,
        'tables_created': tables_created,
        'columns_added': columns_added,
        'columns_existing': columns_existing,
        'errors': errors,
        'total_time': elapsed_time
    }

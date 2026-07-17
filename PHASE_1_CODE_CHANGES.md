# PHASE 1: Complete Code Changes

## File 1: backend/app/models.py

### Change 1: Import ForeignKey
**Line 1 (OLD):**
```python
from sqlalchemy import Column, Integer, String, DateTime, Enum, Boolean, Date
```

**Line 1 (NEW):**
```python
from sqlalchemy import Column, Integer, String, DateTime, Enum, Boolean, Date, ForeignKey
```

### Change 2: Add New Roles to UserRole Enum
**Lines 8-10 (OLD):**
```python
class UserRole(str, enum.Enum):
    ADMIN = "Admin"
    EMPLOYEE = "Employee"
```

**Lines 8-12 (NEW):**
```python
class UserRole(str, enum.Enum):
    ADMIN = "Admin"
    BRANCH_MANAGER = "Branch Manager"
    TEAM_LEAD = "Team Lead"
    EMPLOYEE = "Employee"
```

### Change 3: Add Branch Model (NEW)
**After PriorityLevel enum, before User model:**
```python
class Branch(Base):
    __tablename__ = "branches"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False, index=True)
    code = Column(String(50), unique=True, nullable=True, index=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<Branch(name={self.name}, code={self.code}, is_active={self.is_active})>"
```

### Change 4: Add Team Model (NEW)
**After Branch model, before User model:**
```python
class Team(Base):
    __tablename__ = "teams"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    team_lead_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<Team(name={self.name}, branch_id={self.branch_id}, team_lead_id={self.team_lead_id})>"
```

### Change 5: Update User Model
**Lines 85-101 (OLD):**
```python
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(Enum(UserRole), default=UserRole.EMPLOYEE, nullable=False)
    status = Column(Enum(UserStatus), default=UserStatus.PENDING_VERIFICATION, nullable=False)
    email_verified = Column(Boolean, default=False, nullable=False)
    team = Column(String, nullable=True)
    date_of_birth = Column(Date, nullable=True)
    verification_token = Column(String, nullable=True, index=True)
    verification_token_expires_at = Column(DateTime, nullable=True)
    is_hr = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<User(email={self.email}, role={self.role}, team={self.team}, status={self.status})>"
```

**Lines 85-105 (NEW):**
```python
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(Enum(UserRole), default=UserRole.EMPLOYEE, nullable=False)
    status = Column(Enum(UserStatus), default=UserStatus.PENDING_VERIFICATION, nullable=False)
    email_verified = Column(Boolean, default=False, nullable=False)
    team = Column(String, nullable=True)
    date_of_birth = Column(Date, nullable=True)
    verification_token = Column(String, nullable=True, index=True)
    verification_token_expires_at = Column(DateTime, nullable=True)
    is_hr = Column(Boolean, default=False, nullable=False)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=True, index=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<User(email={self.email}, role={self.role}, team={self.team}, branch_id={self.branch_id}, team_id={self.team_id}, status={self.status})>"
```

**Changes:**
- Added `branch_id` column (foreign key to branches)
- Added `team_id` column (foreign key to teams)
- Updated __repr__ to show branch_id and team_id

### Change 6: Update Task Model
**Lines 120-145 (OLD):**
```python
class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    task_number = Column(String, unique=True, index=True, nullable=False)
    caller = Column(String, nullable=False)
    created_by_id = Column(Integer, nullable=True, index=True)
    assigned_to = Column(String, nullable=True)
    assigned_to_id = Column(Integer, nullable=True, index=True)
    assignment_group = Column(String, nullable=False)
    short_description = Column(String, nullable=False)
    description = Column(String, nullable=False)
    category = Column(String, nullable=False)
    subcategory = Column(String, nullable=False)
    impact = Column(Enum(ImpactLevel), default=ImpactLevel.MEDIUM, nullable=False)
    urgency = Column(Enum(UrgencyLevel), default=UrgencyLevel.MEDIUM, nullable=False)
    priority = Column(Enum(PriorityLevel), default=PriorityLevel.P3, nullable=False)
    state = Column(Enum(TaskState), default=TaskState.NEW, nullable=False)
    resolution_notes = Column(String, nullable=True)
    resolved_by_id = Column(Integer, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    closed_by_id = Column(Integer, nullable=True)
    closed_at = Column(DateTime, nullable=True)
    cancelled_by_id = Column(Integer, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)
    reopened_by_id = Column(Integer, nullable=True)
    reopened_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)
    work_time_seconds = Column(Integer, default=0, nullable=False)
    hold_time_seconds = Column(Integer, default=0, nullable=False)
    reopen_count = Column(Integer, default=0, nullable=False)
    work_started_at = Column(DateTime, nullable=True)
    hold_started_at = Column(DateTime, nullable=True)

    def __repr__(self):
        return f"<Task(task_number={self.task_number}, state={self.state})>"
```

**Lines 120-161 (NEW):**
```python
class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    task_number = Column(String, unique=True, index=True, nullable=False)
    caller = Column(String, nullable=False)
    created_by_id = Column(Integer, nullable=True, index=True)
    assigned_to = Column(String, nullable=True)
    assigned_to_id = Column(Integer, nullable=True, index=True)
    assignment_group = Column(String, nullable=False)
    short_description = Column(String, nullable=False)
    description = Column(String, nullable=False)
    category = Column(String, nullable=False)
    subcategory = Column(String, nullable=False)
    impact = Column(Enum(ImpactLevel), default=ImpactLevel.MEDIUM, nullable=False)
    urgency = Column(Enum(UrgencyLevel), default=UrgencyLevel.MEDIUM, nullable=False)
    priority = Column(Enum(PriorityLevel), default=PriorityLevel.P3, nullable=False)
    state = Column(Enum(TaskState), default=TaskState.NEW, nullable=False)
    resolution_notes = Column(String, nullable=True)
    resolved_by_id = Column(Integer, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    closed_by_id = Column(Integer, nullable=True)
    closed_at = Column(DateTime, nullable=True)
    cancelled_by_id = Column(Integer, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)
    reopened_by_id = Column(Integer, nullable=True)
    reopened_at = Column(DateTime, nullable=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=True, index=True)
    title = Column(String(255), nullable=True)
    start_time = Column(DateTime, nullable=True)
    end_time = Column(DateTime, nullable=True)
    actual_time_taken_seconds = Column(Integer, default=0, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)
    work_time_seconds = Column(Integer, default=0, nullable=False)
    hold_time_seconds = Column(Integer, default=0, nullable=False)
    reopen_count = Column(Integer, default=0, nullable=False)
    work_started_at = Column(DateTime, nullable=True)
    hold_started_at = Column(DateTime, nullable=True)

    def __repr__(self):
        return f"<Task(task_number={self.task_number}, state={self.state}, branch_id={self.branch_id}, team_id={self.team_id})>"
```

**Changes:**
- Added `branch_id` column (foreign key to branches)
- Added `team_id` column (foreign key to teams)
- Added `title` column for task title
- Added `start_time` column for when employee starts work
- Added `end_time` column for when employee finishes
- Added `actual_time_taken_seconds` column for computed duration
- Added `completed_at` column for task completion timestamp
- Updated __repr__ to show branch_id and team_id

---

## File 2: backend/app/migrations.py

### Change 1: Add Phase 1 Migration Function (NEW - after migration_003)
```python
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
                sql = """
                CREATE TABLE branches (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                sql = """
                CREATE TABLE teams (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    # (check branch_id, team_id - add if missing)
    # Step 4: Add missing columns to tasks table
    # (check branch_id, team_id, title, start_time, end_time, actual_time_taken_seconds, completed_at)
    # Step 5: Seed default branches
    # (insert Delhi, Haridwar, Hyderabad if not exist)

    # [Full implementation in actual file - see migrations.py]
    
    logger.info("=" * 80)
    logger.info("PHASE 1 DATABASE FOUNDATION MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")
```

### Change 2: Update MIGRATIONS Registry
**OLD (Line 234-250):**
```python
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
]
```

**NEW (Lines 234-254):**
```python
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
]
```

### Change 3: Update REQUIRED_SCHEMA (Add branches and teams, update users and tasks)

**OLD (Lines 367-417):**
```python
REQUIRED_SCHEMA = {
    "users": [
        # ... existing users schema
    ],
    "tasks": [
        # ... existing tasks schema
    ],
    # ... other tables
}
```

**NEW (Lines 367+ expanded):**
```python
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
        ColumnDefinition("created_at", "DATETIME", nullable=False),
        ColumnDefinition("updated_at", "DATETIME", nullable=False),
    ],
    "users": [
        # ... existing columns ...
        ColumnDefinition("branch_id", "INTEGER"),
        ColumnDefinition("team_id", "INTEGER"),
        # ... rest of users
    ],
    "tasks": [
        # ... existing columns ...
        ColumnDefinition("branch_id", "INTEGER"),
        ColumnDefinition("team_id", "INTEGER"),
        ColumnDefinition("title", "VARCHAR(255)"),
        ColumnDefinition("start_time", "DATETIME"),
        ColumnDefinition("end_time", "DATETIME"),
        ColumnDefinition("actual_time_taken_seconds", "INTEGER", default="0"),
        ColumnDefinition("completed_at", "DATETIME"),
        # ... rest of tasks
    ],
    # ... other tables
}
```

---

## Summary of Changes

| File | Type | Changes |
|------|------|---------|
| **models.py** | Model | Import ForeignKey |
| **models.py** | Enum | Add BRANCH_MANAGER, TEAM_LEAD roles |
| **models.py** | Model | Create Branch model (new table) |
| **models.py** | Model | Create Team model (new table) |
| **models.py** | Model | Update User with branch_id, team_id |
| **models.py** | Model | Update Task with branch_id, team_id, time fields |
| **migrations.py** | Function | Add migration_phase_1_database_foundation() |
| **migrations.py** | Registry | Add Phase 1 to MIGRATIONS list |
| **migrations.py** | Schema | Add branches, teams to REQUIRED_SCHEMA |
| **migrations.py** | Schema | Update users, tasks in REQUIRED_SCHEMA |

---

## Total Lines Added

- **models.py:** ~80 lines (Branch class + Team class + updates to User/Task)
- **migrations.py:** ~150 lines (Phase 1 migration function + schema updates)
- **Total:** ~230 lines of new code

## No Lines Deleted

- All existing code preserved
- All existing columns retained
- All existing functionality maintained
- Backward compatible changes only

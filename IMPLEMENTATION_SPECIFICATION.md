# Task Management System - Implementation Specification
## Four Controlled Changes Phase

**Document Date:** 2026-07-10  
**Target Timezone:** IST (Asia/Kolkata, UTC+5:30)  
**Project Root:** C:\Users\Lenovo\Desktop\Task Management\incident-management

---

## OVERVIEW

This specification details four controlled changes to the Task Management System backend (FastAPI + SQLAlchemy) and frontend (React). The changes address:

1. Current-day dashboard data filtering (role-based)
2. 15-day safe archive cycle for tasks (soft-delete)
3. Branch Manager employee/team lead deletion capability
4. HR admin-equivalent access levels

All changes are designed to be safe, idempotent, and reversible.

---

## CHANGE 1: CURRENT-DAY DASHBOARD DATA

### 1.1 Requirements Summary

- All role dashboards show only current-day task status
- Use IST (Asia/Kolkata) timezone for date calculation
- Fallback to `created_at` if `task_date` is null
- Empty results show "No tasks for today" not errors
- Exclude archived tasks from all dashboards

### 1.2 Database Changes

**No new columns needed for Change 1.**  
Use existing columns: `task_date`, `created_at`, `is_archived` (added in Change 2)

### 1.3 Backend Files to Modify

#### File: `backend/app/timezone_utils.py`

**Changes Needed:**

Add two new functions after line 166:

```python
def get_today_ist() -> date:
    """
    Get today's date in IST (Asia/Kolkata) timezone.
    
    Returns:
        date: Today's date in IST (YYYY-MM-DD format)
    
    Example:
        >>> today = get_today_ist()
        >>> str(today)
        '2026-07-10'
    """
    from datetime import datetime, timezone, timedelta
    ist = timezone(timedelta(hours=5, minutes=30))
    return datetime.now(ist).date()


def is_same_day_ist(check_date: Optional[date], reference_date: Optional[date] = None) -> bool:
    """
    Check if a date (or datetime) is the same day as reference_date in IST.
    
    Args:
        check_date: Date or datetime to check (naive or aware)
        reference_date: Reference date to compare (defaults to today in IST)
    
    Returns:
        bool: True if same day in IST
    
    Example:
        >>> task_date = date(2026, 7, 10)
        >>> is_same_day_ist(task_date)  # True if today is 2026-07-10 in IST
        True
    """
    if check_date is None:
        return False
    
    if isinstance(check_date, datetime):
        check_date = check_date.date()
    
    if reference_date is None:
        reference_date = get_today_ist()
    
    return check_date == reference_date
```

Update `__all__` export at line 159 to include:
```python
__all__ = [
    'get_utc_now',
    'get_today_utc',
    'get_today_ist',
    'is_same_day_ist',
    'ensure_utc',
    'normalize_to_naive_utc',
    'to_iso8601',
    'from_iso8601',
]
```

**Why:** Enables IST-based date filtering across the application.

#### File: `backend/app/routes/dashboard.py`

**Current State:** Lines 16-121 handle role-based dashboards.

**Changes Needed:**

Replace entire file with new implementation that:

1. Imports `get_today_ist()` from timezone_utils
2. Modifies each role's dashboard endpoint to:
   - Filter tasks by `task_date == today_ist OR (task_date IS NULL AND created_at.date() == today_ist)`
   - Exclude archived tasks: `is_archived != true`
   - Return "No tasks for today" as empty list (client-side handles display)
3. Supports both old-style (task_date null, uses created_at) and new-style tasks (task_date set)

**Pseudo-code for filtering logic:**

```python
from datetime import date
from sqlalchemy import or_

today_ist = get_today_ist()

# Base filter for all dashboards
today_tasks = db.query(Task).filter(
    or_(
        Task.task_date == today_ist,  # New-style: explicit task_date
        and_(
            Task.task_date == None,
            func.date(Task.created_at) == today_ist  # Old-style: fallback to created_at
        )
    ),
    Task.is_archived != True  # Exclude archived tasks
)

# Then apply role-specific filters (branch_id, team_id, assigned_to_id)
```

**Admin Dashboard (lines 24-33):**
- Filter: `today_tasks` (all branches/teams)
- Return: Count of all today's tasks by state
- API Response includes: `today_total_tasks`, `today_new`, `today_in_progress`, `today_closed`

**HR Dashboard (lines 24-33, after HR permission fix):**
- Same as Admin (all tasks across system)
- Will be enabled by Change 4 (is_hr_admin field)

**Branch Manager Dashboard (lines 35-55):**
- Filter: `today_tasks.filter(Task.branch_id == current_user.branch_id)`
- Return: Count of today's tasks in own branch by state
- API Response includes: `today_total_tasks`, `today_new`, `today_in_progress`, `today_closed`

**Team Lead Dashboard (lines 57-109):**
- Filter: `today_tasks.filter(Task.team_id == current_user.team_id)`
- Return: Count of today's tasks in own team by state
- API Response includes: `today_total_tasks`, `today_new`, `today_in_progress`, `today_closed`

**Employee Dashboard (lines 111-119):**
- Filter: `today_tasks.filter(Task.assigned_to_id == current_user.id)`
- Return: Count of today's tasks assigned to this employee by state
- API Response includes: `today_total_tasks`, `today_new`, `today_in_progress`, `today_closed`

**Error Handling:**
- Empty results return `[]` or `0` counts (NOT an error)
- Null/missing branch_id still raises 400 (user misconfiguration, not data issue)

**Why:** Implements role-based current-day filtering using IST timezone.

#### File: `backend/app/routes/tasks.py`

**Current State:** Task list endpoints exist (need to locate exact lines).

**Changes Needed:**

1. Identify all task list endpoints (e.g., `/api/tasks`, `/api/tasks/my-tasks`, etc.)
2. Add `exclude_archived` filter to all task queries:
   ```python
   .filter(Task.is_archived != True)  # or .filter(is_archived == False)
   ```
3. Same approach as dashboard: filter by `task_date` OR `created_at` if using current-day filtering

**Why:** Ensures archived tasks don't appear in task lists, My Tasks, or task details.

### 1.4 Frontend Files to Modify

#### File: `frontend/src/components/AdminDashboard.js`

**Current State:** Fetches `/api/dashboard/summary` and displays counts (lines 18-39).

**Changes Needed:**

1. Rename summary fields in component to expect: `today_total_tasks`, `today_new`, `today_in_progress`, `today_closed`
2. Update UI labels to say "Today's Tasks" instead of generic "Tasks"
3. Handle empty state: If `today_total_tasks === 0`, show "No tasks for today" message
4. No need to change fetch logic - just update display

**Why:** Displays current-day filtered data from backend.

#### Files: Similar changes for:
- `frontend/src/components/BranchManagerDashboard.js` (lines showing tasks)
- `frontend/src/components/TeamLeadDashboard.js` (lines showing tasks)
- `frontend/src/components/EmployeeDashboard.js` (lines showing tasks)

**Common Pattern:**
- Change labels to "Today's Tasks"
- Handle empty state with message
- Update field names to `today_*` prefix

#### File: `frontend/src/components/MyTasks.js`

**Changes Needed:**

1. Update task list display to exclude archived tasks (backend already filters)
2. If a task somehow appears with `is_archived: true`, don't show it
3. No UI changes needed if backend filtering works

**Why:** Ensures archived tasks don't appear in UI.

### 1.5 API Endpoints Modified

| Endpoint | Change | Response Fields |
|----------|--------|-----------------|
| `GET /api/dashboard/summary` | Filter by today (IST) | `today_total_tasks`, `today_new`, `today_in_progress`, `today_closed` |
| `GET /api/tasks` | Exclude archived | Same as before, minus archived tasks |
| `GET /api/tasks/my-tasks` | Exclude archived | Same as before, minus archived tasks |
| `GET /api/tasks/{id}` | Check is_archived | Return 404 if archived |

### 1.6 Authorization Rules

- Admin: Can see all today's tasks across all branches/teams
- HR (after Change 4): Same as Admin
- Branch Manager: Can see only today's tasks in own branch
- Team Lead: Can see only today's tasks in own team
- Employee: Can see only today's tasks assigned to them

### 1.7 Testing Strategy

**Unit Tests:**
- Test `get_today_ist()` returns correct date in IST
- Test `is_same_day_ist()` correctly matches dates
- Test date filtering logic with task_date=null (fallback to created_at)

**Integration Tests:**
- Create tasks with today's task_date
- Create tasks with today's created_at but null task_date (old-style)
- Create tasks with yesterday's task_date
- Verify each role's dashboard shows only today's tasks
- Verify archived tasks excluded from dashboards

**Manual Tests (QA):**
- Login as Admin, verify dashboard shows today's count
- Login as Branch Manager in Branch 1, create task with today's date
- Login as Branch Manager in Branch 2, verify can't see Branch 1's task
- Login as Employee, verify only their assigned tasks shown
- Create task yesterday, verify not in today's dashboard

### 1.8 Edge Cases & Safety

| Case | Handling |
|------|----------|
| task_date null, created_at today | Use created_at (backward compatible) |
| task_date future | Don't include in today's dashboard |
| task_date past | Don't include in today's dashboard |
| task_date = today, is_archived = true | Exclude (archived takes precedence) |
| User with no branch/team assigned | Return 400 (existing behavior) |
| Database datetime in UTC, convert to IST | Use timezone utilities |

---

## CHANGE 2: 15-DAY SAFE ARCHIVE CYCLE

### 2.1 Requirements Summary

- Add `is_archived` (Boolean) and `archived_at` (DateTime) to Task model
- Mark tasks as archived when: `task_date < current IST date minus 14 days`
- Logic: Keep tasks for 15 days (days 0-14), archive on day 15
- Exclude archived tasks from all dashboards, lists, My Tasks
- Keep archived tasks in DB (don't hard-delete)
- Archive process must be idempotent
- Birthday and Attendance records unaffected
- Can run on startup or via scheduled job

### 2.2 Database Changes

#### File: `backend/app/models.py`

**Current State:** Task model ends at line 146.

**Changes Needed:**

Add two columns to Task class (after line 146, before `def __repr__`):

```python
is_archived = Column(Boolean, default=False, nullable=False, index=True)
archived_at = Column(DateTime, nullable=True, index=True)
```

**Why:** Soft-delete pattern - marks tasks as archived without removing them.

### 2.3 Database Migration

#### File: `backend/app/migrations.py`

**Current State:** Migration functions defined at lines 146-576, registry at lines 583-614.

**Changes Needed:**

Add new migration function after `migration_phase_7_team_lead_task_assignment_columns()` (after line 436):

```python
def migration_phase_4_task_archive_columns(engine):
    """Phase 4: Task Archive System - Add is_archived and archived_at columns
    
    Adds columns to support 15-day safe archive cycle:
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
```

**Add to MIGRATIONS registry (lines 583-614):**

After the phase_7 migration entry, add:

```python
    Migration(
        name="phase_4_task_archive_columns",
        description="Phase 4: Task Archive System - Add is_archived and archived_at columns",
        migrate_func=migration_phase_4_task_archive_columns
    ),
```

**Why:** Automatically adds archive columns to tasks table on startup.

### 2.4 Backend Files to Modify

#### File: `backend/app/startup.py`

**Current State:** Likely handles startup logic (need to verify).

**Changes Needed:**

1. Find or create startup initialization function
2. Add call to archive old tasks function:

```python
from .archive_utils import auto_archive_old_tasks

# In startup sequence (after migrations, before app runs)
auto_archive_old_tasks(db_session)
```

**Why:** Runs archive process automatically on backend startup.

#### New File: `backend/app/archive_utils.py`

**Purpose:** Helper functions for archiving old tasks.

**Content:**

```python
"""
Task archival utilities - safe soft-delete of tasks older than 15 days.

Archive logic:
- Tasks with task_date < (today_ist - 14 days) are marked archived
- Fallback to created_at if task_date is null
- Only marks is_archived=False tasks (idempotent)
- Does not hard-delete (foreign key safe)
"""

from datetime import date, datetime, timedelta, timezone
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_
from .models import Task
from .timezone_utils import get_today_ist, get_utc_now
import logging

logger = logging.getLogger(__name__)


def auto_archive_old_tasks(db: Session) -> dict:
    """
    Automatically archive tasks older than 15 days.
    
    Archive condition: task_date < (today_ist - 14 days)
    Fallback: If task_date is null, use created_at.date()
    
    Returns:
        dict: {
            'archived_count': int,
            'total_eligible': int,
            'success': bool,
            'error': str or None
        }
    """
    try:
        today_ist = get_today_ist()
        cutoff_date = today_ist - timedelta(days=14)
        
        logger.info(f"Starting task archival process")
        logger.info(f"Today (IST): {today_ist}")
        logger.info(f"Cutoff date (14 days ago): {cutoff_date}")
        logger.info(f"Will archive tasks with task_date < {cutoff_date}")
        
        # Find all eligible tasks that aren't already archived
        # Condition: (task_date < cutoff AND task_date IS NOT NULL) 
        #            OR (task_date IS NULL AND created_at.date() < cutoff)
        # AND is_archived = False
        eligible_tasks = db.query(Task).filter(
            Task.is_archived == False,  # Only non-archived tasks
            or_(
                and_(
                    Task.task_date != None,
                    Task.task_date < cutoff_date
                ),
                and_(
                    Task.task_date == None,
                    func.date(Task.created_at) < cutoff_date
                )
            )
        ).all()
        
        total_eligible = len(eligible_tasks)
        logger.info(f"Found {total_eligible} eligible tasks to archive")
        
        if total_eligible == 0:
            logger.info("No tasks to archive")
            return {
                'archived_count': 0,
                'total_eligible': 0,
                'success': True,
                'error': None
            }
        
        # Archive each task
        archived_count = 0
        now_utc = get_utc_now()
        
        for task in eligible_tasks:
            try:
                task.is_archived = True
                task.archived_at = now_utc
                db.add(task)
                archived_count += 1
                
                if archived_count % 100 == 0:
                    logger.info(f"Archived {archived_count} tasks...")
                    
            except Exception as e:
                logger.error(f"Error archiving task {task.id}: {str(e)}")
                continue
        
        # Commit all changes
        db.commit()
        logger.info(f"Successfully archived {archived_count} tasks")
        
        return {
            'archived_count': archived_count,
            'total_eligible': total_eligible,
            'success': True,
            'error': None
        }
        
    except Exception as e:
        logger.error(f"Task archival process failed: {str(e)}")
        db.rollback()
        return {
            'archived_count': 0,
            'total_eligible': 0,
            'success': False,
            'error': str(e)
        }


def is_task_archivable(task: Task) -> bool:
    """
    Check if a task is eligible for archival (utility function).
    
    Condition: task_date < (today_ist - 14 days)
    Fallback: If task_date is null, check created_at.date()
    """
    from .timezone_utils import get_today_ist
    
    today_ist = get_today_ist()
    cutoff_date = today_ist - timedelta(days=14)
    
    if task.task_date is not None:
        return task.task_date < cutoff_date
    elif task.created_at is not None:
        return task.created_at.date() < cutoff_date
    else:
        return False
```

**Import in appropriate files:**
```python
from sqlalchemy import func
```

**Why:** Centralizes archive logic, makes it testable and reusable.

#### File: `backend/app/main.py`

**Current State:** FastAPI app initialization (need to verify exact location of startup).

**Changes Needed:**

1. Find or add a startup event handler:

```python
from contextlib import asynccontextmanager
from .archive_utils import auto_archive_old_tasks

@app.on_event("startup")
async def startup_event():
    """Run on application startup"""
    # Run migrations (already exists)
    # Run archive process
    from .database import SessionLocal
    db = SessionLocal()
    try:
        result = auto_archive_old_tasks(db)
        if result['success']:
            logger.info(f"Archive process completed: {result['archived_count']} tasks archived")
        else:
            logger.warning(f"Archive process had error: {result['error']}")
    finally:
        db.close()
```

**Why:** Ensures archive runs on every backend startup.

### 2.5 Frontend Files to Modify

#### File: `frontend/src/components/MyTasks.js`

**Current State:** Displays tasks (need to check filtering).

**Changes Needed:**

1. Backend already filters `is_archived != true`
2. Add safety check: if task has `is_archived: true`, skip rendering

```javascript
{tasks.filter(task => !task.is_archived).map(task => (
    // render task
))}
```

**Why:** Double protection - backend filters, frontend also checks.

#### Similar changes in task list components:
- `frontend/src/components/TaskList.js`
- `frontend/src/components/BranchTasks.js`
- Other task display components

### 2.6 New API Endpoints (Optional)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `POST /api/admin/archive/run` | POST | Manual trigger archive process |
| `GET /api/admin/archive/status` | GET | Get last archive status/counts |

**Not required for MVP, but useful for admin monitoring.**

### 2.7 Authorization Rules

- Only backend startup can trigger archive (automatic)
- No user-accessible "delete task" button (prevents accidental deletion)
- Admin can view archived tasks (optional, via future endpoint)
- HR Admin can view archived tasks (optional)

### 2.8 Testing Strategy

**Unit Tests:**
- Test `is_task_archivable()` with various task dates
- Test archival with task_date vs created_at fallback
- Test idempotency: archive twice, should not change archived_at

**Integration Tests:**
- Create task 15 days ago (task_date)
- Run archival process
- Verify `is_archived = true`, `archived_at` is set
- Verify same task queried without `is_archived` filter returns nothing
- Create task 14 days ago
- Run archival process
- Verify `is_archived = false` (not archived yet)

**Manual Tests (QA):**
- Create task dated 2026-06-25 (15+ days before 2026-07-10)
- Restart backend
- Verify task doesn't appear in dashboards
- Query database directly, verify `is_archived = true`
- Create task dated 2026-06-26 (14 days before)
- Restart backend
- Verify task still appears in dashboards

### 2.9 Edge Cases & Safety

| Case | Handling |
|------|----------|
| task_date null | Use created_at.date() for comparison |
| created_at also null | Skip (shouldn't happen, created_at has DEFAULT) |
| Archive runs twice | Idempotent - already archived tasks unchanged |
| Task archived, then re-opened | Still archived (archive is one-way) |
| Hard-delete prevents archive | Foreign keys still intact |
| Timezone conversion issue | Use IST consistently, handle UTC in DB |

---

## CHANGE 3: BRANCH MANAGER DELETE USER

### 3.1 Requirements Summary

- Branch Manager can soft-delete Employee/Team Lead from own branch
- Add `is_deleted` (Boolean), `deleted_at` (DateTime), `deleted_by_id` (Integer) to User model
- Validate: target is EMPLOYEE or TEAM_LEAD, same branch, not self, not ADMIN/HR
- If deleting Team Lead, set team.team_lead_id = null
- After deletion: user inactive, cannot login, hidden from dropdowns
- User's task history remains (soft delete only)

### 3.2 Database Changes

#### File: `backend/app/models.py`

**Current State:** User model at lines 80-101.

**Changes Needed:**

Add three columns to User class (after line 97, before `updated_at`):

```python
is_deleted = Column(Boolean, default=False, nullable=False, index=True)
deleted_at = Column(DateTime, nullable=True, index=True)
deleted_by_id = Column(Integer, nullable=True, index=True)
```

**Why:** Soft-delete pattern for users - allows task history to remain intact.

### 3.3 Database Migration

#### File: `backend/app/migrations.py`

**Changes Needed:**

Add new migration function after `migration_phase_4_task_archive_columns()` (after archive migration):

```python
def migration_phase_5_user_soft_delete_columns(engine):
    """Phase 5: User Soft-Delete System - Add is_deleted, deleted_at, deleted_by_id columns
    
    Allows Branch Managers to soft-delete users from their branch without losing:
    - Task history and assignments
    - Foreign key relationships
    - Audit trail
    
    Deleted users cannot login and are hidden from dropdowns.
    Idempotent and safe to run multiple times.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 5 USER SOFT-DELETE COLUMNS MIGRATION")
    logger.info("=" * 80)

    if not table_exists(engine, "users"):
        logger.info("✓ Users table doesn't exist yet, skipping soft-delete columns")
        logger.info("=" * 80)
        logger.info("PHASE 5 USER SOFT-DELETE COLUMNS MIGRATION COMPLETED")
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
    logger.info("PHASE 5 USER SOFT-DELETE COLUMNS MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")
```

**Add to MIGRATIONS registry:**

```python
    Migration(
        name="phase_5_user_soft_delete_columns",
        description="Phase 5: User Soft-Delete System - Add is_deleted, deleted_at, deleted_by_id columns",
        migrate_func=migration_phase_5_user_soft_delete_columns
    ),
```

**Why:** Automatically adds soft-delete columns to users table.

### 3.4 Backend Files to Modify

#### File: `backend/app/security.py`

**Current State:** `get_current_user()` at lines 86-122.

**Changes Needed:**

Modify `get_current_user()` to check if user is deleted:

```python
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> User:
    """Get current authenticated user from JWT token"""
    token = credentials.credentials

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credentials",
            )
        token_data = TokenData(email=email)
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
        )

    user = db.query(User).filter(User.email == token_data.email).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    # Check if user is deleted (NEW)
    if user.is_deleted:  # NEW
        raise HTTPException(  # NEW
            status_code=status.HTTP_403_FORBIDDEN,  # NEW
            detail="User account has been deleted",  # NEW
        )  # NEW

    # Check if user is active
    if user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"User account is {user.status.value.lower()}",
        )

    return user
```

**Why:** Prevents deleted users from accessing the system.

#### File: `backend/app/routes/branch_manager.py`

**Current State:** Branch manager endpoints at lines 1-26 and beyond.

**Changes Needed:**

Add new endpoint after existing employee routes (around line 200+):

```python
@router.delete("/employees/{user_id}")
def delete_employee(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Soft-delete an employee or team lead from the branch.
    
    Branch Manager can only delete:
    - Users with EMPLOYEE or TEAM_LEAD role
    - Users in their own branch
    - Not themselves
    - Not ADMIN or HR users
    
    If deleting a TEAM_LEAD, sets team.team_lead_id = None.
    """
    # Verify current user is Branch Manager
    if current_user.role != UserRole.BRANCH_MANAGER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Branch Managers can delete employees"
        )
    
    # Get target user
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Validation: Cannot delete self
    if target_user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete yourself"
        )
    
    # Validation: Can only delete EMPLOYEE or TEAM_LEAD
    if target_user.role not in [UserRole.EMPLOYEE, UserRole.TEAM_LEAD]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Cannot delete {target_user.role.value} users"
        )
    
    # Validation: Must be in same branch
    if target_user.branch_id != current_user.branch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not in your branch"
        )
    
    # Validation: Cannot delete already-deleted users
    if target_user.is_deleted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User is already deleted"
        )
    
    # Perform soft-delete
    from .timezone_utils import get_utc_now
    
    target_user.is_deleted = True
    target_user.deleted_at = get_utc_now()
    target_user.deleted_by_id = current_user.id
    target_user.status = UserStatus.INACTIVE  # Also mark as inactive
    
    # If deleting TEAM_LEAD, clear team leadership
    if target_user.role == UserRole.TEAM_LEAD and target_user.team_id:
        team = db.query(Team).filter(Team.id == target_user.team_id).first()
        if team and team.team_lead_id == target_user.id:
            team.team_lead_id = None
            db.add(team)
    
    db.add(target_user)
    db.commit()
    
    return {
        "message": f"User {target_user.full_name} has been deleted",
        "user_id": target_user.id,
        "deleted_at": target_user.deleted_at
    }
```

**Why:** Provides safe deletion endpoint for Branch Managers.

#### File: `backend/app/routes/users.py`

**Current State:** User listing endpoints (need to verify exact lines).

**Changes Needed:**

1. Modify all user list queries to exclude deleted users:

```python
# When querying users for lists/dropdowns:
db.query(User).filter(
    User.is_deleted != True,  # Add this filter
    # ... other filters
)
```

2. Example locations:
   - List all employees
   - List team leads for branch
   - List users for dropdowns
   - Search users

**Why:** Ensures deleted users don't appear in dropdowns or lists.

#### File: `backend/app/routes/tasks.py`

**Current State:** Task operations (need to verify).

**Changes Needed:**

1. No changes to task queries (tasks keep their assignments)
2. When displaying "assigned_to" user name, check if user is deleted:

```python
# In task response building:
if task.assigned_to_id:
    assigned_user = db.query(User).filter(User.id == task.assigned_to_id).first()
    if assigned_user and assigned_user.is_deleted:
        task_dict['assigned_to'] = f"{assigned_user.full_name} (Deleted)"
    elif assigned_user:
        task_dict['assigned_to'] = assigned_user.full_name
```

**Why:** Preserves task history while noting user was deleted.

### 3.5 Frontend Files to Modify

#### File: `frontend/src/components/BranchEmployees.js`

**Current State:** Lists employees in branch (need to verify).

**Changes Needed:**

1. Add Delete button to each employee row
2. Add confirmation modal before delete
3. Call new endpoint: `DELETE /api/branch-manager/employees/{user_id}`
4. Handle response and refresh list

**Example code:**

```javascript
const handleDeleteEmployee = async (employee) => {
    if (!window.confirm(`Delete ${employee.full_name}? This action cannot be undone.`)) {
        return;
    }
    
    try {
        const response = await fetch(
            `http://localhost:8000/api/branch-manager/employees/${employee.id}`,
            {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`,
                }
            }
        );
        
        if (!response.ok) {
            const error = await response.json();
            alert(`Error: ${error.detail}`);
            return;
        }
        
        // Refresh employee list
        fetchEmployees();
        alert('Employee deleted successfully');
    } catch (err) {
        alert(`Error deleting employee: ${err.message}`);
    }
};

return (
    <table>
        <tbody>
            {employees.map(emp => (
                <tr key={emp.id}>
                    <td>{emp.full_name}</td>
                    <td>{emp.email}</td>
                    <td>
                        <button onClick={() => handleDeleteEmployee(emp)}>
                            Delete
                        </button>
                    </td>
                </tr>
            ))}
        </tbody>
    </table>
);
```

**Why:** Provides UI for Branch Manager to delete employees.

#### File: `frontend/src/components/BranchTeams.js` (if Team Lead is shown)

**Changes Needed:**

Same as above - add delete button for team leads in branch.

**Why:** Allows deletion of team leads, which will clear team.team_lead_id.

#### File: `frontend/src/context/AuthContext.js`

**Changes Needed:**

No changes needed - `is_deleted` check happens in backend `get_current_user()`.
Frontend just uses the token and backend validates user still exists and is not deleted.

**Why:** Keeps logic centralized in backend.

### 3.6 API Endpoints Added

| Endpoint | Method | Purpose | Auth |
|----------|--------|---------|------|
| `/api/branch-manager/employees/{user_id}` | DELETE | Soft-delete employee/team lead | Branch Manager |

### 3.7 Authorization Rules

- Only Branch Manager can access delete endpoint
- Can only delete users in own branch
- Can only delete EMPLOYEE or TEAM_LEAD role
- Cannot delete self
- Cannot delete ADMIN or HR users
- Cannot delete already-deleted users

### 3.8 Testing Strategy

**Unit Tests:**
- Test soft-delete query filter (is_deleted != True)
- Test Team Lead deletion clears team.team_lead_id

**Integration Tests:**
- Create Employee in Branch 1
- Login as Branch Manager in Branch 1
- Delete employee
- Verify is_deleted=true, deleted_at set, deleted_by_id set
- Query employee without filter, verify no results
- Verify task assignments remain

**Manual Tests (QA):**
- Create Employee "Test User" in Branch 1
- Login as Branch Manager in Branch 1
- Click Delete on Test User
- Confirm deletion
- Verify Test User no longer in employees list
- Create task assigned to Test User
- Verify task still exists, assigned_to shows "Test User (Deleted)"
- Login as Test User (should fail: "User account has been deleted")

### 3.9 Edge Cases & Safety

| Case | Handling |
|------|----------|
| Delete Team Lead with active team | Set team.team_lead_id = null |
| Delete user with assigned tasks | Tasks remain, assigned_to shows deleted user |
| Delete already-deleted user | Return 400 error |
| Delete from different branch | Return 403 error |
| Delete self | Return 400 error |
| Delete ADMIN | Return 403 error |
| Hard-delete task of deleted user | Not allowed (soft-delete only) |

---

## CHANGE 4: HR ADMIN-EQUIVALENT ACCESS

### 4.1 Requirements Summary

- Add `is_hr_admin` (Boolean) field to User model (separate from is_hr)
- Create `has_admin_access(user)` helper: returns true if role==Admin OR is_hr_admin==true
- Admin-only endpoint: POST /api/admin/users/{user_id}/grant-hr-admin to toggle HR Admin status
- Frontend treats role==Admin OR is_hr_admin==true as Admin-level access
- Display shows "HR Administrator" if is_hr_admin==true but role!=Admin
- Protect last system Admin from being locked out
- Do NOT grant access via team name text alone

### 4.2 Database Changes

#### File: `backend/app/models.py`

**Current State:** User model at lines 80-101, has is_hr at line 94.

**Changes Needed:**

Add one column after `is_hr` (line 94):

```python
is_hr_admin = Column(Boolean, default=False, nullable=False)
```

**Full context (lines 94-95):**
```python
    is_hr = Column(Boolean, default=False, nullable=False)
    is_hr_admin = Column(Boolean, default=False, nullable=False)  # NEW
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
```

**Why:** Separate HR admin access from regular HR designation.

### 4.3 Database Migration

#### File: `backend/app/migrations.py`

**Changes Needed:**

Add new migration function after user soft-delete migration:

```python
def migration_phase_6_hr_admin_access(engine):
    """Phase 6: HR Admin Access - Add is_hr_admin column
    
    Allows HR users to be granted Admin-equivalent access without changing their role.
    Grants dashboard, user management, and admin features to selected HR users.
    
    is_hr_admin is separate from is_hr:
    - is_hr: Regular HR functions (birthday, attendance, leave approvals)
    - is_hr_admin: Full admin access (user management, settings, reports)
    
    Idempotent and safe to run multiple times.
    """
    logger.info("")
    logger.info("=" * 80)
    logger.info("PHASE 6 HR ADMIN ACCESS MIGRATION")
    logger.info("=" * 80)

    if not table_exists(engine, "users"):
        logger.info("✓ Users table doesn't exist yet, skipping is_hr_admin column")
        logger.info("=" * 80)
        logger.info("PHASE 6 HR ADMIN ACCESS MIGRATION COMPLETED")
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
    logger.info("PHASE 6 HR ADMIN ACCESS MIGRATION COMPLETED")
    logger.info("=" * 80)
    logger.info("")
```

**Add to MIGRATIONS registry:**

```python
    Migration(
        name="phase_6_hr_admin_access",
        description="Phase 6: HR Admin Access - Add is_hr_admin column",
        migrate_func=migration_phase_6_hr_admin_access
    ),
```

**Why:** Adds is_hr_admin column for HR admin access control.

### 4.4 Backend Files to Modify

#### File: `backend/app/security.py`

**Current State:** Helper functions at lines 149-213.

**Changes Needed:**

Add new helper functions after `is_employee()` (after line 166):

```python
def has_admin_access(user: User) -> bool:
    """
    Check if user has admin-level access.
    
    Grants access if:
    - user.role == "Admin" (system admin)
    OR
    - user.is_hr_admin == True (HR with admin access)
    
    Args:
        user: User object to check
    
    Returns:
        bool: True if user has admin access
    """
    if user.role.value == "Admin":
        return True
    if hasattr(user, 'is_hr_admin') and user.is_hr_admin:
        return True
    return False


def get_user_display_role(user: User) -> str:
    """
    Get display role for user, considering is_hr_admin override.
    
    Returns:
    - "Admin" if role == Admin
    - "HR Administrator" if role != Admin but is_hr_admin == True
    - User's actual role otherwise
    
    Args:
        user: User object
    
    Returns:
        str: Display role string
    """
    if user.role.value == "Admin":
        return "Admin"
    if hasattr(user, 'is_hr_admin') and user.is_hr_admin:
        return "HR Administrator"
    return user.role.value
```

**Why:** Provides reusable helpers for checking admin access and display roles.

#### File: `backend/app/routes/users.py`

**Current State:** User management endpoints.

**Changes Needed:**

1. Update `UserResponse` schema (in schemas.py) to include `is_hr_admin`:

```python
class UserResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: UserRole
    status: UserStatus
    email_verified: bool
    team: Optional[str] = None
    date_of_birth: Optional[date] = None
    is_hr: bool = False
    is_hr_admin: bool = False  # NEW
    branch_id: Optional[int] = None
    team_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
```

2. Add new endpoint to grant/revoke HR admin access:

```python
@router.post("/users/{user_id}/grant-hr-admin", tags=["users"])
def grant_hr_admin_access(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Grant or revoke HR admin access to a user.
    
    Only Admin can call this.
    Cannot remove HR admin from last system Admin.
    
    Endpoint toggles is_hr_admin flag. Call again to revoke.
    """
    # Get target user
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Check if revoking from last admin
    if target_user.is_hr_admin and not (target_user.role.value == "Admin"):
        # This is an HR admin, safe to revoke
        pass
    elif target_user.role.value == "Admin" and target_user.id != current_user.id:
        # Revoking from another system Admin - check if they're the last
        other_admins = db.query(User).filter(
            User.id != target_user.id,
            User.role == UserRole.ADMIN,
            User.is_deleted != True
        ).count()
        if other_admins == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove last system Admin. Ensure another Admin exists first."
            )
    
    # Toggle is_hr_admin
    target_user.is_hr_admin = not target_user.is_hr_admin
    db.add(target_user)
    db.commit()
    db.refresh(target_user)
    
    action = "granted" if target_user.is_hr_admin else "revoked"
    return {
        "message": f"HR admin access {action} for {target_user.full_name}",
        "user_id": target_user.id,
        "is_hr_admin": target_user.is_hr_admin
    }
```

**Why:** Provides admin control over HR admin access.

#### File: `backend/app/routes/dashboard.py`

**Current State:** Dashboard summary endpoints (lines 16-121).

**Changes Needed:**

Update `require_admin` checks to use `has_admin_access()`:

```python
from ..security import has_admin_access

# In get_dashboard_summary():
if has_admin_access(current_user):  # Instead of: if role == "Admin"
    # Return admin dashboard
    return { ... }
```

**Why:** Allows HR Admins to see admin dashboard.

#### File: `backend/app/routes/auth.py`

**Current State:** Authentication endpoints (need to verify).

**Changes Needed:**

Update login response to include `is_hr_admin` in UserResponse.
Likely no changes needed if UserResponse schema is updated above.

**Why:** Frontend can read is_hr_admin after login.

#### File: `backend/app/routes/tasks.py` and other admin-only routes

**Changes Needed:**

Replace all `require_admin` dependency with check using `has_admin_access()`:

```python
from ..security import has_admin_access

# OLD:
@router.post("/tasks/{id}/resolve", dependencies=[Depends(require_admin)])

# NEW:
def admin_resolver(current_user: User = Depends(get_current_user)):
    if not has_admin_access(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )
    return current_user

@router.post("/tasks/{id}/resolve", dependencies=[Depends(admin_resolver)])
```

Or simpler - inline check in each endpoint:

```python
@router.post("/tasks/{id}/resolve")
def resolve_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if not has_admin_access(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")
    # ... rest of logic
```

**Why:** All admin features accessible to HR Admins.

### 4.5 Frontend Files to Modify

#### File: `frontend/src/utils/roleHelper.js`

**Current State:** Role helper functions (need to verify exact location).

**Changes Needed:**

Add helper function:

```javascript
export function isAdminUser(user) {
    /**
     * Check if user has admin-level access.
     * Returns true if role is Admin OR is_hr_admin is true.
     */
    if (!user) return false;
    return user.role === 'Admin' || user.is_hr_admin === true;
}

export function getDisplayRole(user) {
    /**
     * Get display role for user, considering is_hr_admin.
     * Returns "HR Administrator" if is_hr_admin but role != Admin.
     */
    if (!user) return 'Unknown';
    if (user.role === 'Admin') return 'Admin';
    if (user.is_hr_admin === true && user.role !== 'Admin') {
        return 'HR Administrator';
    }
    return user.role;
}
```

**Why:** Centralizes admin access check in frontend.

#### File: `frontend/src/context/AuthContext.js`

**Current State:** Context managing user authentication (need to verify).

**Changes Needed:**

1. Update context to include `is_hr_admin` in user state
2. Add helper methods:

```javascript
// In AuthContext provider component:

const isAdminUser = useCallback(() => {
    if (!user) return false;
    return user.role === 'Admin' || user.is_hr_admin === true;
}, [user]);

// Expose in context value:
return (
    <AuthContext.Provider value={{
        user,
        token,
        isAuthenticated,
        isAdminUser,  // NEW
        // ... other values
    }}>
        {children}
    </AuthContext.Provider>
);
```

**Why:** Makes admin check available throughout app.

#### File: `frontend/src/components/AdminRoute.js`

**Current State:** Route guard for admin pages (need to verify).

**Changes Needed:**

Update to use `isAdminUser` helper:

```javascript
import { useAuth } from '../context/AuthContext';
import { isAdminUser } from '../utils/roleHelper';

export function AdminRoute({ children }) {
    const { user, isAuthenticated } = useAuth();
    
    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }
    
    if (!isAdminUser(user)) {  // Changed from user.role === 'Admin'
        return <Navigate to="/dashboard" replace />;
    }
    
    return children;
}
```

**Why:** Protects admin routes for both Admins and HR Admins.

#### File: `frontend/src/components/AdminDashboard.js`

**Current State:** Admin dashboard component.

**Changes Needed:**

No changes needed - already requires admin access via AdminRoute.
Will now also be accessible to HR Admins via updated AdminRoute.

**Why:** HR Admins can now see admin dashboard.

#### File: `frontend/src/components/UserManagement.js` (if exists)

**Changes Needed:**

1. Add UI to toggle HR admin access
2. Show "HR Administrator" as display role when applicable
3. Add button to grant/revoke HR admin: Call `POST /api/admin/users/{id}/grant-hr-admin`

**Example:**

```javascript
const handleToggleHrAdmin = async (user) => {
    try {
        const response = await fetch(
            `http://localhost:8000/api/admin/users/${user.id}/grant-hr-admin`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                }
            }
        );
        
        if (!response.ok) {
            const error = await response.json();
            alert(`Error: ${error.detail}`);
            return;
        }
        
        const data = await response.json();
        alert(data.message);
        refreshUsers();  // Reload user list
    } catch (err) {
        alert(`Error: ${err.message}`);
    }
};

// In user list:
{users.map(user => (
    <tr key={user.id}>
        <td>{user.full_name}</td>
        <td>{getDisplayRole(user)}</td>
        <td>
            <button onClick={() => handleToggleHrAdmin(user)}>
                {user.is_hr_admin ? 'Revoke' : 'Grant'} HR Admin
            </button>
        </td>
    </tr>
))}
```

**Why:** Provides UI for admins to manage HR admin access.

#### File: `frontend/src/components/Profile.js`

**Changes Needed:**

Display "HR Administrator" if user.is_hr_admin and user.role != "Admin".

**Example:**

```javascript
<div className="profile-role">
    <label>Role:</label>
    <span>{getDisplayRole(user)}</span>
</div>
```

**Why:** Users see their actual access level.

### 4.6 API Endpoints Added/Modified

| Endpoint | Method | Change | Auth |
|----------|--------|--------|------|
| `/api/admin/users/{user_id}/grant-hr-admin` | POST | NEW - toggle HR admin access | Admin only |
| `/api/dashboard/summary` | GET | Modified - allow HR admin | Admin or HR Admin |
| Various admin endpoints | Various | Modified - allow HR admin | Admin or HR Admin |

### 4.7 Authorization Rules

- **System Admin**: role == "Admin" (unchanged)
- **HR Admin**: is_hr_admin == true (new)
- **Effective Admin Access**: has_admin_access(user) = role == "Admin" OR is_hr_admin == true
- Only System Admin can grant/revoke HR admin status
- Cannot remove Admin role from only Admin user (safety)
- Cannot revoke from user if they'd be last Admin
- Display shows "HR Administrator" to distinguish from System Admin

### 4.8 Testing Strategy

**Unit Tests:**
- Test `has_admin_access()` with role==Admin, returns true
- Test `has_admin_access()` with is_hr_admin==true, returns true
- Test `has_admin_access()` with both false, returns false
- Test `get_user_display_role()` returns "Admin" when role==Admin
- Test `get_user_display_role()` returns "HR Administrator" when is_hr_admin==true, role!=Admin

**Integration Tests:**
- Create HR user, is_hr_admin=false
- Verify cannot access admin dashboard
- Admin grants HR admin access
- Verify HR user can now access admin dashboard
- Admin revokes HR admin access
- Verify HR user cannot access admin dashboard anymore
- Verify cannot revoke Admin status from last system Admin

**Manual Tests (QA):**
- Create user "HR Manager" with role=Employee, is_hr=true, is_hr_admin=false
- Login as HR Manager, verify cannot see Admin Dashboard
- Login as Admin
- Go to User Management
- Find HR Manager, click "Grant HR Admin"
- Logout, login as HR Manager
- Verify can now see Admin Dashboard
- Verify role displays as "HR Administrator"
- Logout, login as Admin
- Revoke HR Admin from HR Manager
- Logout, login as HR Manager
- Verify Admin Dashboard no longer accessible

### 4.9 Edge Cases & Safety

| Case | Handling |
|------|----------|
| is_hr_admin = true, role = Admin | Display as "Admin", not "HR Administrator" |
| is_hr_admin = true, is_deleted = true | Cannot login (is_deleted check in get_current_user) |
| Last system Admin | Cannot revoke admin status |
| Promote Employee to HR Admin | is_hr_admin=true without changing role |
| Demote HR Admin to regular HR | is_hr_admin=false, is_hr=true, role unchanged |
| Grant HR Admin to non-Admin/non-HR | Allowed (is_hr_admin independent of is_hr) |

---

## INTEGRATION NOTES

### Database Schema Summary

**New Columns:**

| Table | Column | Type | Default | Nullable | Index | Purpose |
|-------|--------|------|---------|----------|-------|---------|
| tasks | is_archived | BOOLEAN | false | false | true | Archive flag |
| tasks | archived_at | DATETIME | null | true | true | Archive timestamp |
| users | is_deleted | BOOLEAN | false | false | true | Soft-delete flag |
| users | deleted_at | DATETIME | null | true | false | Delete timestamp |
| users | deleted_by_id | INTEGER | null | true | false | Who deleted user |
| users | is_hr_admin | BOOLEAN | false | false | false | HR admin access flag |

### Migration Execution Order

1. Phase 1: Database Foundation (existing)
2. Phase 2: Role System (existing)
3. Phase 4: Task Archive Columns
4. Phase 5: User Soft-Delete Columns
5. Phase 6: HR Admin Access
6. Phase 7: Team Lead Task Assignment (existing)

All run automatically on backend startup via `migrations.py`.

### Helper Functions to Create

**backend/app/timezone_utils.py:**
- `get_today_ist()` - Get today's date in IST
- `is_same_day_ist()` - Check if date is same day as reference in IST

**backend/app/archive_utils.py:** (new file)
- `auto_archive_old_tasks()` - Archive tasks older than 15 days
- `is_task_archivable()` - Check if task eligible for archive

**backend/app/security.py:**
- `has_admin_access()` - Check if user has admin access (role or is_hr_admin)
- `get_user_display_role()` - Get display role considering is_hr_admin

**frontend/src/utils/roleHelper.js:**
- `isAdminUser()` - Check if user has admin access
- `getDisplayRole()` - Get display role for user

### Backward Compatibility

- **Old tasks** (with null task_date, null created_at): Excluded from today's dashboard (safe)
- **Existing dashboards**: Will show fewer counts (only today's) - expected behavior
- **Existing users**: is_deleted=false, is_hr_admin=false (safe defaults)
- **Existing tasks**: is_archived=false, archived_at=null (safe defaults)
- **No data loss**: Only soft-deletes, no hard-deletes

### Deployment Checklist

- [ ] Verify timezone_utils.py functions added and tested
- [ ] Verify migrations run successfully on startup
- [ ] Verify all archive_utils functions work
- [ ] Verify dashboard endpoints filter by today (IST)
- [ ] Verify archived tasks excluded from all lists
- [ ] Verify deleted users cannot login
- [ ] Verify deleted users hidden from dropdowns
- [ ] Verify Branch Manager can delete employees
- [ ] Verify HR admin can access admin dashboard
- [ ] Verify last admin cannot be removed
- [ ] Run full regression tests
- [ ] Manual QA testing per script in Testing Strategy

### Rollback Plan

If major issues found:

1. **Change 1 (Dashboards)**: Revert dashboard.py to previous version - dashboards show all tasks again
2. **Change 2 (Archive)**: Set `is_archived=false` for all tasks - all tasks reappear in dashboards
3. **Change 3 (User Delete)**: Set `is_deleted=false`, `deleted_at=null`, `deleted_by_id=null` for all users - users can login again
4. **Change 4 (HR Admin)**: Set `is_hr_admin=false` for all users - HR users lose admin access

No data loss in any scenario - all changes are reversible.

---

## APPENDIX A: File Modification Summary

### Backend Files

| File | Change Type | Lines | Summary |
|------|-------------|-------|---------|
| `backend/app/timezone_utils.py` | Add Functions | After 166 | Add get_today_ist(), is_same_day_ist() |
| `backend/app/models.py` | Add Columns | Line 147, Line 95, Line 95 | is_archived, archived_at, is_deleted, deleted_at, deleted_by_id, is_hr_admin |
| `backend/app/routes/dashboard.py` | Replace | 16-121 | Rewrite to filter by current day (IST) |
| `backend/app/routes/users.py` | Add Endpoint | After 200 | POST /api/admin/users/{id}/grant-hr-admin |
| `backend/app/routes/branch_manager.py` | Add Endpoint | After 200 | DELETE /api/branch-manager/employees/{id} |
| `backend/app/routes/tasks.py` | Add Filter | Various | Exclude is_archived tasks from all queries |
| `backend/app/routes/tasks.py` | Update Display | Various | Show "User (Deleted)" for deleted task owners |
| `backend/app/security.py` | Add Functions | After 166 | has_admin_access(), get_user_display_role() |
| `backend/app/security.py` | Modify Function | 86-122 | get_current_user() - check is_deleted |
| `backend/app/schemas.py` | Update Schema | UserResponse | Add is_hr_admin field |
| `backend/app/migrations.py` | Add Migration | Before 614 | migration_phase_4_task_archive_columns() |
| `backend/app/migrations.py` | Add Migration | Before 614 | migration_phase_5_user_soft_delete_columns() |
| `backend/app/migrations.py` | Add Migration | Before 614 | migration_phase_6_hr_admin_access() |
| `backend/app/migrations.py` | Update Registry | 583-614 | Add 3 migration entries |
| `backend/app/main.py` | Add Startup | Startup event | Call auto_archive_old_tasks() |
| `backend/app/archive_utils.py` | Create File | New | Task archival helper functions |

### Frontend Files

| File | Change Type | Summary |
|------|-------------|---------|
| `frontend/src/components/AdminDashboard.js` | Update Labels | Change to "Today's Tasks", handle empty state |
| `frontend/src/components/BranchManagerDashboard.js` | Update Labels | Change to "Today's Tasks", handle empty state |
| `frontend/src/components/TeamLeadDashboard.js` | Update Labels | Change to "Today's Tasks", handle empty state |
| `frontend/src/components/EmployeeDashboard.js` | Update Labels | Change to "Today's Tasks", handle empty state |
| `frontend/src/components/MyTasks.js` | Add Filter | Filter out is_archived tasks |
| `frontend/src/components/TaskList.js` | Add Filter | Filter out is_archived tasks |
| `frontend/src/components/BranchTasks.js` | Add Filter | Filter out is_archived tasks |
| `frontend/src/components/BranchEmployees.js` | Add Button | Add Delete button with confirmation |
| `frontend/src/components/BranchTeams.js` | Add Button | Add Delete button for team leads |
| `frontend/src/components/UserManagement.js` | Add UI | Add HR Admin grant/revoke toggle |
| `frontend/src/components/Profile.js` | Update Display | Show "HR Administrator" role |
| `frontend/src/context/AuthContext.js` | Add Helper | Add isAdminUser() method |
| `frontend/src/utils/roleHelper.js` | Add Functions | Add isAdminUser(), getDisplayRole() |
| `frontend/src/components/AdminRoute.js` | Update Check | Use isAdminUser() helper |

---

## APPENDIX B: Timezone Handling

All datetimes in database stored in UTC. Conversion to IST happens in `timezone_utils.py`:

```
UTC (DB) → get_today_ist() → IST date for comparisons
UTC (DB) → get_today_utc() → UTC date for legacy support
```

IST = UTC + 5:30 (Asia/Kolkata)

Example:
- DB: 2026-07-10 12:00:00 UTC
- IST: 2026-07-10 17:30:00 IST (5:30 hours ahead)
- get_today_ist() during IST day = 2026-07-10
- get_today_ist() during UTC night (before 5:30 UTC) = 2026-07-10
- get_today_utc() same time = 2026-07-10

---

## APPENDIX C: Test Data Script

```sql
-- Create test data for all four changes
-- Run after migrations, before QA testing

-- Test Branch
INSERT INTO branches (name, code, is_active) VALUES ('Test Branch', 'TST', 1);

-- Test Users
INSERT INTO users (full_name, email, hashed_password, role, status, branch_id, team_id, email_verified, is_deleted, is_hr_admin)
VALUES 
    ('Test Admin', 'admin@test.com', 'hash', 'ADMIN', 'Active', NULL, NULL, 1, 0, 0),
    ('Test BM', 'bm@test.com', 'hash', 'BRANCH_MANAGER', 'Active', 1, NULL, 1, 0, 0),
    ('Test HR', 'hr@test.com', 'hash', 'EMPLOYEE', 'Active', 1, NULL, 1, 0, 1),  -- HR with admin access
    ('Test Employee', 'emp@test.com', 'hash', 'EMPLOYEE', 'Active', 1, NULL, 1, 0, 0),
    ('Test Employee Deleted', 'del@test.com', 'hash', 'EMPLOYEE', 'Inactive', 1, NULL, 1, 1, 0);

-- Test Team
INSERT INTO teams (name, branch_id, is_active) VALUES ('Test Team', 1, 1);

-- Test Tasks (various dates)
INSERT INTO tasks (task_number, caller, assignment_group, short_description, description, category, subcategory, state, task_date, created_at, branch_id, team_id, assigned_to_id, is_archived)
VALUES
    ('TSK001', 'Caller1', 'Group1', 'Today Task', 'Today', 'Cat1', 'Sub1', 'New', '2026-07-10', '2026-07-10 10:00:00', 1, 1, 4, 0),
    ('TSK002', 'Caller2', 'Group1', 'Yesterday Task', 'Yesterday', 'Cat1', 'Sub1', 'New', '2026-07-09', '2026-07-09 10:00:00', 1, 1, 4, 0),
    ('TSK003', 'Caller3', 'Group1', 'Old Task', 'Old', 'Cat1', 'Sub1', 'New', '2026-06-20', '2026-06-20 10:00:00', 1, 1, 4, 1),  -- Archived
    ('TSK004', 'Caller4', 'Group1', 'Old Created Task', 'Old by created_at', 'Cat1', 'Sub1', 'New', NULL, '2026-06-20 10:00:00', 1, 1, 4, 1);  -- Archived
```

---

**End of Implementation Specification**

Document Version: 1.0  
Last Updated: 2026-07-10  
Status: Ready for Implementation

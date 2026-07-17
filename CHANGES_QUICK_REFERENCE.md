# Four Changes - Quick Reference Card

**Use this to navigate implementation details quickly.**

---

## CHANGE 1: Current-Day Dashboards

**What:** Show only today's tasks (IST) on all role dashboards

**Database:** No changes

**New Columns:** None

**New Functions:**
```python
get_today_ist() → date  # In timezone_utils.py
is_same_day_ist(date) → bool  # In timezone_utils.py
```

**File Changes:**
| File | What | Why |
|------|------|-----|
| `timezone_utils.py` | Add 2 functions | Calculate IST date |
| `dashboard.py` | Rewrite entire file | Filter by today (IST) |
| `dashboard.js` components | Update labels & empty state | Show "Today's Tasks" |
| `tasks.py` | Add `is_archived` filter | Exclude archived tasks |

**Key Logic:**
```python
today_ist = get_today_ist()  # 2026-07-10
cutoff_date = today_ist

# Find tasks for today
db.query(Task).filter(
    or_(
        Task.task_date == today_ist,
        and_(Task.task_date == None, func.date(Task.created_at) == today_ist)
    ),
    Task.is_archived != True
)
```

**Timeline:** 2-3 days

---

## CHANGE 2: 15-Day Archive Cycle

**What:** Soft-delete tasks older than 15 days

**Database Changes:**
| Column | Type | Table | Default |
|--------|------|-------|---------|
| is_archived | BOOLEAN | tasks | false |
| archived_at | DATETIME | tasks | null |

**New Migration:**
```
migration_phase_4_task_archive_columns()
```

**New File:**
```
backend/app/archive_utils.py
  - auto_archive_old_tasks(db)
  - is_task_archivable(task)
```

**File Changes:**
| File | What | Why |
|------|------|-----|
| `models.py` | Add 2 columns to Task | Store archive state |
| `migrations.py` | Add migration_phase_4 | Create columns on startup |
| `archive_utils.py` | Create new file | Archive logic |
| `main.py` | Add startup event | Run archive on start |
| `dashboard.py` | Add `is_archived != True` filter | Exclude archived |
| `tasks.py` | Add `is_archived != True` filter | Exclude archived |
| `MyTasks.js` | Add filter check | Exclude archived |

**Key Logic:**
```python
# On startup:
today_ist = get_today_ist()  # 2026-07-10
cutoff_date = today_ist - timedelta(days=14)  # 2026-06-26

# Archive tasks older than cutoff
db.query(Task).filter(
    Task.is_archived == False,
    or_(
        and_(Task.task_date != None, Task.task_date < cutoff_date),
        and_(Task.task_date == None, func.date(Task.created_at) < cutoff_date)
    )
).update({Task.is_archived: True, Task.archived_at: now_utc})
```

**Timeline:** 2-3 days

---

## CHANGE 3: Branch Manager Delete User

**What:** Branch Manager can soft-delete Employee/Team Lead from own branch

**Database Changes:**
| Column | Type | Table | Default |
|--------|------|-------|---------|
| is_deleted | BOOLEAN | users | false |
| deleted_at | DATETIME | users | null |
| deleted_by_id | INTEGER | users | null |

**New Migration:**
```
migration_phase_5_user_soft_delete_columns()
```

**New Endpoint:**
```
DELETE /api/branch-manager/employees/{user_id}
Returns: {"message": "...", "user_id": int, "deleted_at": datetime}
```

**File Changes:**
| File | What | Why |
|------|------|-----|
| `models.py` | Add 3 columns to User | Store delete state |
| `migrations.py` | Add migration_phase_5 | Create columns on startup |
| `security.py` | Update get_current_user() | Check is_deleted before login |
| `branch_manager.py` | Add DELETE endpoint | Allow BM to delete users |
| `users.py` | Add filter `is_deleted != True` | Exclude from lists/dropdowns |
| `BranchEmployees.js` | Add Delete button | Provide UI for deletion |

**Validation:**
```python
# Can only delete if:
- target.role in [EMPLOYEE, TEAM_LEAD]  # Not ADMIN/HR
- target.branch_id == current_user.branch_id  # Same branch
- target.id != current_user.id  # Not self
- target.is_deleted == False  # Not already deleted
```

**Side Effects:**
```python
# If deleting TEAM_LEAD:
if target.role == TEAM_LEAD and target.team_id:
    team = db.query(Team).filter(Team.id == target.team_id).first()
    team.team_lead_id = None  # Clear team leadership
```

**Timeline:** 1-2 days

---

## CHANGE 4: HR Admin-Equivalent Access

**What:** HR users can be granted Admin-level access

**Database Changes:**
| Column | Type | Table | Default |
|--------|------|-------|---------|
| is_hr_admin | BOOLEAN | users | false |

**New Migration:**
```
migration_phase_6_hr_admin_access()
```

**New Helper Functions:**
```python
has_admin_access(user: User) → bool
  # Returns: user.role == "Admin" OR user.is_hr_admin == True

get_user_display_role(user: User) → str
  # Returns: "Admin" if role==Admin
  #          "HR Administrator" if is_hr_admin and role!=Admin
  #          user.role otherwise
```

**New Endpoint:**
```
POST /api/admin/users/{user_id}/grant-hr-admin
Returns: {"message": "...", "user_id": int, "is_hr_admin": bool}
```

**File Changes:**
| File | What | Why |
|------|------|-----|
| `models.py` | Add 1 column to User | Store HR admin flag |
| `migrations.py` | Add migration_phase_6 | Create column on startup |
| `security.py` | Add 2 helper functions | Check admin access, get display role |
| `security.py` | Update get_current_user() | Already checks is_deleted, compatible |
| `schemas.py` | Add field to UserResponse | Include is_hr_admin in responses |
| `users.py` | Add POST endpoint | Toggle HR admin flag |
| `users.py` | Replace require_admin checks | Use has_admin_access() |
| `dashboard.py` | Replace require_admin checks | Use has_admin_access() |
| `AdminRoute.js` | Update access check | Use isAdminUser() helper |
| `AuthContext.js` | Add isAdminUser() method | Check admin access |
| `roleHelper.js` | Add 2 helper functions | Check admin access, get display role |
| `UserManagement.js` | Add Grant/Revoke button | Toggle HR admin |
| `Profile.js` | Update role display | Show "HR Administrator" |

**Key Logic:**
```python
def has_admin_access(user: User) -> bool:
    if user.role.value == "Admin":
        return True
    if user.is_hr_admin:  # New check
        return True
    return False

# Replace all:
#   if current_user.role.value == "Admin":
# With:
#   if has_admin_access(current_user):
```

**Safety:**
```python
# Cannot remove admin status if last system admin:
other_admins = db.query(User).filter(
    User.id != target_user.id,
    User.role == "Admin",
    User.is_deleted != True
).count()
if other_admins == 0:
    raise HTTPException("Cannot remove last system Admin")
```

**Timeline:** 1-2 days

---

## Migration Execution Order

All migrations run automatically on backend startup:

1. **Phase 4:** Task archive columns → `is_archived`, `archived_at`
2. **Phase 5:** User soft-delete columns → `is_deleted`, `deleted_at`, `deleted_by_id`
3. **Phase 6:** HR admin column → `is_hr_admin`

Each is idempotent - safe to run multiple times.

---

## Authorization Matrix

|  | Admin | HR Admin | BM | TL | Emp |
|---|-------|---------|----|----|-----|
| View today's tasks | Y | Y | Y* | Y* | Y* |
| Delete employee | N | N | Y* | N | N |
| Grant HR admin | Y | N | N | N | N |
| Admin dashboard | Y | Y | N | N | N |
| (*) = own scope |

---

## Testing Checklist

### Unit Tests
- [ ] `get_today_ist()` returns correct IST date
- [ ] `is_same_day_ist()` correctly matches dates
- [ ] `has_admin_access()` returns true for Admin
- [ ] `has_admin_access()` returns true for is_hr_admin
- [ ] `get_user_display_role()` returns "HR Administrator"
- [ ] Archive filter works with null task_date

### Integration Tests
- [ ] Dashboard shows only today's tasks
- [ ] Archive runs on startup
- [ ] Deleted user cannot login
- [ ] Deleted user hidden from dropdowns
- [ ] HR admin can access admin dashboard
- [ ] Last admin cannot be removed

### Manual QA
- [ ] Create task today, verify in dashboard
- [ ] Create task yesterday, verify NOT in dashboard
- [ ] Create task 15+ days ago, restart, verify archived
- [ ] Delete employee, verify no longer in list
- [ ] Delete employee, try to login as them (fails)
- [ ] Grant HR admin, verify can see admin dashboard
- [ ] Display shows "HR Administrator" for HR admin

---

## Rollback Plan

Each change is independently reversible:

| Change | Rollback Action |
|--------|-----------------|
| 1 - Dashboards | Revert `dashboard.py` to previous version |
| 2 - Archive | Set all `is_archived = false` |
| 3 - User Delete | Set all `is_deleted = false`, `deleted_at = null`, `deleted_by_id = null` |
| 4 - HR Admin | Set all `is_hr_admin = false` |

**No data loss in any scenario.**

---

## File Locations Reference

**Backend:**
```
incident-management/backend/app/
├── models.py                 # Add 6 columns
├── timezone_utils.py         # Add 2 functions
├── security.py               # Add 2 functions, modify 1
├── schemas.py                # Add 1 field
├── migrations.py             # Add 3 migrations
├── main.py                   # Add startup event
├── archive_utils.py          # NEW FILE
├── routes/
│   ├── dashboard.py          # Rewrite
│   ├── users.py              # Add endpoint, add filters
│   ├── branch_manager.py     # Add endpoint
│   └── tasks.py              # Add filters
```

**Frontend:**
```
incident-management/frontend/src/
├── utils/roleHelper.js       # Add 2 functions
├── context/AuthContext.js    # Add method
├── components/
│   ├── AdminRoute.js         # Update check
│   ├── AdminDashboard.js     # Update labels
│   ├── BranchManagerDashboard.js  # Update labels
│   ├── TeamLeadDashboard.js       # Update labels
│   ├── EmployeeDashboard.js       # Update labels
│   ├── MyTasks.js            # Add filter
│   ├── TaskList.js           # Add filter
│   ├── BranchTasks.js        # Add filter
│   ├── BranchEmployees.js    # Add Delete button
│   ├── BranchTeams.js        # Add Delete button (TL)
│   ├── UserManagement.js     # Add HR Admin button
│   └── Profile.js            # Update role display
```

---

## Key Concepts Summary

### IST Timezone
- Database stores UTC
- `get_today_ist()` converts to Asia/Kolkata (UTC+5:30)
- Dashboard filters use IST date for consistency

### Soft-Deletes
- Never hard-delete (preserves foreign keys)
- Set flag to true, keep all data
- Queries filter out flagged records
- Rollback by setting flag to false

### Admin Access Control
- Two-level system: role-based + flag-based
- Admin role = always admin
- is_hr_admin flag = grants admin to non-admin users
- `has_admin_access()` checks both

### Archive Cycle
- Tasks kept for 15 days (0-14)
- Archived on day 15 (cutoff = today - 14 days)
- Runs automatically on startup
- Idempotent (safe to run multiple times)

---

## Common Implementation Patterns

### Pattern 1: Adding IST Filter
```python
from .timezone_utils import get_today_ist
from sqlalchemy import or_, and_, func

today_ist = get_today_ist()

# Include today's tasks
tasks = db.query(Task).filter(
    or_(
        Task.task_date == today_ist,
        and_(Task.task_date == None, func.date(Task.created_at) == today_ist)
    )
)
```

### Pattern 2: Excluding Archived
```python
# Add to all task queries:
.filter(Task.is_archived != True)
```

### Pattern 3: Excluding Deleted Users
```python
# Add to all user queries:
.filter(User.is_deleted != True)
```

### Pattern 4: Admin Access Check
```python
from ..security import has_admin_access

# In endpoint:
if not has_admin_access(current_user):
    raise HTTPException(status_code=403, detail="Admin required")
```

### Pattern 5: Migration Template
```python
def migration_phase_X_description(engine):
    logger.info("Starting migration...")
    
    if not table_exists(engine, "table_name"):
        return
    
    if not column_exists(engine, "table_name", "column_name"):
        add_column_if_missing(engine, "table_name", "column_name", "TYPE", "default")
    
    logger.info("Migration completed")
```

---

**End of Quick Reference**

For full details, see `IMPLEMENTATION_SPECIFICATION.md`

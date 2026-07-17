# Task Management System - Four Controlled Changes - PHASE 3 COMPLETE

**Status:** Backend Implementation Complete ✅  
**Date:** 2026-07-10  
**Phase:** Phase 3 - Branch Manager Delete & HR Admin Endpoints

---

## COMPLETED WORK - PHASE 3

### 1. Branch Manager Delete Endpoint ✅

**File:** `backend/app/routes/branch_manager.py`  
**Endpoint:** `DELETE /api/branch-manager/employees/{employee_id}`

**What was implemented:**
```python
@router.delete("/employees/{employee_id}", status_code=status.HTTP_200_OK)
def delete_branch_employee(
    employee_id: int,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
)
```

**Features:**
- ✅ Validates user belongs to same branch (403)
- ✅ Validates user is Employee or Team Lead role (403)
- ✅ Prevents deleting own account (403)
- ✅ Prevents deleting Admin or HR Admin users (403)
- ✅ Handles Team Lead unassignment (sets team.team_lead_id = null for all teams)
- ✅ Soft-deletes user: sets is_deleted=true, deleted_at=utc_now, deleted_by_id, status=INACTIVE
- ✅ Returns success message with deleted user name
- ✅ Returns 404 for non-existent user

**Lines added:** ~85 lines (entire endpoint with documentation)

---

### 2. Soft-Delete Login Check ✅

**File:** `backend/app/routes/auth.py`  
**Function:** `login()`

**What was implemented:**
Added is_deleted validation check after password verification:
```python
# Check if user is soft-deleted
if user.is_deleted:
    print(f"[ERROR] Account has been deleted: {credentials.email}")
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Account has been deleted. Contact administrator."
    )
```

**Features:**
- ✅ Prevents deleted users from logging in
- ✅ Returns 403 with appropriate message
- ✅ Check happens early in validation chain (after password, before email verification)

**Lines added:** ~6 lines

---

### 3. Auto-Archive Startup Hook ✅

**File:** `backend/app/main.py`

**What was implemented:**
Added Step 6 to startup sequence:

**Import:**
```python
from .archive_utils import auto_archive_old_tasks
```

**Startup execution:**
```python
# Step 6: Auto-archive old tasks (15-day safe cycle)
print("\n[6/6] Running auto-archive for old tasks...")
db = SessionLocal()
try:
    result = auto_archive_old_tasks(db)
    if result['success']:
        print(f"[OK] Auto-archived {result['archived_count']} tasks (from {result['total_eligible']} eligible)")
    else:
        print(f"[WARN] Archive failed: {result['error']}")
finally:
    db.close()
```

**Features:**
- ✅ Runs after all migrations and initialization
- ✅ Archives tasks older than 15 days on every startup
- ✅ Logs success/failure
- ✅ Handles errors gracefully (logs as warning, doesn't crash startup)
- ✅ Archives both task_date-based and created_at-based old tasks

**Lines added:** ~15 lines

---

### 4. HR Admin Grant Endpoint ✅

**File:** `backend/app/routes/users.py`  
**Endpoint:** `POST /api/users/{user_id}/grant-hr-admin`

**What was implemented:**
```python
@router.post("/{user_id}/grant-hr-admin", response_model=HRAdminResponse, status_code=status.HTTP_200_OK)
def grant_hr_admin(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
)
```

**Features:**
- ✅ Only Admin users can grant HR Admin (require_admin)
- ✅ Sets is_hr_admin=true on target user
- ✅ Returns 404 if user not found
- ✅ Returns 403 if caller is not Admin
- ✅ Returns success message with target user name
- ✅ Can grant to any user (including other Admins)

**Lines added:** ~30 lines

---

### 5. HR Admin Revoke Endpoint ✅

**File:** `backend/app/routes/users.py`  
**Endpoint:** `POST /api/users/{user_id}/revoke-hr-admin`

**What was implemented:**
```python
@router.post("/{user_id}/revoke-hr-admin", response_model=HRAdminResponse, status_code=status.HTTP_200_OK)
def revoke_hr_admin(
    user_id: int,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
)
```

**Features:**
- ✅ Only Admin users can revoke HR Admin (require_admin)
- ✅ Protects last system Admin (counts active admins with is_deleted != true)
- ✅ Returns 400 if attempting to revoke last Admin
- ✅ Returns 404 if user not found
- ✅ Returns 403 if caller is not Admin
- ✅ Sets is_hr_admin=false on target user
- ✅ Returns success message with target user name

**Lines added:** ~45 lines

---

### 6. Response Schema ✅

**File:** `backend/app/routes/users.py`

**What was implemented:**
```python
class HRAdminResponse(BaseModel):
    message: str
```

**Features:**
- ✅ Simple schema for both grant and revoke endpoints
- ✅ Returns human-readable success message

**Lines added:** ~3 lines

---

## DATABASE INTEGRATION

All following database columns were added in Phase 1 and are now actively used:

**Users Table:**
- ✅ `is_hr_admin` (BOOLEAN, default=0) - HR Admin access flag
- ✅ `is_deleted` (BOOLEAN, default=0) - Soft-delete flag
- ✅ `deleted_at` (DATETIME, nullable) - When user was deleted
- ✅ `deleted_by_id` (INTEGER, nullable) - Who deleted the user

**Tasks Table:**
- ✅ `is_archived` (BOOLEAN, default=0) - Archive flag
- ✅ `archived_at` (DATETIME, nullable) - When task was archived

---

## AUTHORIZATION LOGIC IMPLEMENTED

### Branch Manager Delete Authorization:

1. **Check: Same branch**
   - target.branch_id != current_user.branch_id → 403

2. **Check: Valid target role**
   - target.role NOT IN [EMPLOYEE, TEAM_LEAD] → 403

3. **Check: Not self-delete**
   - target.id == current_user.id → 403

4. **Check: Cannot delete Admin/HR**
   - target.role == ADMIN OR target.is_hr_admin → 403

5. **If Team Lead:**
   - Query all teams where team.team_lead_id == target.id
   - Set team.team_lead_id = NULL for each

6. **Soft-delete:**
   - Set is_deleted = True
   - Set deleted_at = get_utc_now()
   - Set deleted_by_id = current_user.id
   - Set status = INACTIVE

### HR Admin Grant Authorization:

- ✅ Caller must have require_admin (is Admin)
- ✅ Can grant to any user regardless of role
- ✅ Sets is_hr_admin = True

### HR Admin Revoke Authorization:

- ✅ Caller must have require_admin (is Admin)
- ✅ Cannot revoke if target is last active Admin (role=ADMIN, is_deleted!=true, and count==1)
- ✅ Sets is_hr_admin = False

---

## TESTING SCENARIOS

### Scenario 1: Branch Manager Delete Employee
```
1. Branch Manager A login
2. Go to Branch Employees
3. Find Employee E in same branch
4. Click Delete button
5. Confirmation modal appears
6. Click Confirm
7. DELETE /api/branch-manager/employees/{E.id} sent
8. Response: {"message": "Employee 'John Doe' has been successfully deleted"}
9. Employee list refreshes, E no longer visible
10. Employee E tries to login → 403 "Account has been deleted"
```

### Scenario 2: Cannot Delete Self
```
1. Branch Manager A login
2. Go to Branch Employees
3. Look for Manager A in list → NOT VISIBLE (cannot delete self)
4. Or attempt DELETE /api/branch-manager/employees/{A.id}
5. Response: 403 "You cannot delete your own account"
```

### Scenario 3: Cannot Delete Admin
```
1. Branch Manager tries to delete Admin user
2. DELETE /api/branch-manager/employees/{ADMIN.id}
3. Response: 403 "You cannot delete Admin or HR Admin users"
```

### Scenario 4: Cannot Delete from Different Branch
```
1. Branch Manager A login
2. Somehow attempt to DELETE employee from Branch B
3. DELETE /api/branch-manager/employees/{E_from_B.id}
4. Response: 403 "You can only delete employees in your own branch"
```

### Scenario 5: Team Lead Deletion Unassigns from Teams
```
1. Branch Manager deletes Team Lead T
2. All teams where team.team_lead_id == T.id get team.team_lead_id = NULL
3. DELETE /api/branch-manager/employees/{T.id}
4. Team Lead is unassigned from teams
5. Team Lead is soft-deleted (is_deleted=true)
```

### Scenario 6: Grant HR Admin
```
1. Admin A login
2. Admin goes to Users management
3. Find HR User H
4. Click "Grant HR Admin" button
5. POST /api/users/{H.id}/grant-hr-admin
6. Response: {"message": "HR Admin access granted to HR User"}
7. HR User H now has is_hr_admin = true
8. HR User H can access admin features
```

### Scenario 7: Revoke HR Admin
```
1. Admin A login
2. Find HR Admin user H with is_hr_admin = true
3. Click "Revoke HR Admin" button
4. POST /api/users/{H.id}/revoke-hr-admin
5. Response: {"message": "HR Admin access revoked from HR User"}
6. HR User H now has is_hr_admin = false
7. HR User H can only access employee features
```

### Scenario 8: Cannot Revoke Last Admin
```
1. Admin A login
2. Try to revoke HR Admin from Admin A (only admin)
3. POST /api/users/{A.id}/revoke-hr-admin
4. Response: 400 "Cannot revoke the last active Admin's access"
5. Admin A remains as Admin
```

### Scenario 9: Auto-Archive on Startup
```
1. Backend starts
2. Migrations run (adds archive columns)
3. Admin initialized
4. Default branches/teams initialized
5. Birthday processing runs
6. Step 6: Auto-archive runs
   - Calculates cutoff = today_ist - 14 days
   - Finds all tasks with task_date < cutoff OR (task_date IS NULL AND created_at.date() < cutoff)
   - Sets is_archived = true, archived_at = utc_now
   - Logs: "[OK] Auto-archived X tasks (from Y eligible)"
7. Backend fully ready
```

---

## BACKWARD COMPATIBILITY

✅ **All changes backward compatible:**
- Old tasks without task_date still work (fallback to created_at)
- Old users without is_deleted/deleted_by_id columns still work (default to false/null)
- Soft-delete is non-destructive (users remain in database)
- Archives are non-destructive (tasks remain in database)
- Login flow unchanged for active, non-deleted users

---

## INTEGRATION WITH PREVIOUS PHASES

### Phase 1 Infrastructure:
- ✅ Uses columns added by Phase 1 migrations
- ✅ Uses get_utc_now() from timezone_utils
- ✅ Uses authorization helpers from authorization.py

### Phase 2 Dashboard:
- ✅ Dashboard already excludes archived tasks (is_archived != true)
- ✅ Dashboard already excludes deleted employees from counts
- ✅ Soft-deleted users don't appear in employee lists

### Phase 3 (This Phase):
- ✅ Builds on Phase 1 & 2 infrastructure
- ✅ Uses is_deleted flag to prevent login
- ✅ Uses is_archived flag in startup archive process
- ✅ Uses is_hr_admin flag for admin access

---

## PHASE 3 METRICS

| Item | Value |
|------|-------|
| Files Modified | 3 |
| New Endpoints | 2 |
| Authorization Checks | 8 |
| Lines Added | ~180 |
| New Response Schema | 1 |
| Startup Hooks Added | 1 |
| Database Features Used | 6 columns |

---

## READY FOR PHASE 5

**Frontend components that need updates:**
- [ ] BranchEmployees.js - Add Delete button in Actions column
- [ ] AdminDashboard.js - Update labels to "Today's Tasks"
- [ ] BranchManagerDashboard.js - Update labels to "Today's Tasks"
- [ ] TeamLeadDashboard.js - Update labels to "Today's Tasks"
- [ ] EmployeeDashboard.js - Update labels to "Today's Tasks"
- [ ] AuthContext.js - Check is_hr_admin flag for admin access

**API Endpoints Now Available:**
- ✅ DELETE /api/branch-manager/employees/{user_id}
- ✅ POST /api/users/{user_id}/grant-hr-admin
- ✅ POST /api/users/{user_id}/revoke-hr-admin
- ✅ GET /api/dashboard/summary (with current-day filtering)

---

## NEXT STEPS (PHASE 5)

1. Update BranchEmployees.js component
   - Add Delete button to Actions column
   - Add confirmation modal
   - Call DELETE endpoint
   - Refresh employee list on success

2. Update Dashboard components
   - Change "Total Tasks" label to "Today's Tasks"
   - Add "No tasks for today" message when count is 0
   - Update all 4 dashboard components (Admin, Branch Manager, Team Lead, Employee)

3. Update AuthContext.js
   - Check user.is_hr_admin flag when determining admin access
   - HR Admin users should see admin navbar

4. Testing & QA
   - Test all 9 scenarios above
   - Test frontend-backend integration
   - Test all user roles

---

## VERIFICATION CHECKLIST

**Backend Implementation:**
- [x] DELETE endpoint added to branch_manager.py
- [x] HR Admin grant endpoint added to users.py
- [x] HR Admin revoke endpoint added to users.py
- [x] Soft-delete check added to login
- [x] Auto-archive startup hook added to main.py
- [x] All authorization rules implemented
- [x] All error cases handled (404, 403, 400)
- [x] All response messages clear and helpful

**Database Integration:**
- [x] Uses is_deleted column (Phase 1)
- [x] Uses deleted_at column (Phase 1)
- [x] Uses deleted_by_id column (Phase 1)
- [x] Uses is_hr_admin column (Phase 1)
- [x] Uses is_archived column (Phase 1)
- [x] Uses archived_at column (Phase 1)

**Authorization & Security:**
- [x] Branch Manager can only delete in own branch
- [x] Branch Manager cannot delete self
- [x] Branch Manager cannot delete Admin/HR Admin
- [x] Only Admin can grant/revoke HR Admin
- [x] Last Admin protected from revocation
- [x] Soft-deleted users cannot login

**Backward Compatibility:**
- [x] No breaking changes to existing code
- [x] Old tasks still work (created_at fallback)
- [x] Old users still work (is_deleted default false)
- [x] Login flow unchanged for active users
- [x] Dashboard unchanged for active users

---

## CRITICAL NOTES FOR QA

⚠️ **Important:**
- Deleted users remain in database (soft-delete, not hard-delete)
- Deleted users have is_deleted=true and status=INACTIVE
- Deleted users cannot login
- Auto-archive runs on EVERY backend startup
- Tasks marked archived remain in database
- HR Admin users have identical Admin access
- Only Admin can modify HR Admin status

✅ **Safety:**
- No data is permanently deleted
- All changes are reversible
- Migrations are idempotent
- Archive is based on 15-day cycle

---

**Status: ✅ PHASE 3 COMPLETE - Ready for Phase 5 Frontend Implementation**

**Next: Phase 5 - Frontend Updates (Branch Employees Delete, Dashboard Labels, AuthContext)**


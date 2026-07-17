# Implementation Summary - Four Controlled Changes

**Date:** 2026-07-10 IST  
**Status:** Specification Complete - Ready for Code Implementation

---

## Quick Overview

This document summarizes the four controlled changes. **See IMPLEMENTATION_SPECIFICATION.md for detailed implementation guide.**

### Change 1: Current-Day Dashboard Data
Show only today's tasks (IST timezone) on all role dashboards.
- **Impact:** Dashboard counts filtered by `task_date == today_ist OR (task_date null AND created_at.date() == today_ist)`
- **Files:** `timezone_utils.py` (new functions), `dashboard.py` (rewrite), frontend dashboards (update labels)
- **Timeline:** 2-3 days

### Change 2: 15-Day Safe Archive Cycle
Soft-delete tasks older than 15 days, exclude from all views.
- **Database:** Add `is_archived` (BOOLEAN), `archived_at` (DATETIME) to tasks
- **Logic:** Automatic archival on startup for tasks with `task_date < today_ist - 14 days`
- **Files:** `models.py` (add columns), `migrations.py` (add migration), `archive_utils.py` (new file), all task views (add filter)
- **Timeline:** 2-3 days

### Change 3: Branch Manager Delete User
Branch Managers can soft-delete Employee/Team Lead from own branch.
- **Database:** Add `is_deleted` (BOOLEAN), `deleted_at` (DATETIME), `deleted_by_id` (INTEGER) to users
- **Endpoint:** `DELETE /api/branch-manager/employees/{user_id}`
- **Files:** `models.py`, `migrations.py`, `security.py` (check is_deleted on login), `branch_manager.py` (new endpoint), `BranchEmployees.js` (add delete button)
- **Timeline:** 1-2 days

### Change 4: HR Admin-Equivalent Access
HR users can be granted Admin-level access.
- **Database:** Add `is_hr_admin` (BOOLEAN) to users
- **Helper:** `has_admin_access(user) → role==Admin OR is_hr_admin==true`
- **Endpoint:** `POST /api/admin/users/{user_id}/grant-hr-admin` (toggle)
- **Display:** Show "HR Administrator" for HR users with admin access
- **Files:** `models.py`, `migrations.py`, `security.py` (helper functions), `users.py` (new endpoint), frontend role checking (use helper), `AdminRoute.js`
- **Timeline:** 1-2 days

---

## Database Schema Changes

### New Columns (6 total)

| Table | Column | Type | Purpose |
|-------|--------|------|---------|
| tasks | is_archived | BOOLEAN | Archive flag (soft-delete) |
| tasks | archived_at | DATETIME | When archived |
| users | is_deleted | BOOLEAN | Soft-delete flag |
| users | deleted_at | DATETIME | When deleted |
| users | deleted_by_id | INTEGER | Who deleted (FK to users.id) |
| users | is_hr_admin | BOOLEAN | HR admin access flag |

### No Breaking Changes
- All new columns have safe defaults (false/null)
- All changes are backward compatible
- Existing queries still work (filters are additive)

---

## Backend Implementation Checklist

### Phase 1: Timezone Foundation (Change 1)
- [ ] Add `get_today_ist()` to `timezone_utils.py`
- [ ] Add `is_same_day_ist()` to `timezone_utils.py`
- [ ] Rewrite `dashboard.py` with IST-based filtering
- [ ] Update task list endpoints to exclude archived tasks

### Phase 2: Archive System (Change 2)
- [ ] Add `is_archived`, `archived_at` columns to Task model
- [ ] Create `migration_phase_4_task_archive_columns()` in `migrations.py`
- [ ] Create `archive_utils.py` with archival logic
- [ ] Add `auto_archive_old_tasks()` call to startup
- [ ] Add archive filter to all task queries

### Phase 3: User Soft-Delete (Change 3)
- [ ] Add `is_deleted`, `deleted_at`, `deleted_by_id` columns to User model
- [ ] Create `migration_phase_5_user_soft_delete_columns()` in `migrations.py`
- [ ] Update `get_current_user()` to check `is_deleted`
- [ ] Add `DELETE /api/branch-manager/employees/{user_id}` endpoint
- [ ] Update user list queries to exclude deleted users

### Phase 4: HR Admin Access (Change 4)
- [ ] Add `is_hr_admin` column to User model
- [ ] Create `migration_phase_6_hr_admin_access()` in `migrations.py`
- [ ] Add `has_admin_access()` helper to `security.py`
- [ ] Add `get_user_display_role()` helper to `security.py`
- [ ] Add `POST /api/admin/users/{user_id}/grant-hr-admin` endpoint
- [ ] Update `UserResponse` schema with `is_hr_admin`
- [ ] Replace `require_admin` checks with `has_admin_access()` on admin routes

---

## Frontend Implementation Checklist

### Phase 1: Dashboards (Change 1)
- [ ] Update AdminDashboard to show "Today's Tasks"
- [ ] Update BranchManagerDashboard to show "Today's Tasks"
- [ ] Update TeamLeadDashboard to show "Today's Tasks"
- [ ] Update EmployeeDashboard to show "Today's Tasks"
- [ ] Add "No tasks for today" empty state to all dashboards

### Phase 2: Archive Filtering (Change 2)
- [ ] Update MyTasks to filter `!task.is_archived`
- [ ] Update TaskList to filter `!task.is_archived`
- [ ] Update BranchTasks to filter `!task.is_archived`
- [ ] Update all task display components

### Phase 3: Employee Deletion (Change 3)
- [ ] Add Delete button to BranchEmployees list
- [ ] Add confirmation modal before deletion
- [ ] Call `DELETE /api/branch-manager/employees/{id}`
- [ ] Show error/success messages
- [ ] Refresh employee list after deletion

### Phase 4: HR Admin UI (Change 4)
- [ ] Add `isAdminUser()` helper to `roleHelper.js`
- [ ] Add `getDisplayRole()` helper to `roleHelper.js`
- [ ] Update `AuthContext.js` with `isAdminUser()` method
- [ ] Update `AdminRoute.js` to use `isAdminUser()`
- [ ] Add Grant/Revoke HR Admin button to UserManagement
- [ ] Update Profile display to show "HR Administrator"

---

## Migration Strategy

### Database Migrations (Auto-executed on startup)

1. **Phase 4:** Add `is_archived`, `archived_at` to tasks
   - Idempotent, safe to run multiple times
   - No data loss

2. **Phase 5:** Add `is_deleted`, `deleted_at`, `deleted_by_id` to users
   - Idempotent, safe
   - New columns default to safe values (false/null)

3. **Phase 6:** Add `is_hr_admin` to users
   - Idempotent, safe
   - Defaults to false (no access change)

### Deployment Steps

1. Pull latest code with all migration files
2. Run backend (migrations auto-execute)
3. Verify migrations succeeded in logs
4. Test each change per Testing Strategy
5. Deploy to production (changes are backward compatible)

---

## Authorization Matrix

| Feature | Admin | HR Admin | Branch Manager | Team Lead | Employee |
|---------|-------|----------|-----------------|-----------|----------|
| View today's tasks | ✓ | ✓ | ✓ (own branch) | ✓ (own team) | ✓ (assigned) |
| Delete employee | - | - | ✓ (own branch) | - | - |
| Grant HR admin | ✓ | - | - | - | - |
| View admin dashboard | ✓ | ✓ | - | - | - |
| Archive management | (automatic) | (automatic) | (automatic) | (automatic) | (automatic) |

---

## Testing Quick Start

### Unit Tests to Create
```python
# timezone_utils.py
test_get_today_ist()
test_is_same_day_ist()

# security.py
test_has_admin_access_for_admin()
test_has_admin_access_for_hr_admin()
test_has_admin_access_for_non_admin()

# archive_utils.py
test_auto_archive_old_tasks()
test_is_task_archivable()
```

### Integration Tests to Create
```python
# Change 1: Dashboards
test_admin_dashboard_shows_todays_tasks_only()
test_employee_dashboard_filters_by_assignment()

# Change 2: Archive
test_tasks_older_than_15_days_archived()
test_archived_tasks_excluded_from_dashboard()

# Change 3: User Delete
test_branch_manager_can_delete_employee()
test_deleted_user_cannot_login()
test_deleted_user_hidden_from_dropdowns()

# Change 4: HR Admin
test_hr_admin_can_access_admin_dashboard()
test_cannot_remove_last_system_admin()
```

### Manual QA Test Cases (by change)

**Change 1 - Current-Day Dashboards:**
1. Create task with today's date
2. Create task with yesterday's date
3. Login as each role
4. Verify only today's task appears in dashboard

**Change 2 - Archive:**
1. Create task dated 2026-06-25 (15+ days ago)
2. Restart backend
3. Verify task not in dashboard
4. Query DB directly, verify `is_archived=true`

**Change 3 - User Deletion:**
1. Create Employee in Branch 1
2. Login as Branch Manager in Branch 1
3. Delete employee
4. Verify no longer in list
5. Try to login as deleted employee (should fail)

**Change 4 - HR Admin:**
1. Create user "HR Manager" with is_hr_admin=false
2. Verify cannot access admin dashboard
3. Grant HR admin access
4. Verify can access admin dashboard
5. Verify profile shows "HR Administrator"

---

## Risk Assessment

### Low Risk Changes
- **Change 1 (Dashboards):** Dashboard data reduction is UI-only, doesn't affect data integrity
- **Change 4 (HR Admin):** Just a new access control flag, no data changes

### Medium Risk Changes
- **Change 2 (Archive):** Soft-delete is safe, but must verify all queries exclude archived tasks
- **Change 3 (User Delete):** Soft-delete is safe, but must verify deleted users can't login

### Mitigation
- All changes use soft-delete (data recovery possible)
- All changes add to existing columns (no existing data deleted)
- All changes backward compatible (can rollback by setting flags to false)

---

## Rollback Plan

If critical issues found:

**Change 1 Rollback:**
- Revert `dashboard.py` to previous version
- All tasks appear in dashboards again (no data loss)

**Change 2 Rollback:**
- Set `is_archived=false` for all tasks
- All tasks appear in views again (no data loss)

**Change 3 Rollback:**
- Set `is_deleted=false`, `deleted_at=null`, `deleted_by_id=null` for all users
- All users can login again (no data loss)

**Change 4 Rollback:**
- Set `is_hr_admin=false` for all users
- HR users lose admin access (no data loss)

**No scenario causes data loss or corruption.**

---

## Estimated Timeline

| Phase | Effort | Duration | Blockers |
|-------|--------|----------|----------|
| Change 1 | 10 hours | 2-3 days | None |
| Change 2 | 8 hours | 2 days | None |
| Change 3 | 6 hours | 1-2 days | None |
| Change 4 | 6 hours | 1-2 days | None |
| Testing | 12 hours | 2-3 days | Change order |
| **Total** | **42 hours** | **1-2 weeks** | None |

---

## Key Files to Create/Modify

**New Files:**
- `backend/app/archive_utils.py`

**Modified Backend Files:**
- `backend/app/models.py` (add 6 columns)
- `backend/app/timezone_utils.py` (add 2 functions)
- `backend/app/routes/dashboard.py` (rewrite)
- `backend/app/routes/users.py` (add endpoint)
- `backend/app/routes/branch_manager.py` (add endpoint)
- `backend/app/routes/tasks.py` (add filters)
- `backend/app/security.py` (add helpers, modify get_current_user)
- `backend/app/schemas.py` (add field)
- `backend/app/migrations.py` (add 3 migrations)
- `backend/app/main.py` (add startup call)

**Modified Frontend Files:**
- `frontend/src/components/AdminDashboard.js`
- `frontend/src/components/BranchManagerDashboard.js`
- `frontend/src/components/TeamLeadDashboard.js`
- `frontend/src/components/EmployeeDashboard.js`
- `frontend/src/components/MyTasks.js`
- `frontend/src/components/TaskList.js`
- `frontend/src/components/BranchTasks.js`
- `frontend/src/components/BranchEmployees.js`
- `frontend/src/components/UserManagement.js`
- `frontend/src/components/Profile.js`
- `frontend/src/context/AuthContext.js`
- `frontend/src/components/AdminRoute.js`
- `frontend/src/utils/roleHelper.js` (or create if missing)

---

## Next Steps

1. **Review:** Senior developer reviews this specification
2. **Approve:** Sign off on approach and timeline
3. **Implement:** Follow detailed specs in IMPLEMENTATION_SPECIFICATION.md
4. **Test:** Execute all unit, integration, and manual tests
5. **Review:** Code review before merge
6. **Deploy:** Follow deployment checklist
7. **Monitor:** Watch for issues in first week of production

---

## Questions & Clarifications Needed

Before implementation starts:

1. **Timezone:** Confirm IST (Asia/Kolkata) is correct? Or should it be configurable?
2. **Archive:** 15 days = keep for 14 days, archive on day 15? (Confirmed in spec)
3. **Task History:** Should archived tasks be visible to admin in separate "Archive" view? (Optional, not in MVP)
4. **HR Admin:** Can HR Admin manage other HR Admins? Or only System Admin? (Only System Admin in spec)
5. **Delete Users:** Should deletion be audited/logged? (Logged via deleted_by_id in spec)

---

**Document Complete**

See `IMPLEMENTATION_SPECIFICATION.md` for full technical details.

All sections cross-referenced and ready for implementation.

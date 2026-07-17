# Four Controlled Changes - Quick Start Implementation Guide

**Current Status:** Phase 1 Complete (Database & Infrastructure)  
**Next:** Phase 2 (Dashboard APIs)

---

## QUICK COPY-PASTE SNIPPETS

### 1. Dashboard Query Pattern (Use in dashboard.py)

```python
from datetime import date
from sqlalchemy import or_, and_, func
from .timezone_utils import get_today_ist
from .models import Task, TaskState

today_ist = get_today_ist()

# Base filter for all dashboards
today_tasks = db.query(Task).filter(
    or_(
        Task.task_date == today_ist,  # New-style: explicit task_date
        and_(
            Task.task_date == None,
            func.date(Task.created_at) == today_ist  # Old-style fallback
        )
    ),
    Task.is_archived != True  # Exclude archived
)

# Then apply role-specific filter
admin_today_tasks = today_tasks  # All tasks

branch_manager_today_tasks = today_tasks.filter(
    Task.branch_id == current_user.branch_id
)

team_lead_today_tasks = today_tasks.filter(
    Task.team_id == current_user.team_id
)

employee_today_tasks = today_tasks.filter(
    Task.assigned_to_id == current_user.id
)
```

### 2. Branch Manager Delete Endpoint (Add to branch_manager.py)

```python
from fastapi import APIRouter, Depends, HTTPException, status
from .authorization import can_manage_user

@router.delete("/employees/{user_id}", status_code=status.HTTP_200_OK)
def delete_employee(
    user_id: int,
    current_user: User = Depends(require_branch_manager),
    db: Session = Depends(get_db),
):
    """Delete (soft) an employee or team lead in Branch Manager's branch"""
    
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    if not can_manage_user(current_user, target_user):
        raise HTTPException(status_code=403, detail="Cannot delete this user")
    
    # If target is Team Lead, unassign from team
    if target_user.role.value == "Team Lead":
        teams = db.query(Team).filter(Team.team_lead_id == user_id).all()
        for team in teams:
            team.team_lead_id = None
    
    # Soft delete
    from .timezone_utils import get_utc_now
    target_user.is_deleted = True
    target_user.deleted_at = get_utc_now()
    target_user.deleted_by_id = current_user.id
    target_user.status = UserStatus.INACTIVE
    
    db.add(target_user)
    db.commit()
    
    return {"message": f"User {target_user.full_name} has been deleted"}
```

### 3. HR Admin Endpoints (Add to users.py or admin routes)

```python
from .authorization import has_admin_access

@router.post("/users/{user_id}/grant-hr-admin", status_code=status.HTTP_200_OK)
def grant_hr_admin(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Admin grants HR Admin access to a user"""
    
    if not has_admin_access(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    target_user.is_hr_admin = True
    db.add(target_user)
    db.commit()
    
    return {"message": f"HR Admin access granted to {target_user.full_name}"}


@router.post("/users/{user_id}/revoke-hr-admin", status_code=status.HTTP_200_OK)
def revoke_hr_admin(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Admin revokes HR Admin access from a user"""
    
    if not has_admin_access(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")
    
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Protect last admin
    admin_count = db.query(User).filter(
        User.role == UserRole.ADMIN,
        User.is_deleted != True
    ).count()
    
    if target_user.role == UserRole.ADMIN and admin_count == 1:
        raise HTTPException(status_code=400, detail="Cannot revoke last admin")
    
    target_user.is_hr_admin = False
    db.add(target_user)
    db.commit()
    
    return {"message": f"HR Admin access revoked from {target_user.full_name}"}
```

### 4. Startup Integration (In main.py or startup.py)

```python
from .archive_utils import auto_archive_old_tasks
from .database import SessionLocal

# After migrations run, before app.run()
def startup_event():
    db = SessionLocal()
    try:
        result = auto_archive_old_tasks(db)
        if result['success']:
            logger.info(f"✓ Auto-archived {result['archived_count']} tasks")
        else:
            logger.error(f"✗ Archive failed: {result['error']}")
    finally:
        db.close()
```

### 5. Frontend Dashboard Update (React)

```javascript
// AdminDashboard.js
useEffect(() => {
  const fetchDashboard = async () => {
    try {
      const response = await fetch('/api/dashboard/summary', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      // Now data has: today_total_tasks, today_new, today_in_progress, today_closed
      setDashboard({
        ...data,
        totalLabel: "Today's Tasks",
        noDataMessage: "No tasks for today"
      });
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    }
  };
  fetchDashboard();
}, []);

return (
  <div className="dashboard">
    <h2>{dashboard.totalLabel}</h2>
    {dashboard.today_total_tasks === 0 ? (
      <p>{dashboard.noDataMessage}</p>
    ) : (
      <>
        <div>Total: {dashboard.today_total_tasks}</div>
        <div>In Progress: {dashboard.today_in_progress}</div>
        <div>Completed: {dashboard.today_closed}</div>
      </>
    )}
  </div>
);
```

### 6. Frontend Branch Employees Delete (React)

```javascript
// In BranchEmployees.js Actions column
<button 
  className="delete-button" 
  onClick={() => handleDeleteEmployee(emp.id)}
>
  🗑️ Delete
</button>

// Handler
const handleDeleteEmployee = async (employeeId) => {
  const confirmed = window.confirm(
    "Are you sure you want to delete this employee account? They will no longer be able to log in."
  );
  
  if (!confirmed) return;
  
  try {
    const response = await fetch(
      `/api/branch-manager/employees/${employeeId}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }
    );
    
    if (response.ok) {
      alert('Employee deleted successfully');
      // Refresh employee list
      fetchEmployees();
    } else {
      alert('Failed to delete employee');
    }
  } catch (error) {
    console.error('Delete failed:', error);
    alert('Error deleting employee');
  }
};
```

---

## COMMON MISTAKES TO AVOID

❌ **DON'T** forget `.value` when accessing Enum  
✅ **DO** use: `user.role.value` or `str(user.role)`

❌ **DON'T** forget to exclude `is_archived = True` tasks  
✅ **DO** add: `.filter(Task.is_archived != True)` to all task queries

❌ **DON'T** use UTC time for IST checks  
✅ **DO** use: `get_today_ist()` not `get_today_utc()`

❌ **DON'T** hard-delete users when soft-delete exists  
✅ **DO** set: `is_deleted = True`, `deleted_at = now()`, `status = INACTIVE`

❌ **DON'T** grant HR Admin by team name check  
✅ **DO** use: `has_admin_access()` helper function

❌ **DON'T** allow Branch Manager to delete Admin/HR Admin  
✅ **DO** check: `can_manage_user()` returns False

---

## TESTING SCENARIOS

### Scenario 1: Current-Day Dashboard
1. Create task with today's task_date
2. Create task with yesterday's task_date
3. Admin dashboard shows only today's task ✓

### Scenario 2: Archive Cycle
1. Manually update task: `is_archived = true`, `archived_at = now()`
2. Refresh dashboard → task disappears ✓

### Scenario 3: Branch Manager Delete
1. Login as Branch Manager
2. Find Employee in same branch
3. Click Delete → confirmation modal
4. Confirm → user deleted, can't login ✓

### Scenario 4: HR Admin Access
1. Admin grants HR Admin to HR user
2. HR user sees admin navbar ✓
3. Admin revokes HR Admin
4. HR user sees employee navbar ✓

---

## VERIFICATION CHECKLIST

After implementing each change:

- [ ] Database columns exist (check SQLite schema)
- [ ] Migrations run without errors (check logs on startup)
- [ ] API endpoint responds correctly (test with curl/Postman)
- [ ] Frontend displays new data (check dashboard)
- [ ] Authorization works (try unauthorized access)
- [ ] Soft-delete prevents login (try logging in as deleted user)
- [ ] Archived tasks hidden (verify in task lists)

---

## ESTIMATED TIME PER PHASE

- Phase 2 (Dashboards): 4-6 hours
- Phase 3 (Delete API): 2-3 hours  
- Phase 4 (HR Admin): 1-2 hours
- Phase 5 (Frontend): 4-6 hours
- Phase 6 (Testing): 8-10 hours

**Total: ~23-31 hours for all remaining phases**

---

## FILE LOCATIONS (READY TO EDIT)

✅ **Already Done:**
- `/backend/app/models.py` - Columns added
- `/backend/app/timezone_utils.py` - IST functions added
- `/backend/app/migrations.py` - Migrations added
- `/backend/app/archive_utils.py` - NEW file
- `/backend/app/authorization.py` - NEW file

⏳ **Next to Edit:**
- `/backend/app/routes/dashboard.py` - Add IST filtering
- `/backend/app/routes/branch_manager.py` - Add delete endpoint
- `/backend/app/routes/users.py` - Add HR Admin endpoints
- `/backend/app/main.py` - Add startup hook
- `/frontend/src/components/AdminDashboard.js` - Update labels
- `/frontend/src/components/BranchEmployees.js` - Add Delete button

---

**Start with Phase 2: Dashboard APIs**


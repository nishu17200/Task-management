# Phase 5 Frontend - Quick Start Guide

**Phases 1-4 Complete:** All backend endpoints ready ✅  
**Your Task:** Implement frontend for 4 controlled changes

---

## ENDPOINTS NOW AVAILABLE

### 1. Delete Employee (Branch Manager)
```
DELETE /api/branch-manager/employees/{user_id}

Response: {
  "message": "Employee 'John Doe' has been successfully deleted"
}

Status Codes:
- 200: Success
- 403: Cannot manage this user (different branch, wrong role, self-delete, Admin/HR)
- 404: User not found
```

### 2. Grant HR Admin
```
POST /api/users/{user_id}/grant-hr-admin

Response: {
  "message": "HR Admin access granted to HR User"
}

Status Codes:
- 200: Success
- 403: Caller not Admin
- 404: User not found
```

### 3. Revoke HR Admin
```
POST /api/users/{user_id}/revoke-hr-admin

Response: {
  "message": "HR Admin access revoked from HR User"
}

Status Codes:
- 200: Success
- 400: Cannot revoke last Admin
- 403: Caller not Admin
- 404: User not found
```

### 4. Dashboard Summary (Existing, Updated)
```
GET /api/dashboard/summary

Returns current-day tasks only (IST timezone):
{
  "role": "Admin" or "Branch Manager" or "Team Lead" or "Employee",
  "today_total_tasks": 5,
  "today_new": 2,
  "today_in_progress": 2,
  "today_closed": 1,
  ...role-specific fields...
}

Status Codes:
- 200: Success
- 401: Not authenticated
- 400: Missing required role assignment
```

---

## TASKS FOR PHASE 5

### Task 1: BranchEmployees.js - Add Delete Button

**File:** `frontend/src/components/BranchEmployees.js`

**Changes:**
1. Import fetch utilities (if not already imported)
2. In Actions column (where other buttons are), add Delete button:
   ```javascript
   <button 
     onClick={() => handleDeleteEmployee(emp.id, emp.full_name)}
     className="btn btn-danger btn-sm"
     title="Delete this employee"
   >
     🗑️ Delete
   </button>
   ```

3. Add handler function in component:
   ```javascript
   const handleDeleteEmployee = async (employeeId, employeeName) => {
     // Confirmation modal
     const confirmed = window.confirm(
       `Are you sure you want to delete ${employeeName}? ` +
       "They will no longer be able to log in. This action cannot be undone."
     );
     
     if (!confirmed) return;
     
     try {
       const response = await fetch(
         `/api/branch-manager/employees/${employeeId}`,
         {
           method: 'DELETE',
           headers: { 
             'Authorization': `Bearer ${token}` 
           }
         }
       );
       
       if (response.ok) {
         const data = await response.json();
         alert(`✓ ${data.message}`);
         // Refresh employee list
         fetchEmployees();
       } else {
         const error = await response.json();
         alert(`✗ Error: ${error.detail || 'Failed to delete employee'}`);
       }
     } catch (error) {
       console.error('Delete failed:', error);
       alert('Error deleting employee. Check console.');
     }
   };
   ```

**Result:** Delete button visible, confirmation modal, proper error handling

---

### Task 2: Dashboard Components - Update Labels

**Files to Update:**
- `frontend/src/components/AdminDashboard.js`
- `frontend/src/components/BranchManagerDashboard.js`
- `frontend/src/components/TeamLeadDashboard.js`
- `frontend/src/components/EmployeeDashboard.js`

**Changes in Each File:**
1. Find the part that displays task counts (usually a summary card or stats section)
2. Change label from "Total Tasks" to "Today's Tasks"
3. Add empty state: If `today_total_tasks === 0`, show "No tasks for today"

**Before:**
```javascript
<div className="stat">
  <h3>Total Tasks</h3>
  <p>{dashboard.today_total_tasks}</p>
</div>
```

**After:**
```javascript
{dashboard.today_total_tasks === 0 ? (
  <div className="stat">
    <p className="no-data">No tasks for today</p>
  </div>
) : (
  <div className="stat">
    <h3>Today's Tasks</h3>
    <p>{dashboard.today_total_tasks}</p>
    {/* Rest of breakdown */}
    <div className="breakdown">
      <span>New: {dashboard.today_new}</span>
      <span>In Progress: {dashboard.today_in_progress}</span>
      <span>Completed: {dashboard.today_closed}</span>
    </div>
  </div>
)}
```

**Result:** Clear today's task focus, empty state handled

---

### Task 3: AuthContext.js - Check HR Admin Flag

**File:** `frontend/src/context/AuthContext.js`

**Current Admin Check (probably looks like):**
```javascript
const isAdmin = user?.role === 'Admin';
```

**Updated Admin Check:**
```javascript
const isAdmin = user?.role === 'Admin' || user?.is_hr_admin === true;
```

**Where to Make This Change:**
- In AuthContext provider
- In any conditional that checks admin access
- In navbar rendering logic (show admin nav if isAdmin)
- In route guards (protect admin-only pages)

**Result:** HR Admin users see admin navbar and access admin features

---

## IMPLEMENTATION CHECKLIST

### BranchEmployees.js
- [ ] Delete button added to Actions column
- [ ] Button has clear styling (red/danger color recommended)
- [ ] Confirmation modal shows employee name
- [ ] Confirmation message is clear and warns it's permanent for login
- [ ] Handler calls DELETE /api/branch-manager/employees/{id}
- [ ] Authorization header included (Bearer token)
- [ ] Success: Shows message and refreshes list
- [ ] Error (403): Shows "Cannot manage this user"
- [ ] Error (404): Shows "User not found"
- [ ] Error (other): Shows generic error message

### Dashboard Components (4 files)
- [ ] "Total Tasks" changed to "Today's Tasks"
- [ ] Empty state: "No tasks for today" when count is 0
- [ ] Works for Admin (all system tasks)
- [ ] Works for Branch Manager (branch tasks)
- [ ] Works for Team Lead (team tasks)
- [ ] Works for Employee (assigned tasks)
- [ ] Styling clean and readable

### AuthContext.js
- [ ] isAdmin check includes is_hr_admin flag
- [ ] HR Admin users see admin navbar
- [ ] HR Admin users see admin-only pages
- [ ] HR Admin users see admin-only features
- [ ] Regular users cannot access admin features

---

## TESTING CHECKLIST

### Branch Manager Delete
- [ ] Branch Manager logs in
- [ ] Goes to Branch Employees
- [ ] Clicks Delete on an employee
- [ ] Confirmation modal appears with employee name
- [ ] Cancels confirmation → nothing happens
- [ ] Confirms deletion → success message
- [ ] Employee list refreshes without the deleted employee
- [ ] Deleted employee tries to login → "Account has been deleted"

### Branch Manager Cannot Delete
- [ ] Cannot see own name in list (self-delete protection)
- [ ] Cannot delete Admin users (403)
- [ ] Cannot delete HR Admin users (403)
- [ ] Cannot delete employees from other branches (403)
- [ ] Cannot delete Team Leads from other branches (403)

### Dashboard Labels
- [ ] Admin dashboard shows "Today's Tasks"
- [ ] Admin shows "No tasks for today" when empty
- [ ] Branch Manager dashboard shows "Today's Tasks"
- [ ] Team Lead dashboard shows "Today's Tasks"
- [ ] Employee dashboard shows "Today's Tasks"
- [ ] All breakdowns (New/In Progress/Closed) still show

### HR Admin Access
- [ ] Admin grants HR Admin to HR user
- [ ] HR Admin user logs in and sees admin navbar
- [ ] Admin revokes HR Admin from HR user
- [ ] HR Admin user logs in and sees employee navbar
- [ ] Admin cannot revoke HR from last Admin (error message)

---

## ERROR HANDLING GUIDE

### 403 Forbidden (Cannot Delete)
**Show to user:**
```
"Cannot delete this user. Reasons may include:
- They are from a different branch
- They are an Admin or HR Admin user
- You are trying to delete your own account"
```

### 400 Bad Request (Last Admin)
**Show to user:**
```
"Cannot revoke this access - they are the last active Admin."
```

### 404 Not Found
**Show to user:**
```
"Employee not found. They may have been deleted already."
```

### 401 Unauthorized
**Show to user:**
```
"Your session expired. Please log in again."
```

### Network Error
**Show to user:**
```
"Network error. Check your connection and try again."
```

---

## CODE PATTERNS TO FOLLOW

### Using Bearer Token
```javascript
const token = localStorage.getItem('accessToken');

const response = await fetch('/api/endpoint', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(data)
});
```

### Error Handling
```javascript
try {
  const response = await fetch(url, options);
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || `HTTP ${response.status}`);
  }
  
  const data = await response.json();
  return data;
} catch (error) {
  console.error('Error:', error);
  setError(error.message);
}
```

### Confirmation Modal
```javascript
const confirmed = window.confirm(
  'Are you sure? This action cannot be undone.'
);

if (!confirmed) return; // Do nothing
// Proceed with deletion...
```

---

## QUICK REFERENCE

### API Response Formats

**Delete Success:**
```json
{
  "message": "Employee 'John Doe' has been successfully deleted"
}
```

**Error:**
```json
{
  "detail": "You can only delete employees in your own branch"
}
```

**Dashboard:**
```json
{
  "role": "Branch Manager",
  "branch_id": 1,
  "branch_name": "North Branch",
  "today_total_tasks": 5,
  "today_new": 2,
  "today_in_progress": 2,
  "today_closed": 1,
  "total_teams_in_branch": 3,
  "total_employees_in_branch": 15
}
```

---

## COMMON MISTAKES TO AVOID

❌ **DON'T** use hardcoded employee ID in button (use from data)  
✅ **DO** use `emp.id` from the employee object

❌ **DON'T** forget Bearer token in Authorization header  
✅ **DO** always include `Authorization: Bearer ${token}`

❌ **DON'T** show generic "Error" message  
✅ **DO** show error.detail from response

❌ **DON'T** refresh entire page after delete  
✅ **DO** refresh just the employee list via fetchEmployees()

❌ **DON'T** hardcode label strings  
✅ **DO** make label strings dynamic or use constants

❌ **DON'T** forget async/await  
✅ **DO** properly handle promises in fetch

---

## ESTIMATED TIMES

- BranchEmployees.js Delete: 30 minutes
- Dashboard 4 components: 30 minutes
- AuthContext.js: 15 minutes
- Testing all features: 60 minutes
- **Total: ~2 hours**

---

## SUPPORT & REFERENCE

**Full Documentation:** IMPLEMENTATION_PHASE_3_COMPLETE.md  
**Testing Scenarios:** IMPLEMENTATION_PHASE_3_COMPLETE.md (9 scenarios)  
**Authorization Rules:** SESSION_SUMMARY_2026-07-10.md  
**Code Patterns:** IMPLEMENTATION_QUICK_START.md

---

**Ready to Start Phase 5?** ✅

1. Read this document
2. Read testing scenarios in IMPLEMENTATION_PHASE_3_COMPLETE.md
3. Start with BranchEmployees.js (Delete button)
4. Move to Dashboards (4 label updates)
5. Update AuthContext (HR Admin check)
6. Test all features
7. Done!

**Questions?** Check IMPLEMENTATION_PHASE_3_COMPLETE.md for detailed context.


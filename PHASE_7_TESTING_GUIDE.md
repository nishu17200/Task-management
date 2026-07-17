# PHASE 7: Task Assignment Flow - Testing Guide

---

## Quick Start Commands

### Terminal 1: Start Backend
```bash
cd "C:\Users\Lenovo\Desktop\Task Management\incident-management\backend"
python -m uvicorn app.main:app --reload
```

### Terminal 2: Start Frontend
```bash
cd "C:\Users\Lenovo\Desktop\Task Management\incident-management\frontend"
npm run dev
```

Access application: `http://localhost:3000`

---

## Test Scenarios

### Scenario 1: Team Lead Assigns Task

**Setup:**
- Team Lead user with branch_id and team_id assigned
- At least 1 Employee in same branch and team

**Steps:**
1. Login as Team Lead
2. Should see "Assign Task" in sidebar menu
3. Navigate to `/assign-task`
4. Verify Branch and Team fields show read-only values
5. Verify "Assigned Employee" dropdown shows only team employees
6. Fill in:
   - Task Title: "Review Code Changes"
   - Description: "Review pull request #123 for quality"
   - Assigned Employee: Select employee from dropdown
7. Click "Assign Task"
8. Should see success message
9. Should see task appear in Team Tasks table
10. Status should show as "New"

**Expected Result:** ✅ Task created with status NEW

---

### Scenario 2: Team Lead Views Team Tasks

**Setup:**
- Team Lead has at least 1 assigned task

**Steps:**
1. Login as Team Lead
2. Go to `/assign-task`
3. Scroll down to "Team Tasks" section
4. Verify table shows:
   - Task Title
   - Description
   - Assigned To (employee name)
   - Status (New/In Progress/etc)
   - Created Date

**Expected Result:** ✅ All assigned tasks display with correct data

---

### Scenario 3: Employee Cannot Access Assignment

**Setup:**
- Employee user logged in

**Steps:**
1. Login as Employee
2. Should NOT see "Assign Task" in sidebar
3. Try navigating directly to `/assign-task`
4. Should see "Access Denied" message

**Expected Result:** ✅ Access denied message shows

---

### Scenario 4: Branch Manager Cannot Access Assignment

**Setup:**
- Branch Manager user logged in

**Steps:**
1. Login as Branch Manager
2. Should NOT see "Assign Task" in sidebar
3. Try navigating directly to `/assign-task`
4. Should redirect or show access denied

**Expected Result:** ✅ Access denied message shows

---

### Scenario 5: Form Validation

**Setup:**
- Team Lead on `/assign-task` page

**Steps:**
1. Leave Task Title empty, try submit
   - Expected: Error "Task Title is required"
2. Fill Title, leave Description empty, try submit
   - Expected: Error "Description is required"
3. Fill Title & Description, leave Employee empty, try submit
   - Expected: Error "Assigned Employee is required"
4. Fill all fields, submit
   - Expected: Task created successfully

**Expected Result:** ✅ All validations work

---

### Scenario 6: Cannot Assign to Wrong Team

**Setup:**
- Team Lead in Team A
- Employee in Team B

**Steps:**
1. Try to create task via API with employee from Team B
```bash
curl -X POST http://localhost:8000/api/tasks/assign \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{"title":"Test","description":"Test","assigned_to_id":<EMPLOYEE_ID_FROM_TEAM_B>}'
```

**Expected Result:** ✅ Error: "Can only assign tasks to employees in your own team"

---

### Scenario 7: Cannot Assign to Non-Employee

**Setup:**
- Team Lead in Team A
- Admin user

**Steps:**
1. Try to create task via API with Admin as assigned_to_id
```bash
curl -X POST http://localhost:8000/api/tasks/assign \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{"title":"Test","description":"Test","assigned_to_id":<ADMIN_ID>}'
```

**Expected Result:** ✅ Error: "Can only assign tasks to employees"

---

### Scenario 8: Non-Team Lead Cannot Assign

**Setup:**
- Employee user logged in

**Steps:**
1. Try to POST /api/tasks/assign with valid data
```bash
curl -X POST http://localhost:8000/api/tasks/assign \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <EMPLOYEE_TOKEN>" \
  -d '{"title":"Test","description":"Test","assigned_to_id":5}'
```

**Expected Result:** ✅ Error 403: "You do not have permission to assign tasks."

---

### Scenario 9: Unauthenticated Request

**Steps:**
1. Try to POST /api/tasks/assign without token
```bash
curl -X POST http://localhost:8000/api/tasks/assign \
  -H "Content-Type: application/json" \
  -d '{"title":"Test","description":"Test","assigned_to_id":5}'
```

**Expected Result:** ✅ Error 401: Unauthorized

---

### Scenario 10: Responsive Design

**Setup:**
- Team Lead on `/assign-task`

**Steps:**
1. Test on desktop (1200px+)
   - Form on left, tasks table on right
2. Test on tablet (768px)
   - Form and table should stack
3. Test on mobile (480px)
   - Form and table should be single column
   - Dropdown and inputs should be readable
   - Submit button should be clickable

**Expected Result:** ✅ Layout adapts to screen size

---

## Regression Testing

### Existing Functionality Should Still Work

**Login:**
- [ ] Admin login still works
- [ ] Employee login still works
- [ ] Team Lead login still works
- [ ] Branch Manager login still works

**Dashboard:**
- [ ] Admin dashboard loads
- [ ] Employee dashboard loads
- [ ] Team Lead dashboard loads
- [ ] Branch Manager dashboard loads

**Management Pages:**
- [ ] User Management works
- [ ] Branch Management works
- [ ] Team Management works

**Task Pages:**
- [ ] Create Task still works
- [ ] All Tasks still works
- [ ] Task Send still works
- [ ] Task Received still works

**Other Modules:**
- [ ] Birthday Calendar unchanged
- [ ] Attendance unchanged
- [ ] Daily Work unchanged

---

## API Testing (via Postman or cURL)

### 1. Assign Task

```bash
curl -X POST http://localhost:8000/api/tasks/assign \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TEAM_LEAD_TOKEN>" \
  -d '{
    "title": "Review Database Schema",
    "description": "Review and optimize database schema for performance",
    "assigned_to_id": 5
  }'
```

**Expected Status:** 200 OK  
**Check Response:** Includes task with state="New"

---

### 2. Get Team Tasks

```bash
curl -X GET http://localhost:8000/api/tasks/team \
  -H "Authorization: Bearer <TEAM_LEAD_TOKEN>"
```

**Expected Status:** 200 OK  
**Check Response:** List of tasks with enriched data

---

### 3. Get Team Employees

```bash
curl -X GET http://localhost:8000/api/tasks/team-employees \
  -H "Authorization: Bearer <TEAM_LEAD_TOKEN>"
```

**Expected Status:** 200 OK  
**Check Response:** List of active employees in team

---

## Database Verification

### Check Tasks Were Created

```sql
-- SQLite query
SELECT id, title, description, state, branch_id, team_id, created_by_id, assigned_to_id, created_at
FROM tasks
WHERE state = 'New'
ORDER BY created_at DESC
LIMIT 5;
```

**Expected:** New Phase 7 tasks appear with:
- state = 'New'
- branch_id = Team Lead's branch
- team_id = Team Lead's team
- created_by_id = Team Lead's ID

---

## Checklist Summary

**Backend:**
- [ ] Backend starts without errors
- [ ] POST /api/tasks/assign works for Team Lead
- [ ] GET /api/tasks/team returns team tasks
- [ ] GET /api/tasks/team-employees returns employees
- [ ] Role validation working (403 for non-Team Lead)
- [ ] Team membership validation working
- [ ] Employee role validation working
- [ ] Task created with correct status (NEW)

**Frontend:**
- [ ] Assign Task page loads for Team Lead
- [ ] Form fields display correctly
- [ ] Branch/Team fields are read-only
- [ ] Employee dropdown shows only team members
- [ ] Form validation works
- [ ] Success message shows after assignment
- [ ] Team Tasks table displays
- [ ] Status badges show correct colors
- [ ] Menu shows "Assign Task" for Team Lead only

**Regression:**
- [ ] All existing features still work
- [ ] No data lost
- [ ] Database intact
- [ ] No new errors in console

---

*Testing Guide for Phase 7*  
*Last Updated: 2026-07-08*

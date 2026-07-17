# PHASE 8: Employee Start/Complete Task - Testing Guide

---

## Quick Start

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

Access: `http://localhost:3000`

---

## Test Scenarios

### Scenario 1: Employee Views Assigned Tasks

**Setup:**
- Employee user logged in
- At least 1 task assigned to employee with status NEW

**Steps:**
1. Login as Employee
2. Should see "My Tasks" in sidebar
3. Navigate to /my-tasks
4. Verify page shows assigned task
5. Verify columns: Title, Description, Status, Start Time, End Time, Time Taken, Actions

**Expected Result:** ✅ Task displays with "Assigned" status and "Start" button

---

### Scenario 2: Employee Starts Task

**Setup:**
- Employee on /my-tasks page
- Task with status NEW (ASSIGNED)

**Steps:**
1. View assigned task in table
2. Verify Status shows "🆕 Assigned"
3. Verify "▶️ Start" button visible
4. Click "Start Task" button
5. Button should show loading indicator (⏳)
6. Success message should appear
7. Table should refresh
8. Status should now show "⚙️ In Progress"
9. "Start" button should be gone
10. "✅ Complete" button should appear
11. Start Time should show current datetime

**Expected Result:** ✅ Task status changed to IN_PROGRESS, buttons updated

---

### Scenario 3: Employee Completes Task

**Setup:**
- Task with status IN_PROGRESS
- Employee assigned to task
- Start Time is populated

**Steps:**
1. View in-progress task in My Tasks table
2. Verify Status shows "⚙️ In Progress"
3. Verify "✅ Complete" button visible
4. Click "Complete Task" button
5. Button shows loading indicator
6. Success message appears
7. Table refreshes
8. Status should now show "✅ Completed"
9. "Complete" button should be gone
10. "✓ Completed" label should appear
11. End Time should show current datetime
12. Time Taken should show calculated duration (e.g., "1h 30m")

**Expected Result:** ✅ Task status changed to CLOSED, duration calculated

---

### Scenario 4: Duration Calculation

**Setup:**
- Task started at 10:00:00
- Task completed at 10:45:00

**Steps:**
1. Complete the task
2. Actual Time Taken = 2700 seconds (45 minutes)
3. Frontend displays as "45m"
4. For tasks over 1 hour: "1h 15m"
5. For tasks under 1 minute: "1m"
6. For uncompleted tasks: "N/A"

**Expected Result:** ✅ Duration formatted correctly

---

### Scenario 5: Cannot Start Completed Task

**Setup:**
- Task with status CLOSED (Completed)

**Steps:**
1. Try to view complete task in My Tasks
2. Should show "✓ Completed" label
3. No Start/Complete buttons visible
4. Try POST /api/tasks/{id}/start via API
```bash
curl -X PATCH http://localhost:8000/api/tasks/1/start \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{}'
```

**Expected Result:** ✅ Error: "Completed task cannot be started again" or "Task has already been started"

---

### Scenario 6: Cannot Complete Without Start

**Setup:**
- Task with status NEW (ASSIGNED)
- start_time is null

**Steps:**
1. Try to call complete API without starting first
```bash
curl -X PATCH http://localhost:8000/api/tasks/1/complete \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{}'
```

**Expected Result:** ✅ Error: "Task must be started before completion"

---

### Scenario 7: Cannot Start Twice

**Setup:**
- Task already started (start_time populated)

**Steps:**
1. Try to call start API again
```bash
curl -X PATCH http://localhost:8000/api/tasks/1/start \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{}'
```

**Expected Result:** ✅ Error: "Task has already been started"

---

### Scenario 8: Cannot Complete Twice

**Setup:**
- Task already completed (state = CLOSED)

**Steps:**
1. Try to call complete API again
```bash
curl -X PATCH http://localhost:8000/api/tasks/1/complete \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{}'
```

**Expected Result:** ✅ Error: "Task has already been completed"

---

### Scenario 9: Employee Cannot Access Other's Tasks

**Setup:**
- Employee A assigned to Task 1
- Employee B tries to access Task 1

**Steps:**
1. Login as Employee B
2. Try to start Task 1 (assigned to Employee A)
```bash
curl -X PATCH http://localhost:8000/api/tasks/1/start \
  -H "Authorization: Bearer <EMPLOYEE_B_TOKEN>" \
  -d '{}'
```

**Expected Result:** ✅ Error 403: "Only assigned employee can start this task"

---

### Scenario 10: Non-Employee Cannot Start/Complete

**Setup:**
- Admin or Team Lead tries to start employee task

**Steps:**
1. Login as Admin/Team Lead
2. Try to start task via API
```bash
curl -X PATCH http://localhost:8000/api/tasks/1/start \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -d '{}'
```

**Expected Result:** ✅ Error 403 (if not assigned) or works (if assigned, though unusual)

---

### Scenario 11: Real-Time Refresh

**Setup:**
- Employee A on /my-tasks
- Team Lead or Admin assigns new task to Employee A

**Steps:**
1. Employee A has /my-tasks open
2. Team Lead assigns new task to Employee A via /assign-task
3. Wait up to 5 seconds
4. New task appears in Employee A's table

**Expected Result:** ✅ Table auto-refreshes and shows new task

---

### Scenario 12: Responsive Design

**Setup:**
- Employee on /my-tasks page

**Steps:**
1. Test on desktop (1200px+)
   - Table displays all columns
   - Buttons clearly visible
2. Test on tablet (768px)
   - Table adapts to 2-column layout
   - Columns scaled appropriately
3. Test on mobile (480px)
   - Table scrolls horizontally
   - Buttons still clickable
   - Font readable

**Expected Result:** ✅ Layout adapts to all screen sizes

---

## API Testing

### Get My Tasks
```bash
curl http://localhost:8000/api/tasks/my-tasks \
  -H "Authorization: Bearer <TOKEN>"
```

Expected: List of tasks assigned to current user with all fields populated

### Start Task
```bash
curl -X PATCH http://localhost:8000/api/tasks/1/start \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{}'
```

Expected: Task with state="In Progress", start_time populated

### Complete Task
```bash
curl -X PATCH http://localhost:8000/api/tasks/1/complete \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{}'
```

Expected: Task with state="Closed", end_time and actual_time_taken_seconds populated

---

## Regression Testing

**All existing functionality should still work:**

- [ ] Admin login and admin functions
- [ ] Team Lead login and assignment
- [ ] Employee login
- [ ] All dashboards
- [ ] User Management
- [ ] Branch Management
- [ ] Team Management
- [ ] Birthday Calendar
- [ ] Attendance
- [ ] All existing tasks preserved
- [ ] All existing users preserved
- [ ] Database integrity

---

## Complete Test Workflow

### 1. Setup Phase
```
- Backend running on :8000
- Frontend running on :3000
- 1 Team Lead user with branch & team
- 1 Employee user with branch & team (in same team)
```

### 2. Assignment Phase
```
Team Lead:
1. Login as Team Lead
2. Go to /assign-task
3. Assign task to Employee
4. Verify task created with state=NEW
```

### 3. Employee Start Phase
```
Employee:
1. Login as Employee
2. Go to /my-tasks
3. Verify task visible with "Start" button
4. Click "Start"
5. Verify state changed to IN_PROGRESS
6. Verify start_time populated
```

### 4. Employee Complete Phase
```
Employee:
1. Same session /my-tasks
2. Verify task shows "Complete" button
3. Click "Complete"
4. Verify state changed to CLOSED
5. Verify end_time populated
6. Verify actual_time_taken_seconds calculated
```

### 5. Verification Phase
```
Database check:
SELECT id, title, state, start_time, end_time, actual_time_taken_seconds
FROM tasks
WHERE assigned_to_id = <EMPLOYEE_ID>
ORDER BY id DESC
LIMIT 5;
```

All completed tasks should show:
- state = 'Closed'
- start_time populated
- end_time populated
- actual_time_taken_seconds > 0

---

## Checklist Summary

**Backend:**
- [ ] Backend starts without errors
- [ ] GET /api/tasks/my-tasks returns own tasks
- [ ] PATCH /api/tasks/{id}/start works
- [ ] PATCH /api/tasks/{id}/complete works
- [ ] Time calculation correct
- [ ] Permission validation working
- [ ] Error messages clear

**Frontend:**
- [ ] /my-tasks loads for Employee
- [ ] Table displays all tasks
- [ ] Start button works on NEW tasks
- [ ] Complete button works on IN_PROGRESS tasks
- [ ] Completed label shown on CLOSED tasks
- [ ] Duration formats correctly
- [ ] Success/error messages show
- [ ] Menu shows "My Tasks" for Employee

**Regression:**
- [ ] All existing features work
- [ ] No data lost
- [ ] Database intact
- [ ] No console errors

---

*Testing Guide for Phase 8*  
*Last Updated: 2026-07-08*

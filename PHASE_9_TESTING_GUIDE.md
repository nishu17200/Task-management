# PHASE 9: Role-Based Task Analysis - Testing Guide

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

Access: `http://localhost:3000`

---

## Backend API Testing

### Test as Admin

#### Get Summary
```bash
curl http://localhost:8000/api/task-analysis/summary \
  -H "Authorization: Bearer <ADMIN_TOKEN>"
```
**Expected:** Full system summary with total/assigned/in_progress/completed counts

#### Get Branch-wise
```bash
curl http://localhost:8000/api/task-analysis/branch-wise \
  -H "Authorization: Bearer <ADMIN_TOKEN>"
```
**Expected:** Array of branches with task analysis

#### Get Team-wise
```bash
curl http://localhost:8000/api/task-analysis/team-wise \
  -H "Authorization: Bearer <ADMIN_TOKEN>"
```
**Expected:** Array of teams with branch and task analysis

#### Get Task List
```bash
curl http://localhost:8000/api/task-analysis/task-list \
  -H "Authorization: Bearer <ADMIN_TOKEN>"
```
**Expected:** Array of tasks with title, status, time data

### Test as Branch Manager

#### Get Summary (own branch)
```bash
curl http://localhost:8000/api/task-analysis/summary \
  -H "Authorization: Bearer <BRANCH_MANAGER_TOKEN>"
```
**Expected:** Summary for own branch only

#### Get Team-wise (own branch)
```bash
curl http://localhost:8000/api/task-analysis/team-wise \
  -H "Authorization: Bearer <BRANCH_MANAGER_TOKEN>"
```
**Expected:** Only teams from own branch

#### Try Branch-wise (should fail)
```bash
curl http://localhost:8000/api/task-analysis/branch-wise \
  -H "Authorization: Bearer <BRANCH_MANAGER_TOKEN>"
```
**Expected:** 403 Forbidden

### Test as Team Lead

#### Get Summary (own team)
```bash
curl http://localhost:8000/api/task-analysis/summary \
  -H "Authorization: Bearer <TEAM_LEAD_TOKEN>"
```
**Expected:** Summary for own team only

#### Get My Team
```bash
curl http://localhost:8000/api/task-analysis/my-team \
  -H "Authorization: Bearer <TEAM_LEAD_TOKEN>"
```
**Expected:** Own team analysis with name and metrics

#### Try Team-wise (should fail)
```bash
curl http://localhost:8000/api/task-analysis/team-wise \
  -H "Authorization: Bearer <TEAM_LEAD_TOKEN>"
```
**Expected:** 403 Forbidden

### Test as Employee

#### Try Summary (should fail)
```bash
curl http://localhost:8000/api/task-analysis/summary \
  -H "Authorization: Bearer <EMPLOYEE_TOKEN>"
```
**Expected:** 403 Forbidden

#### Try Any Analysis Endpoint
```bash
curl http://localhost:8000/api/task-analysis/<any-endpoint> \
  -H "Authorization: Bearer <EMPLOYEE_TOKEN>"
```
**Expected:** 403 Forbidden on all analysis endpoints

---

## Frontend UI Testing

### Admin Task Analysis

**Test:** Login as Admin
1. Navigate to `http://localhost:3000`
2. Login with admin credentials
3. Verify "Task Analysis" appears in sidebar menu
4. Click "Task Analysis"

**Expected:**
- Page loads at `/task-analysis`
- Title shows "📊 Task Analysis"
- Summary cards display: Total, Assigned, In Progress, Completed, Total Time
- Branch-wise table shows all branches
- Team-wise table shows all teams across all branches
- No Pending/Overdue metrics visible

**Verify Summary Card Values:**
- Total Tasks = sum of all task counts
- Assigned = count where state = "New"
- In Progress = count where state = "In Progress"
- Completed = count where state = "Closed"
- Total Time = formatted duration from actual_time_taken_seconds

**Verify Table Data:**
- Branch names displayed correctly
- Team names displayed correctly
- Task counts match calculated values
- Time formats correctly (e.g., "1h 30m", "45m", "N/A")

### Branch Manager Access Test

**Test:** Try accessing Task Analysis as Branch Manager
1. Login as Branch Manager
2. Navigate to `/task-analysis` directly
3. Or try sidebar if menu item appears (should not)

**Expected:**
- Access denied message appears
- OR redirects back to dashboard
- Menu does NOT show "Task Analysis"

### Team Lead Access Test

**Test:** Try accessing Task Analysis as Team Lead
1. Login as Team Lead
2. Navigate to `/task-analysis` directly

**Expected:**
- Access denied message appears
- Menu does NOT show "Task Analysis"

### Employee Access Test

**Test:** Try accessing Task Analysis as Employee
1. Login as Employee
2. Try `/task-analysis` route
3. Try calling `/api/task-analysis/summary` API

**Expected:**
- Access denied page displayed
- API returns 403 Forbidden
- Menu does NOT show "Task Analysis"

---

## Duration Formatting Test

**Test Values:**
- 0 seconds → "N/A"
- 600 seconds (10 min) → "10m"
- 1800 seconds (30 min) → "30m"
- 3600 seconds (1 hour) → "1h"
- 5400 seconds (1.5 hours) → "1h 30m"
- 7200 seconds (2 hours) → "2h"
- 7800 seconds (2h 10m) → "2h 10m"

**Verify:**
- All durations format correctly in cards and tables
- "N/A" for zero or null values

---

## Metrics Verification

### Correct Status Mapping
- NEW tasks → "Assigned" count
- IN_PROGRESS tasks → "In Progress" count
- CLOSED tasks → "Completed" count

### Time Calculation
- Total time = sum of all actual_time_taken_seconds
- Average time = total / completed_task_count
- If completed = 0, average = 0
- null values treated as 0

### Excluded Metrics
- ✅ No Pending count
- ✅ No Overdue count
- ✅ No Priority data
- ✅ No Due Date data
- ✅ No Estimated Time
- ✅ No Employee Performance scores

---

## Responsive Design Test

### Desktop (1200px+)
- Summary cards: 5 columns
- Tables: Full width with horizontal scroll if needed
- All text readable
- Hover effects work

### Tablet (768px)
- Summary cards: 3 columns, then wrap
- Tables: Reduced padding, text smaller
- Horizontal scroll on tables if needed
- Touch-friendly buttons

### Mobile (480px)
- Summary cards: 1-2 columns
- Tables: Compact, horizontal scroll
- Font sizes adjusted
- Button/link tap targets: 44px+ minimum

---

## Regression Testing

Verify all existing features still work:

- [ ] Login still works for all roles
- [ ] Admin login/management unchanged
- [ ] Branch Management accessible and working
- [ ] Team Management accessible and working
- [ ] User Management accessible and working
- [ ] Dashboards load and display correctly
- [ ] Task assignment by Team Lead still works
- [ ] Employee Start/Complete still works
- [ ] Employee My Tasks page unchanged
- [ ] Birthday Calendar unchanged
- [ ] Attendance module unchanged
- [ ] No data loss in database
- [ ] No error logs in console

---

## Dark Theme Verification

- Background gradient: Dark blue tones
- Text: Light gray/cyan
- Cards: Dark gradient with cyan borders
- Tables: Dark background with cyan headers
- Hover: Glow effect on cards/rows
- Status colors: Assigned (blue), In Progress (yellow), Completed (green)

---

## Complete Test Workflow

### 1. Backend Setup
1. Start backend server
2. Verify "Database tables ready" in console
3. Test API endpoints with curl

### 2. Frontend Setup
1. Start frontend dev server
2. Clear browser cache
3. Open http://localhost:3000

### 3. Admin Flow
1. Login as Admin
2. Navigate to Task Analysis
3. Verify all data loads
4. Verify summary cards match expectations
5. Verify tables sort and display correctly
6. Verify duration formatting

### 4. Permission Tests
1. Test Branch Manager access (should deny)
2. Test Team Lead access (should deny)
3. Test Employee access (should deny)
4. Verify menu items appear/disappear correctly

### 5. Data Integrity
1. Verify no data modified
2. Check database for any changes (should be read-only)
3. Verify all existing features still work

### 6. Edge Cases
1. Empty branches (should show 0 values)
2. Branches with no teams (should show)
3. Teams with no tasks (should show 0)
4. Tasks with null start_time/end_time (should handle)
5. Tasks with null actual_time_taken_seconds (should show N/A)

---

## Success Criteria

✅ All APIs return correct data for each role  
✅ Admin sees full system analysis  
✅ Branch Manager/Team Lead/Employee denied appropriately  
✅ Summary cards calculate correctly  
✅ Tables display all data  
✅ Duration formats correctly  
✅ Status shows only Assigned/In Progress/Completed  
✅ No Pending/Overdue/Priority/Due Date visible  
✅ Responsive on all screen sizes  
✅ All existing features unchanged  
✅ No data loss  
✅ Dark theme applied  

---

*Testing Guide for Phase 9*  
*Last Updated: 2026-07-08*

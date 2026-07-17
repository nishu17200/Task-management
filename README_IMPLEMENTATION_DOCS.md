# Implementation Documentation Index

**Project:** Task Management System - Four Controlled Changes  
**Date:** 2026-07-10  
**Status:** Specification Complete - Ready for Implementation

---

## Document Overview

Three comprehensive documents guide the implementation of four controlled changes to the Task Management System backend and frontend.

### 1. **IMPLEMENTATION_SUMMARY.md** (START HERE)
**Best For:** Quick overview, executive summary, project planning

**Contains:**
- One-paragraph summary of each change
- Database schema changes table
- Backend/frontend checklist
- Estimated timeline (42 hours total)
- Risk assessment and rollback plan
- Quick answers to common questions

**Read Time:** 10-15 minutes

**Use When:** You need to understand the big picture before diving into details

---

### 2. **IMPLEMENTATION_SPECIFICATION.md** (MAIN REFERENCE)
**Best For:** Implementation guidance, detailed technical specs, reference during coding

**Contains:**
- Detailed requirements for each of 4 changes
- Database schema specifications with exact column names/types
- Line-by-line guidance for each file to modify
- Pseudo-code showing filtering logic
- Authorization rules for each change
- Testing strategy (unit, integration, manual)
- Edge cases and safety considerations
- API endpoint specifications
- Migration implementation details

**Structure:** 
- Change 1: Current-Day Dashboards (Lines 71-270)
- Change 2: 15-Day Archive Cycle (Lines 271-526)
- Change 3: Branch Manager Delete User (Lines 527-783)
- Change 4: HR Admin Access (Lines 784-1061)
- Integration Notes (Lines 1062-1250)
- Appendices A-C (Lines 1251-end)

**Read Time:** 1-2 hours (for one change), 3-4 hours (all changes)

**Use When:** Implementing code, need exact specifications

---

### 3. **CHANGES_QUICK_REFERENCE.md** (QUICK LOOKUP)
**Best For:** Quick lookup during implementation, code review checklist

**Contains:**
- One-page summary per change
- Key logic code snippets (ready to adapt)
- File-by-file change matrix
- Common implementation patterns
- Migration execution order
- Testing checklist
- Rollback procedures
- File locations reference

**Read Time:** 5 minutes (per change), 15 minutes (all changes)

**Use When:** You need quick facts while coding

---

## Which Document to Read?

```
START HERE:
├─ Just getting familiar with changes?
│  └─ Read: IMPLEMENTATION_SUMMARY.md (10-15 min)
│
├─ Ready to implement a change?
│  ├─ 1. Read relevant section in IMPLEMENTATION_SPECIFICATION.md (30-60 min)
│  ├─ 2. Use CHANGES_QUICK_REFERENCE.md for quick lookup (5 min)
│  ├─ 3. Code the change
│  └─ 4. Come back to SPECIFICATION for testing strategy
│
├─ Doing code review?
│  └─ Use CHANGES_QUICK_REFERENCE.md checklist (5-10 min)
│
└─ Need quick answers during implementation?
   └─ Use CHANGES_QUICK_REFERENCE.md patterns section (5 min)
```

---

## The Four Changes at a Glance

| # | Name | Effort | Duration | Files | Complexity |
|---|------|--------|----------|-------|------------|
| 1 | Current-Day Dashboards | 10h | 2-3d | Backend: 3, Frontend: 4 | Low |
| 2 | 15-Day Archive Cycle | 8h | 2d | Backend: 8, Frontend: 3 | Medium |
| 3 | Branch Manager Delete User | 6h | 1-2d | Backend: 5, Frontend: 2 | Low |
| 4 | HR Admin Access | 6h | 1-2d | Backend: 5, Frontend: 7 | Low |
| Testing | 12h | 2-3d | - | - | High |
| **TOTAL** | **42h** | **1-2 weeks** | **34 files** | - | - |

---

## Key Database Changes

**6 new columns across 2 tables:**

```sql
-- Tasks table (2 columns for archive)
ALTER TABLE tasks ADD COLUMN is_archived BOOLEAN DEFAULT 0;
ALTER TABLE tasks ADD COLUMN archived_at DATETIME;

-- Users table (4 columns for delete + HR admin)
ALTER TABLE users ADD COLUMN is_deleted BOOLEAN DEFAULT 0;
ALTER TABLE users ADD COLUMN deleted_at DATETIME;
ALTER TABLE users ADD COLUMN deleted_by_id INTEGER;
ALTER TABLE users ADD COLUMN is_hr_admin BOOLEAN DEFAULT 0;
```

**All changes:**
- Backward compatible (defaults are safe)
- Soft-delete based (no data loss)
- Automatically migrated on startup
- Fully reversible

---

## File Modification Summary

**Backend: 11 files to create/modify**
- models.py (add 6 columns to 2 tables)
- timezone_utils.py (add 2 functions)
- security.py (add 2 functions, modify 1)
- schemas.py (add 1 field to 1 schema)
- migrations.py (add 3 migrations)
- main.py (add 1 startup event)
- routes/dashboard.py (rewrite entire file)
- routes/users.py (add 1 endpoint, add filters)
- routes/branch_manager.py (add 1 endpoint)
- routes/tasks.py (add filters to multiple endpoints)
- archive_utils.py (CREATE NEW FILE)

**Frontend: 13 files to modify**
- Dashboard components (4): Update labels & empty state
- Task components (3): Add archive filter
- Management components (3): Add delete/HR admin UI
- Route/Context (2): Update admin access checks
- Utilities (1): Add helper functions

---

## Implementation Sequence Recommended

### Phase 1: Foundation (Change 1 + Change 2 basis)
**Duration:** 2 days
1. Add timezone functions to `timezone_utils.py`
2. Add columns to Task model (is_archived, archived_at)
3. Create migration for Task columns
4. Test timezone logic

**Deliverable:** Backend can calculate IST date and store archive flags

### Phase 2: Archive System (Change 2)
**Duration:** 2 days
1. Create `archive_utils.py` with archival logic
2. Add archive call to startup
3. Update all task queries with archive filter
4. Test archival and filtering

**Deliverable:** Old tasks automatically archived, excluded from views

### Phase 3: Dashboard Filtering (Change 1)
**Duration:** 2 days
1. Rewrite `dashboard.py` with IST filtering
2. Update frontend dashboard components
3. Update task list endpoints
4. Test each role's dashboard

**Deliverable:** Dashboards show only today's tasks per IST

### Phase 4: User Soft-Delete (Change 3)
**Duration:** 1-2 days
1. Add columns to User model (is_deleted, deleted_at, deleted_by_id)
2. Create migration for User columns
3. Update get_current_user() to check is_deleted
4. Add DELETE endpoint to branch_manager.py
5. Update user list queries
6. Add frontend Delete button
7. Test deletion workflow

**Deliverable:** Branch Managers can delete employees, login prevented for deleted users

### Phase 5: HR Admin Access (Change 4)
**Duration:** 1-2 days
1. Add is_hr_admin column to User model
2. Create migration for User column
3. Add helper functions to security.py
4. Add POST endpoint for grant/revoke
5. Update all admin checks to use has_admin_access()
6. Update frontend admin route checking
7. Add UI for grant/revoke
8. Test HR admin access

**Deliverable:** HR users can be granted admin-level access

### Phase 6: Testing & QA (All Changes)
**Duration:** 2-3 days
1. Unit tests for all new functions
2. Integration tests for each change
3. Manual QA per test script
4. Cross-browser testing (if applicable)
5. Load testing (if applicable)
6. Documentation review

**Deliverable:** All changes verified working end-to-end

### Phase 7: Deployment
**Duration:** 1 day
1. Code review of all changes
2. Deployment to staging
3. Smoke testing in staging
4. Deployment to production
5. Post-deployment monitoring

**Deliverable:** All changes live in production, no issues

---

## Testing Strategy Overview

### Unit Tests
```python
# Add to backend/tests/test_timezone.py
def test_get_today_ist(): ...
def test_is_same_day_ist(): ...

# Add to backend/tests/test_security.py
def test_has_admin_access(): ...
def test_get_user_display_role(): ...

# Add to backend/tests/test_archive.py
def test_auto_archive_old_tasks(): ...
```

### Integration Tests
```python
# Add to backend/tests/test_dashboards.py
def test_admin_dashboard_today_only(): ...
def test_employee_dashboard_assigned_only(): ...

# Add to backend/tests/test_archive.py
def test_archived_tasks_excluded(): ...

# Add to backend/tests/test_user_delete.py
def test_branch_manager_delete_employee(): ...
def test_deleted_user_cannot_login(): ...

# Add to backend/tests/test_hr_admin.py
def test_hr_admin_can_access_admin_dashboard(): ...
```

### Manual QA Test Scripts
See IMPLEMENTATION_SPECIFICATION.md sections 1.7, 2.8, 3.8, 4.8 for detailed test cases per change.

---

## Backward Compatibility

All changes are **100% backward compatible:**

✓ Existing queries still work (new filters are additive)
✓ New columns have safe defaults (false/null)
✓ No data is deleted (soft-deletes only)
✓ Existing logins still work (new checks are additive)
✓ No API breaking changes (new fields are optional)

**Rollback:** Each change can be independently rolled back by setting flags to false.

---

## Risk Assessment

### Low Risk (Changes 1 & 4)
- Change 1: Dashboard data filtering (UI-only, no data changes)
- Change 4: HR admin flag (new access control, no data changes)
- **Mitigation:** Test dashboard views, verify role checks work

### Medium Risk (Changes 2 & 3)
- Change 2: Task archival (soft-delete, but must exclude from all queries)
- Change 3: User deletion (soft-delete, but must prevent login)
- **Mitigation:** Comprehensive search for all queries, add filter consistently

### Overall Risk: **LOW**
- All soft-deletes (reversible)
- All backward compatible
- Extensive test coverage
- Clear rollback procedures

---

## Timeline & Resources

**Total Effort:** 42 hours (~1 week for 1 developer)

**Resource Requirements:**
- 1 Backend Developer (30 hours)
- 1 Frontend Developer (10 hours)
- 1 QA Engineer (2 days)
- 1 Code Reviewer (4 hours)

**Critical Path:** Backend migrations must complete before frontend testing

**No Blockers:** All changes are independent and can be worked in parallel after foundation phase

---

## Quick Checklist for Implementer

### Before You Start
- [ ] Read IMPLEMENTATION_SUMMARY.md (10-15 min)
- [ ] Read relevant Change section in IMPLEMENTATION_SPECIFICATION.md (30-60 min)
- [ ] Review CHANGES_QUICK_REFERENCE.md for your change (5 min)
- [ ] Set up development environment (git branch, test DB)

### During Implementation
- [ ] Follow exact specifications from IMPLEMENTATION_SPECIFICATION.md
- [ ] Use patterns from CHANGES_QUICK_REFERENCE.md
- [ ] Write unit tests as you code
- [ ] Run existing tests to verify no regression
- [ ] Commit frequently with descriptive messages

### Before Code Review
- [ ] Verify all tests pass (unit + integration)
- [ ] Run manual QA test cases from spec
- [ ] Check file list against spec completeness
- [ ] Update any documentation
- [ ] Self-review code against patterns

### Code Review Checklist
Use CHANGES_QUICK_REFERENCE.md section "File Changes" table to verify:
- [ ] All files in list have been modified
- [ ] All functions/endpoints added
- [ ] All filters added to queries
- [ ] All migrations created
- [ ] Tests written and passing
- [ ] Error handling complete
- [ ] Authorization checks present

---

## Getting Help

**Questions about requirements?**
→ See IMPLEMENTATION_SPECIFICATION.md sections 1.1-4.1 (Requirements)

**Questions about implementation?**
→ See IMPLEMENTATION_SPECIFICATION.md sections 1.3-4.5 (File modifications)

**Looking for code patterns?**
→ See CHANGES_QUICK_REFERENCE.md "Key Logic" and "Common Patterns"

**Need quick facts?**
→ See CHANGES_QUICK_REFERENCE.md (all sections)

**Need deployment guidance?**
→ See IMPLEMENTATION_SUMMARY.md "Deployment Checklist"

**Need test cases?**
→ See IMPLEMENTATION_SPECIFICATION.md sections X.7-X.8 per change

---

## Document Maintenance

These documents are living specifications. Update when:
- Requirements change (update SPECIFICATION first)
- New patterns discovered (add to QUICK_REFERENCE)
- Timeline changes (update SUMMARY)
- Scope changes (update all three)

**Last Updated:** 2026-07-10  
**Status:** Ready for Implementation  
**Next Review:** After Change 1 implementation  

---

## Next Steps

1. **If you're the project lead:**
   - Review IMPLEMENTATION_SUMMARY.md
   - Estimate team and timeline
   - Assign developers per phase
   - Set up testing environment

2. **If you're implementing Change 1:**
   - Read IMPLEMENTATION_SPECIFICATION.md Change 1 section (lines 71-270)
   - Review CHANGES_QUICK_REFERENCE.md Change 1 section
   - Start with `timezone_utils.py` modifications
   - Follow file order in spec

3. **If you're implementing Change 2-4:**
   - Same as Change 1 but for your change
   - Wait for Change 1 to complete (provides timezone utilities)

4. **If you're doing QA:**
   - Read relevant test sections from IMPLEMENTATION_SPECIFICATION.md
   - Prepare test data script from Appendix C
   - Create test cases based on specifications
   - Run manual tests per script

---

**All materials ready for implementation. Begin with IMPLEMENTATION_SUMMARY.md.**

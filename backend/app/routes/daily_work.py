"""
Daily Work Management APIs

Routes:
- GET /api/daily-work/types - List active work types
- POST /api/daily-work/types - Create work type (admin only)
- PATCH /api/daily-work/types/{type_id} - Update work type (admin only)
- DELETE /api/daily-work/types/{type_id} - Deactivate work type (admin only)
- GET /api/daily-work/today - Get today's work for logged-in user
- POST /api/daily-work/entries - Create work entry (self)
- GET /api/daily-work/my-history - Get own work history
- PATCH /api/daily-work/entries/{entry_id} - Update own work entry
- PATCH /api/daily-work/entries/{entry_id}/status - Update own work status
- GET /api/daily-work/manage - Admin view all entries
- POST /api/daily-work/assign - Admin assign work to employee
- GET /api/daily-work/reports/repeat-analysis - Admin repeat work analysis
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import datetime, date
from typing import Optional

from ..database import get_db
from ..models import DailyWorkType, DailyWorkEntry, User, UserRole
from ..schemas import (
    DailyWorkTypeCreate,
    DailyWorkTypeUpdate,
    DailyWorkTypeResponse,
    DailyWorkEntryCreate,
    DailyWorkEntryUpdate,
    DailyWorkStatusUpdate,
    DailyWorkEntryResponse,
    DailyWorkListResponse,
    DailyWorkRepeatAnalysisResponse,
)
from ..security import get_current_user
from ..authorization import has_admin_access
from ..timezone_utils import get_utc_now, get_today_utc, ensure_utc

router = APIRouter(prefix="/api/daily-work", tags=["daily-work"])


def is_admin(current_user: User) -> bool:
    """Check if user is admin"""
    return has_admin_access(current_user)


def get_entry_with_employee_info(entry: DailyWorkEntry, db: Session) -> dict:
    """Enrich entry with employee information"""
    employee = db.query(User).filter(User.id == entry.employee_id).first()
    return {
        **DailyWorkEntryResponse.from_orm(entry).dict(),
        "employee_name": employee.full_name if employee else None,
        "employee_email": employee.email if employee else None,
    }


# ============================================================================
# WORK TYPE ENDPOINTS
# ============================================================================

@router.get("/types", response_model=list[DailyWorkTypeResponse])
def get_work_types(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get active work types (for dropdowns).

    Access: Any logged-in user
    Returns: List of active work types
    """
    work_types = db.query(DailyWorkType).filter(
        DailyWorkType.is_active == True
    ).order_by(DailyWorkType.name).all()

    return work_types


@router.post("/types", response_model=DailyWorkTypeResponse)
def create_work_type(
    work_type_data: DailyWorkTypeCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Create new work type.

    Access: Admin only
    Validation: Duplicate active names not allowed
    """
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")

    if not work_type_data.name or not work_type_data.name.strip():
        raise HTTPException(status_code=400, detail="Work type name is required")

    # Check for duplicate active work type name
    existing = db.query(DailyWorkType).filter(
        DailyWorkType.name == work_type_data.name.strip(),
        DailyWorkType.is_active == True
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Active work type '{work_type_data.name}' already exists"
        )

    db_work_type = DailyWorkType(
        name=work_type_data.name.strip(),
        description=work_type_data.description,
        default_team=work_type_data.default_team,
        unit_label=work_type_data.unit_label,
        is_active=True,
        created_by_id=current_user.id,
        created_at=get_utc_now()
    )

    db.add(db_work_type)
    db.commit()
    db.refresh(db_work_type)

    return db_work_type


@router.patch("/types/{type_id}", response_model=DailyWorkTypeResponse)
def update_work_type(
    type_id: int,
    work_type_data: DailyWorkTypeUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Update work type.

    Access: Admin only
    Rules: Only updates provided fields
    """
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")

    db_work_type = db.query(DailyWorkType).filter(
        DailyWorkType.id == type_id
    ).first()

    if not db_work_type:
        raise HTTPException(status_code=404, detail="Work type not found")

    # Update only provided fields
    update_data = work_type_data.dict(exclude_unset=True)

    # If updating name, check for duplicates
    if "name" in update_data and update_data["name"]:
        new_name = update_data["name"].strip()
        existing = db.query(DailyWorkType).filter(
            DailyWorkType.name == new_name,
            DailyWorkType.is_active == True,
            DailyWorkType.id != type_id
        ).first()
        if existing:
            raise HTTPException(
                status_code=400,
                detail=f"Active work type '{new_name}' already exists"
            )
        update_data["name"] = new_name

    for key, value in update_data.items():
        setattr(db_work_type, key, value)

    db_work_type.updated_at = get_utc_now()

    db.commit()
    db.refresh(db_work_type)

    return db_work_type


@router.delete("/types/{type_id}")
def delete_work_type(
    type_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Soft deactivate work type.

    Access: Admin only
    Rules: Sets is_active = false, does not hard delete
    """
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")

    db_work_type = db.query(DailyWorkType).filter(
        DailyWorkType.id == type_id
    ).first()

    if not db_work_type:
        raise HTTPException(status_code=404, detail="Work type not found")

    db_work_type.is_active = False
    db_work_type.updated_at = get_utc_now()

    db.commit()

    return {"success": True, "message": "Work type deactivated"}


# ============================================================================
# EMPLOYEE DAILY WORK ENDPOINTS
# ============================================================================

@router.get("/today", response_model=DailyWorkListResponse)
def get_today_work(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get logged-in user's today daily work entries.

    Access: Any logged-in user
    Returns: User's work entries for today
    """
    today = get_today_utc()

    entries = db.query(DailyWorkEntry).filter(
        DailyWorkEntry.employee_id == current_user.id,
        DailyWorkEntry.work_date == today
    ).order_by(DailyWorkEntry.created_at.desc()).all()

    entry_responses = [
        DailyWorkEntryResponse(
            **get_entry_with_employee_info(entry, db)
        ) for entry in entries
    ]

    return DailyWorkListResponse(
        total=len(entry_responses),
        entries=entry_responses
    )


@router.post("/entries", response_model=DailyWorkEntryResponse)
def create_daily_work_entry(
    entry_data: DailyWorkEntryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Employee adds own daily work entry.

    Access: Any logged-in user
    Rules: Creates entry for current user
    """
    # Validate quantity
    quantity = entry_data.quantity or 0
    if quantity < 0:
        raise HTTPException(status_code=400, detail="Quantity cannot be negative")

    # Validate status
    allowed_statuses = ["PENDING", "IN_PROGRESS", "COMPLETED", "ON_HOLD", "CANCELLED"]
    status = entry_data.status or "PENDING"
    if status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status. Allowed: {', '.join(allowed_statuses)}"
        )

    # Work date - use today if not provided
    work_date = entry_data.work_date or get_today_utc()

    # Get work type info if provided
    work_type_name = None
    if entry_data.work_type_id:
        work_type = db.query(DailyWorkType).filter(
            DailyWorkType.id == entry_data.work_type_id,
            DailyWorkType.is_active == True
        ).first()

        if not work_type:
            raise HTTPException(status_code=404, detail="Work type not found or inactive")

        # If custom work type provided (when selecting "Other"), use that
        if entry_data.custom_work_type_name:
            custom_name = entry_data.custom_work_type_name.strip()
            if len(custom_name) < 2:
                raise HTTPException(status_code=400, detail="Custom work type must be at least 2 characters")
            if len(custom_name) > 100:
                raise HTTPException(status_code=400, detail="Custom work type cannot exceed 100 characters")
            work_type_name = custom_name
        else:
            work_type_name = work_type.name

    # Create entry
    db_entry = DailyWorkEntry(
        work_date=work_date,
        employee_id=current_user.id,
        team=current_user.team,
        work_type_id=entry_data.work_type_id,
        work_type_name=work_type_name,
        work_title=entry_data.work_title.strip() if entry_data.work_title else None,
        platform=entry_data.platform,
        reference_no=entry_data.reference_no,
        quantity=quantity,
        status=status,
        priority=entry_data.priority,
        is_self_entry=True,
        remarks=entry_data.remarks,
        created_at=get_utc_now()
    )

    # If status is COMPLETED, set completed_at
    if status == "COMPLETED":
        db_entry.completed_at = get_utc_now()

    db.add(db_entry)
    db.commit()
    db.refresh(db_entry)

    return DailyWorkEntryResponse(
        **get_entry_with_employee_info(db_entry, db)
    )


@router.get("/my-history", response_model=DailyWorkListResponse)
def get_my_work_history(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    work_type_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    platform: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get logged-in user's daily work history.

    Access: Any logged-in user
    Filters: Optional date range, work type, status, platform
    Returns: User's historical work entries
    """
    query = db.query(DailyWorkEntry).filter(
        DailyWorkEntry.employee_id == current_user.id
    )

    if start_date:
        query = query.filter(DailyWorkEntry.work_date >= start_date)

    if end_date:
        query = query.filter(DailyWorkEntry.work_date <= end_date)

    if work_type_id:
        query = query.filter(DailyWorkEntry.work_type_id == work_type_id)

    if status:
        query = query.filter(DailyWorkEntry.status == status)

    if platform:
        query = query.filter(DailyWorkEntry.platform == platform)

    entries = query.order_by(
        DailyWorkEntry.work_date.desc(),
        DailyWorkEntry.created_at.desc()
    ).all()

    entry_responses = [
        DailyWorkEntryResponse(
            **get_entry_with_employee_info(entry, db)
        ) for entry in entries
    ]

    return DailyWorkListResponse(
        total=len(entry_responses),
        entries=entry_responses
    )


@router.patch("/entries/{entry_id}", response_model=DailyWorkEntryResponse)
def update_daily_work_entry(
    entry_id: int,
    entry_data: DailyWorkEntryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Update daily work entry.

    Access: Employee can update own, Admin can update any
    Rules: Only provided fields updated
    """
    db_entry = db.query(DailyWorkEntry).filter(
        DailyWorkEntry.id == entry_id
    ).first()

    if not db_entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    # Permission check
    if not is_admin(current_user) and db_entry.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="Cannot update other employee's entry")

    # Prevent normal employee from changing employee_id
    if not is_admin(current_user) and entry_data.employee_id and entry_data.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="Cannot change employee assignment")

    # Update only provided fields
    update_data = entry_data.dict(exclude_unset=True)

    # Validate quantity if provided
    if "quantity" in update_data and update_data["quantity"] is not None:
        if update_data["quantity"] < 0:
            raise HTTPException(status_code=400, detail="Quantity cannot be negative")

    # Validate status if provided
    if "status" in update_data and update_data["status"]:
        allowed_statuses = ["PENDING", "IN_PROGRESS", "COMPLETED", "ON_HOLD", "CANCELLED"]
        if update_data["status"] not in allowed_statuses:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid status. Allowed: {', '.join(allowed_statuses)}"
            )

    # Handle work_type_id change - update snapshot
    if "work_type_id" in update_data and update_data["work_type_id"]:
        work_type = db.query(DailyWorkType).filter(
            DailyWorkType.id == update_data["work_type_id"],
            DailyWorkType.is_active == True
        ).first()

        if not work_type:
            raise HTTPException(status_code=404, detail="Work type not found or inactive")

        update_data["work_type_name"] = work_type.name

    for key, value in update_data.items():
        if key != "employee_id":  # Never allow changing employee_id via this endpoint
            setattr(db_entry, key, value)

    # Handle status changes
    if "status" in update_data:
        new_status = update_data["status"]

        if new_status == "COMPLETED" and not db_entry.completed_at:
            db_entry.completed_at = get_utc_now()

        if new_status == "CANCELLED" and not db_entry.cancelled_at:
            db_entry.cancelled_at = get_utc_now()

    db_entry.updated_at = get_utc_now()

    db.commit()
    db.refresh(db_entry)

    return DailyWorkEntryResponse(
        **get_entry_with_employee_info(db_entry, db)
    )


@router.patch("/entries/{entry_id}/status", response_model=DailyWorkEntryResponse)
def update_work_status(
    entry_id: int,
    status_data: DailyWorkStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Update only work status.

    Access: Employee can update own, Admin can update any
    Rules: Validates status flow and sets timestamps
    """
    db_entry = db.query(DailyWorkEntry).filter(
        DailyWorkEntry.id == entry_id
    ).first()

    if not db_entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    # Permission check
    if not is_admin(current_user) and db_entry.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="Cannot update other employee's entry")

    # Validate status
    allowed_statuses = ["PENDING", "IN_PROGRESS", "COMPLETED", "ON_HOLD", "CANCELLED"]
    if status_data.status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status. Allowed: {', '.join(allowed_statuses)}"
        )

    new_status = status_data.status

    # Status flow validation for non-admin
    if not is_admin(current_user):
        current_status = db_entry.status
        allowed_transitions = {
            "PENDING": ["IN_PROGRESS", "CANCELLED"],
            "IN_PROGRESS": ["ON_HOLD", "COMPLETED"],
            "ON_HOLD": ["IN_PROGRESS"],
            "COMPLETED": [],
            "CANCELLED": []
        }

        if new_status not in allowed_transitions.get(current_status, []):
            raise HTTPException(
                status_code=400,
                detail=f"Cannot change status from {current_status} to {new_status}"
            )

    # Update status
    db_entry.status = new_status

    # Handle status-specific logic
    if new_status == "IN_PROGRESS" and not db_entry.start_time:
        db_entry.start_time = get_utc_now()

    if new_status == "COMPLETED":
        if not db_entry.completed_at:
            db_entry.completed_at = get_utc_now()
        if not db_entry.end_time:
            db_entry.end_time = get_utc_now()

        # Calculate time spent if both times exist
        if db_entry.start_time and db_entry.end_time:
            # Ensure both datetimes are timezone-aware UTC to avoid TypeError
            start = ensure_utc(db_entry.start_time)
            end = ensure_utc(db_entry.end_time)
            time_diff = end - start
            db_entry.time_spent_seconds = max(0, int(time_diff.total_seconds()))

    if new_status == "CANCELLED":
        if not db_entry.cancelled_at:
            db_entry.cancelled_at = get_utc_now()

    # Store admin remark if provided
    if status_data.admin_remark:
        db_entry.admin_remark = status_data.admin_remark

    db_entry.updated_at = get_utc_now()

    db.commit()
    db.refresh(db_entry)

    return DailyWorkEntryResponse(
        **get_entry_with_employee_info(db_entry, db)
    )


# ============================================================================
# ADMIN DAILY WORK ENDPOINTS
# ============================================================================

@router.get("/manage", response_model=DailyWorkListResponse)
def manage_all_work(
    date_filter: Optional[date] = Query(None),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    employee_id: Optional[int] = Query(None),
    team: Optional[str] = Query(None),
    work_type_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    platform: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Admin view all daily work entries.

    Access: Admin only
    Filters: Multiple optional filters
    Returns: All matching entries with employee info
    """
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")

    query = db.query(DailyWorkEntry)

    # Date filters
    if date_filter:
        query = query.filter(DailyWorkEntry.work_date == date_filter)

    if start_date:
        query = query.filter(DailyWorkEntry.work_date >= start_date)

    if end_date:
        query = query.filter(DailyWorkEntry.work_date <= end_date)

    # Other filters
    if employee_id:
        query = query.filter(DailyWorkEntry.employee_id == employee_id)

    if team:
        query = query.filter(DailyWorkEntry.team == team)

    if work_type_id:
        query = query.filter(DailyWorkEntry.work_type_id == work_type_id)

    if status:
        query = query.filter(DailyWorkEntry.status == status)

    if platform:
        query = query.filter(DailyWorkEntry.platform == platform)

    entries = query.order_by(
        DailyWorkEntry.work_date.desc(),
        DailyWorkEntry.created_at.desc()
    ).all()

    entry_responses = [
        DailyWorkEntryResponse(
            **get_entry_with_employee_info(entry, db)
        ) for entry in entries
    ]

    return DailyWorkListResponse(
        total=len(entry_responses),
        entries=entry_responses
    )


@router.post("/assign", response_model=DailyWorkEntryResponse)
def assign_work_to_employee(
    entry_data: DailyWorkEntryCreate,
    employee_id: int = Query(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Admin assigns daily work to employee.

    Access: Admin only
    Rules: Sets assigned_by_id and is_self_entry=false
    """
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")

    if not entry_data.work_title or not entry_data.work_title.strip():
        raise HTTPException(status_code=400, detail="Work title is required")

    # Validate employee exists
    employee = db.query(User).filter(User.id == employee_id).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    # Validate quantity
    quantity = entry_data.quantity or 0
    if quantity < 0:
        raise HTTPException(status_code=400, detail="Quantity cannot be negative")

    # Work date - use today if not provided
    work_date = entry_data.work_date or get_today_utc()

    # Get work type info if provided
    work_type_name = None
    if entry_data.work_type_id:
        work_type = db.query(DailyWorkType).filter(
            DailyWorkType.id == entry_data.work_type_id,
            DailyWorkType.is_active == True
        ).first()

        if not work_type:
            raise HTTPException(status_code=404, detail="Work type not found or inactive")

        work_type_name = work_type.name

    # Create assigned entry
    db_entry = DailyWorkEntry(
        work_date=work_date,
        employee_id=employee_id,
        team=employee.team,
        work_type_id=entry_data.work_type_id,
        work_type_name=work_type_name,
        work_title=entry_data.work_title.strip(),
        platform=entry_data.platform,
        reference_no=entry_data.reference_no,
        quantity=quantity,
        status="PENDING",
        priority=entry_data.priority,
        assigned_by_id=current_user.id,
        is_self_entry=False,
        remarks=entry_data.remarks,
        admin_remark=entry_data.admin_remark,
        created_at=get_utc_now()
    )

    db.add(db_entry)
    db.commit()
    db.refresh(db_entry)

    return DailyWorkEntryResponse(
        **get_entry_with_employee_info(db_entry, db)
    )


# ============================================================================
# REPORT ENDPOINTS (PHASE 5)
# ============================================================================

def normalize_title(title):
    """Normalize work title for grouping"""
    if not title:
        return "Unknown Work"
    return title.strip().lower().replace("  ", " ").replace("   ", " ")


@router.get("/reports/summary")
def get_report_summary(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    date: Optional[date] = Query(None),
    team: Optional[str] = Query(None),
    employee_id: Optional[int] = Query(None),
    work_type_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    platform: Optional[str] = Query(None),
    period: Optional[str] = Query("custom"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get daily work summary report.

    Access: Admin only
    Returns: Summary statistics with breakdowns
    """
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")

    query = db.query(DailyWorkEntry)

    # Apply date filters based on period
    if date:
        query = query.filter(DailyWorkEntry.work_date == date)
    elif start_date or end_date:
        if start_date:
            query = query.filter(DailyWorkEntry.work_date >= start_date)
        if end_date:
            query = query.filter(DailyWorkEntry.work_date <= end_date)
    elif period == "daily":
        today = get_today_utc()
        query = query.filter(DailyWorkEntry.work_date == today)
    elif period == "weekly":
        from datetime import timedelta
        today = get_today_utc()
        week_start = today - timedelta(days=today.weekday())
        query = query.filter(DailyWorkEntry.work_date >= week_start)
        query = query.filter(DailyWorkEntry.work_date <= today)
    elif period == "monthly":
        today = get_today_utc()
        month_start = today.replace(day=1)
        query = query.filter(DailyWorkEntry.work_date >= month_start)
        query = query.filter(DailyWorkEntry.work_date <= today)

    # Apply other filters
    if team:
        query = query.filter(DailyWorkEntry.team == team)
    if employee_id:
        query = query.filter(DailyWorkEntry.employee_id == employee_id)
    if work_type_id:
        query = query.filter(DailyWorkEntry.work_type_id == work_type_id)
    if status:
        query = query.filter(DailyWorkEntry.status == status)
    if platform:
        query = query.filter(DailyWorkEntry.platform == platform)

    entries = query.all()

    # Calculate summary statistics
    total_entries = len(entries)
    completed_entries = sum(1 for e in entries if e.status == "COMPLETED")
    pending_entries = sum(1 for e in entries if e.status == "PENDING")
    in_progress_entries = sum(1 for e in entries if e.status == "IN_PROGRESS")
    on_hold_entries = sum(1 for e in entries if e.status == "ON_HOLD")
    cancelled_entries = sum(1 for e in entries if e.status == "CANCELLED")

    total_quantity = sum(e.quantity or 0 for e in entries)
    completed_quantity = sum(e.quantity or 0 for e in entries if e.status == "COMPLETED")
    average_quantity = total_quantity / total_entries if total_entries > 0 else 0
    total_time_spent = sum(e.time_spent_seconds or 0 for e in entries)

    # Breakdowns
    by_work_type = {}
    by_employee = {}
    by_team = {}
    by_platform = {}
    by_status = {}

    for entry in entries:
        # By work type
        wt_key = entry.work_type_name or f"Type {entry.work_type_id}" or "Unknown"
        if wt_key not in by_work_type:
            by_work_type[wt_key] = {
                "total": 0, "completed": 0, "pending": 0, "in_progress": 0,
                "quantity": 0, "completed_quantity": 0
            }
        by_work_type[wt_key]["total"] += 1
        by_work_type[wt_key]["quantity"] += entry.quantity or 0
        if entry.status == "COMPLETED":
            by_work_type[wt_key]["completed"] += 1
            by_work_type[wt_key]["completed_quantity"] += entry.quantity or 0
        elif entry.status == "PENDING":
            by_work_type[wt_key]["pending"] += 1
        elif entry.status == "IN_PROGRESS":
            by_work_type[wt_key]["in_progress"] += 1

        # By employee
        emp_key = entry.employee_id
        if emp_key not in by_employee:
            emp = db.query(User).filter(User.id == emp_key).first()
            emp_name = emp.full_name if emp else "Unknown"
            by_employee[emp_key] = {
                "name": emp_name, "team": entry.team or "Unknown",
                "total": 0, "completed": 0, "pending": 0, "quantity": 0
            }
        by_employee[emp_key]["total"] += 1
        by_employee[emp_key]["quantity"] += entry.quantity or 0
        if entry.status == "COMPLETED":
            by_employee[emp_key]["completed"] += 1
        elif entry.status == "PENDING":
            by_employee[emp_key]["pending"] += 1

        # By team
        team_key = entry.team or "Unknown"
        if team_key not in by_team:
            by_team[team_key] = {"total": 0, "completed": 0, "pending": 0, "quantity": 0}
        by_team[team_key]["total"] += 1
        by_team[team_key]["quantity"] += entry.quantity or 0
        if entry.status == "COMPLETED":
            by_team[team_key]["completed"] += 1
        elif entry.status == "PENDING":
            by_team[team_key]["pending"] += 1

        # By platform
        plat_key = entry.platform or "Unknown"
        if plat_key not in by_platform:
            by_platform[plat_key] = {"total": 0, "completed": 0, "pending": 0, "quantity": 0}
        by_platform[plat_key]["total"] += 1
        by_platform[plat_key]["quantity"] += entry.quantity or 0
        if entry.status == "COMPLETED":
            by_platform[plat_key]["completed"] += 1
        elif entry.status == "PENDING":
            by_platform[plat_key]["pending"] += 1

        # By status
        status_key = entry.status
        if status_key not in by_status:
            by_status[status_key] = {"total": 0, "quantity": 0}
        by_status[status_key]["total"] += 1
        by_status[status_key]["quantity"] += entry.quantity or 0

    return {
        "total_entries": total_entries,
        "completed_entries": completed_entries,
        "pending_entries": pending_entries,
        "in_progress_entries": in_progress_entries,
        "on_hold_entries": on_hold_entries,
        "cancelled_entries": cancelled_entries,
        "total_quantity": total_quantity,
        "completed_quantity": completed_quantity,
        "average_quantity_per_entry": round(average_quantity, 2),
        "total_time_spent_seconds": total_time_spent,
        "by_work_type": by_work_type,
        "by_employee": by_employee,
        "by_team": by_team,
        "by_platform": by_platform,
        "by_status": by_status,
    }


@router.get("/reports/repeat-analysis", response_model=DailyWorkRepeatAnalysisResponse)
def get_repeat_analysis(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    team: Optional[str] = Query(None),
    employee_id: Optional[int] = Query(None),
    work_type_id: Optional[int] = Query(None),
    platform: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Analyze repeated work patterns.

    Access: Admin only
    Returns: Work patterns grouped and sorted by repeat count
    """
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin access required")

    query = db.query(DailyWorkEntry)

    # Apply filters
    if start_date:
        query = query.filter(DailyWorkEntry.work_date >= start_date)
    if end_date:
        query = query.filter(DailyWorkEntry.work_date <= end_date)
    if team:
        query = query.filter(DailyWorkEntry.team == team)
    if employee_id:
        query = query.filter(DailyWorkEntry.employee_id == employee_id)
    if work_type_id:
        query = query.filter(DailyWorkEntry.work_type_id == work_type_id)
    if platform:
        query = query.filter(DailyWorkEntry.platform == platform)
    if status:
        query = query.filter(DailyWorkEntry.status == status)

    entries = query.all()

    # Group by normalized work pattern
    patterns = {}

    for entry in entries:
        # Create grouping key - group by work_type_name, platform, and team (not work_title)
        work_type = entry.work_type_name or (f"Type {entry.work_type_id}" if entry.work_type_id else "Unknown Work Type")
        platform = entry.platform or "Unknown Platform"
        team = entry.team or "Unknown Team"

        key = (entry.work_type_id, work_type, platform, team)

        if key not in patterns:
            patterns[key] = {
                "work_type_id": entry.work_type_id,
                "work_type_name": work_type,
                "platform": platform,
                "team": team,
                "repeat_count": 0,
                "total_quantity": 0,
                "completed_count": 0,
                "pending_count": 0,
                "in_progress_count": 0,
                "on_hold_count": 0,
                "cancelled_count": 0,
                "total_time_spent_seconds": 0,
                "last_performed": None,
                "employees": set(),
            }

        patterns[key]["repeat_count"] += 1
        patterns[key]["total_quantity"] += entry.quantity or 0
        patterns[key]["total_time_spent_seconds"] += entry.time_spent_seconds or 0

        if entry.status == "COMPLETED":
            patterns[key]["completed_count"] += 1
        elif entry.status == "PENDING":
            patterns[key]["pending_count"] += 1
        elif entry.status == "IN_PROGRESS":
            patterns[key]["in_progress_count"] += 1
        elif entry.status == "ON_HOLD":
            patterns[key]["on_hold_count"] += 1
        elif entry.status == "CANCELLED":
            patterns[key]["cancelled_count"] += 1

        if patterns[key]["last_performed"] is None or entry.work_date > patterns[key]["last_performed"]:
            patterns[key]["last_performed"] = entry.work_date

        patterns[key]["employees"].add(entry.employee_id)

    # Convert to list and format response
    result = []
    for pattern_data in patterns.values():
        # Get employee names
        emp_ids = pattern_data.pop("employees")
        emp_names = []
        for emp_id in emp_ids:
            emp = db.query(User).filter(User.id == emp_id).first()
            if emp:
                emp_names.append(emp.full_name)

        repeat_count = pattern_data["repeat_count"]
        total_time = pattern_data["total_time_spent_seconds"]
        avg_time = total_time / repeat_count if repeat_count > 0 else 0

        result.append({
            "work_type_id": pattern_data["work_type_id"],
            "work_type_name": pattern_data["work_type_name"],
            "platform": pattern_data["platform"],
            "team": pattern_data["team"],
            "repeat_count": repeat_count,
            "total_quantity": pattern_data["total_quantity"],
            "completed_count": pattern_data["completed_count"],
            "pending_count": pattern_data["pending_count"],
            "in_progress_count": pattern_data["in_progress_count"],
            "on_hold_count": pattern_data["on_hold_count"],
            "cancelled_count": pattern_data["cancelled_count"],
            "total_time_spent_seconds": total_time,
            "average_time_spent_seconds": int(round(avg_time)),
            "last_performed": pattern_data["last_performed"],
            "employees_involved": emp_names,
        })

    # Sort by repeat count (desc), then by quantity (desc), then by last performed (desc)
    result.sort(key=lambda x: (-x["repeat_count"], -x["total_quantity"], -(x["last_performed"].toordinal() if x["last_performed"] else 0)))

    # Limit to top 50
    total_analyzed = len(entries)
    return {
        "total_repeated_works": len(result),
        "total_entries_analyzed": total_analyzed,
        "items": result[:50]
    }


# SECURITY FIX P3: New endpoints for Team Leads and Branch Managers to manage their team's work
@router.get("/team/manage", response_model=DailyWorkListResponse)
def manage_team_work(
    date_filter: Optional[date] = Query(None),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    employee_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Team Lead view all daily work entries for their team.
    Access: Team Lead only
    """
    if current_user.role != UserRole.TEAM_LEAD:
        raise HTTPException(status_code=403, detail="Team Lead access required")
    if not current_user.team_id:
        raise HTTPException(status_code=400, detail="Team Lead not assigned to any team")
    
    query = db.query(DailyWorkEntry).filter(DailyWorkEntry.team == current_user.team)
    if date_filter:
        query = query.filter(DailyWorkEntry.work_date == date_filter)
    if start_date:
        query = query.filter(DailyWorkEntry.work_date >= start_date)
    if end_date:
        query = query.filter(DailyWorkEntry.work_date <= end_date)
    if employee_id:
        employee = db.query(User).filter(User.id == employee_id).first()
        if not employee or employee.team != current_user.team:
            raise HTTPException(status_code=403, detail="Employee not in your team")
        query = query.filter(DailyWorkEntry.employee_id == employee_id)
    if status:
        query = query.filter(DailyWorkEntry.status == status)
    
    entries = query.order_by(DailyWorkEntry.work_date.desc(), DailyWorkEntry.id.desc()).all()
    entry_responses = [DailyWorkEntryResponse(**get_entry_with_employee_info(entry, db)) for entry in entries]
    return DailyWorkListResponse(total=len(entry_responses), entries=entry_responses)

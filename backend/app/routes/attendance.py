from fastapi import APIRouter, Depends, HTTPException, status, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from datetime import datetime, timezone, timedelta, date
from ..database import get_db
from ..models import User, UserRole, UserStatus, Branch, Team, AttendanceRecord, AttendanceRequest
from ..security import get_current_user
from ..authorization import has_admin_access
from ..schemas import (
    AttendanceCheckInRequest,
    AttendanceRecordResponse,
    AttendanceTodayResponse,
    AttendanceHistoryResponse,
    AttendanceRequestCreate,
    AttendanceRequestResponse,
    AttendanceRequestListResponse,
    AttendanceRequestApproveReject,
)
from ..timezone_utils import get_utc_now, get_today_utc, ensure_utc
from ..attendance_email_helpers import send_approval_email_and_notification, send_rejection_email_and_notification
from pydantic import BaseModel
from typing import List, Optional
import csv
import io

router = APIRouter(tags=["attendance"])


def can_manage_attendance(current_user: User) -> bool:
    """Check if user can manage attendance (Admin or HR Access)"""
    return has_admin_access(current_user)


# Request schemas for management APIs
class WFHRejectRequest(BaseModel):
    admin_remark: Optional[str] = None


class MarkAbsentRequest(BaseModel):
    user_id: int
    date: str
    admin_remark: Optional[str] = None


class MarkLeaveRequest(BaseModel):
    user_id: int
    date: str
    admin_remark: Optional[str] = None


# Response schema for management view
class AttendanceManagementRecord(BaseModel):
    id: int
    user_id: int
    employee_name: str
    employee_email: str
    employee_team: Optional[str]
    employee_branch_id: Optional[int] = None
    employee_team_id: Optional[int] = None
    date: date
    check_in_time: Optional[datetime]
    check_out_time: Optional[datetime]
    total_work_seconds: int
    work_mode: str
    status: str
    wfh_reason: Optional[str]
    admin_remark: Optional[str]
    approved_by_id: Optional[int]
    approved_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


def get_today_date() -> date:
    """Get today's date in UTC"""
    return get_today_utc()


def normalize_datetime(dt):
    """Normalize datetime to UTC naive format"""
    if dt is None:
        return None
    if dt.tzinfo is not None and dt.tzinfo.utcoffset(dt) is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


@router.get("/today", response_model=AttendanceTodayResponse)
def get_today_attendance(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get today's attendance record for the logged-in user.

    Returns:
        - record: Today's attendance record if exists, null otherwise
        - status: "NOT_CHECKED_IN" if no record, "CHECKED_IN" if checked in, "CHECKED_OUT" if checked out
    """
    today = get_today_date()

    attendance = db.query(AttendanceRecord).filter(
        AttendanceRecord.user_id == current_user.id,
        AttendanceRecord.date == today
    ).first()

    if not attendance:
        return AttendanceTodayResponse(
            record=None,
            status="NOT_CHECKED_IN"
        )

    if attendance.check_out_time:
        status_str = "CHECKED_OUT"
    elif attendance.check_in_time:
        status_str = "CHECKED_IN"
    else:
        status_str = "NOT_CHECKED_IN"

    return AttendanceTodayResponse(
        record=AttendanceRecordResponse.model_validate(attendance),
        status=status_str
    )


@router.post("/check-in", response_model=AttendanceRecordResponse)
def check_in(
    request: AttendanceCheckInRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Check in for the day.

    Rules:
    - OFFICE: work_mode=OFFICE, status=PRESENT, wfh_reason can be null
    - WFH: work_mode=WFH, status=WFH_PENDING, wfh_reason required

    Returns:
        201: AttendanceRecord created
        400: Invalid request or duplicate check-in
    """
    today = get_today_date()

    # Check if already checked in today
    existing = db.query(AttendanceRecord).filter(
        AttendanceRecord.user_id == current_user.id,
        AttendanceRecord.date == today
    ).first()

    if existing and existing.check_in_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already checked in today."
        )

    # Validate WFH reason requirement and check approval
    if request.work_mode == "WFH":
        if not request.wfh_reason or not request.wfh_reason.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="WFH reason is required."
            )

        # Check if WFH is approved for this date
        approved_wfh = db.query(AttendanceRequest).filter(
            AttendanceRequest.user_id == current_user.id,
            AttendanceRequest.request_type == "WFH",
            AttendanceRequest.request_date == today,
            AttendanceRequest.status == "APPROVED"
        ).first()

        if not approved_wfh:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="WFH is not approved for this date."
            )

    # Determine status based on work_mode
    if request.work_mode == "OFFICE":
        status_val = "PRESENT"
    elif request.work_mode == "WFH":
        status_val = "WFH_PENDING"
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid work_mode. Must be OFFICE or WFH."
        )

    # Get current UTC time
    check_in_time = get_utc_now()

    if existing:
        # Update existing record with check-in
        existing.check_in_time = normalize_datetime(check_in_time)
        existing.work_mode = request.work_mode
        existing.status = status_val
        if request.work_mode == "WFH":
            existing.wfh_reason = request.wfh_reason
        db.commit()
        db.refresh(existing)
        return AttendanceRecordResponse.model_validate(existing)
    else:
        # Create new record
        attendance = AttendanceRecord(
            user_id=current_user.id,
            date=today,
            check_in_time=normalize_datetime(check_in_time),
            work_mode=request.work_mode,
            status=status_val,
            wfh_reason=request.wfh_reason if request.work_mode == "WFH" else None,
            total_work_seconds=0
        )
        db.add(attendance)
        db.commit()
        db.refresh(attendance)
        return AttendanceRecordResponse.model_validate(attendance)


@router.post("/check-out", response_model=AttendanceRecordResponse)
def check_out(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Check out for the day.

    Rules:
    - Must have checked in first
    - Cannot check out twice
    - Calculates total_work_seconds

    Returns:
        200: AttendanceRecord updated
        400: Not checked in or already checked out
    """
    today = get_today_date()

    # Find today's record
    attendance = db.query(AttendanceRecord).filter(
        AttendanceRecord.user_id == current_user.id,
        AttendanceRecord.date == today
    ).first()

    if not attendance:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please check in first."
        )

    if not attendance.check_in_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please check in first."
        )

    if attendance.check_out_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already checked out today."
        )

    # Get current UTC time
    check_out_time = get_utc_now()
    check_out_time_normalized = normalize_datetime(check_out_time)

    # Calculate total work seconds
    check_in_normalized = normalize_datetime(attendance.check_in_time)
    time_delta = check_out_time_normalized - check_in_normalized
    total_work_seconds = int(time_delta.total_seconds())

    # Ensure non-negative
    if total_work_seconds < 0:
        total_work_seconds = 0

    # Update record
    attendance.check_out_time = check_out_time_normalized
    attendance.total_work_seconds = total_work_seconds
    db.commit()
    db.refresh(attendance)

    return AttendanceRecordResponse.model_validate(attendance)


@router.get("/my-history", response_model=AttendanceHistoryResponse)
def get_my_history(
    start_date: str = None,
    end_date: str = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get logged-in user's attendance history.

    Query parameters:
    - start_date: YYYY-MM-DD format (optional)
    - end_date: YYYY-MM-DD format (optional)

    Returns:
        List of AttendanceRecord for current user, sorted by date descending
    """
    query = db.query(AttendanceRecord).filter(
        AttendanceRecord.user_id == current_user.id
    )

    # Filter by date range if provided
    if start_date:
        try:
            start = datetime.strptime(start_date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRecord.date >= start)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid start_date format. Use YYYY-MM-DD."
            )

    if end_date:
        try:
            end = datetime.strptime(end_date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRecord.date <= end)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid end_date format. Use YYYY-MM-DD."
            )

    # Sort by date descending
    records = query.order_by(AttendanceRecord.date.desc()).all()

    return AttendanceHistoryResponse(
        total_records=len(records),
        records=[AttendanceRecordResponse.model_validate(r) for r in records]
    )


# ============================================================================
# ATTENDANCE MANAGEMENT APIS (Admin and HR Access only)
# ============================================================================


@router.get("/manage", response_model=List[AttendanceManagementRecord])
def get_all_attendance(
    current_user: User = Depends(get_current_user),
    date: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    user_id: Optional[int] = Query(None),
    branch_id: Optional[int] = Query(None),
    team_id: Optional[int] = Query(None),
    team: Optional[str] = Query(None),
    record_status: Optional[str] = Query(None),
    work_mode: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Get all attendance records (Admin and HR Access only).

    Query parameters:
    - date: Specific date (YYYY-MM-DD)
    - start_date: Start of date range (YYYY-MM-DD)
    - end_date: End of date range (YYYY-MM-DD)
    - user_id: Filter by user ID
    - branch_id: Filter by employee branch
    - team_id: Filter by employee team ID
    - team: Filter by employee team
    - status: Filter by status (PRESENT, WFH_PENDING, ABSENT, etc.)
    - work_mode: Filter by work mode (OFFICE, WFH)

    Returns:
        List of attendance records with employee information, sorted by date descending
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access Attendance Management."
        )

    # Build query with joins to get employee info
    query = db.query(
        AttendanceRecord.id,
        AttendanceRecord.user_id,
        User.full_name.label("employee_name"),
        User.email.label("employee_email"),
        User.team.label("employee_team"),
        User.branch_id.label("employee_branch_id"),
        User.team_id.label("employee_team_id"),
        AttendanceRecord.date,
        AttendanceRecord.check_in_time,
        AttendanceRecord.check_out_time,
        AttendanceRecord.total_work_seconds,
        AttendanceRecord.work_mode,
        AttendanceRecord.status,
        AttendanceRecord.wfh_reason,
        AttendanceRecord.admin_remark,
        AttendanceRecord.approved_by_id,
        AttendanceRecord.approved_at,
        AttendanceRecord.created_at,
        AttendanceRecord.updated_at
    ).join(User, AttendanceRecord.user_id == User.id)

    # SECURITY FIX P1: Apply role-based filtering
    if current_user.role.value == "Branch Manager" and current_user.branch_id:
        query = query.filter(User.branch_id == current_user.branch_id)

    # Apply filters
    if date:
        try:
            filter_date = datetime.strptime(date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRecord.date == filter_date)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date format. Use YYYY-MM-DD."
            )

    if start_date:
        try:
            start = datetime.strptime(start_date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRecord.date >= start)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid start_date format. Use YYYY-MM-DD."
            )

    if end_date:
        try:
            end = datetime.strptime(end_date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRecord.date <= end)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid end_date format. Use YYYY-MM-DD."
            )

    if user_id:
        query = query.filter(AttendanceRecord.user_id == user_id)

    if branch_id:
        query = query.filter(User.branch_id == branch_id)

    if team_id:
        query = query.filter(User.team_id == team_id)

    if team:
        query = query.filter(User.team == team)

    if record_status:
        query = query.filter(AttendanceRecord.status == record_status)

    if work_mode:
        query = query.filter(AttendanceRecord.work_mode == work_mode)

    # Sort by date descending, then by id descending
    records = query.order_by(AttendanceRecord.date.desc(), AttendanceRecord.id.desc()).all()

    # Convert to response model
    result = []
    for record in records:
        result.append(AttendanceManagementRecord(
            id=record.id,
            user_id=record.user_id,
            employee_name=record.employee_name,
            employee_email=record.employee_email,
            employee_team=record.employee_team,
            employee_branch_id=record.employee_branch_id,
            employee_team_id=record.employee_team_id,
            date=record.date,
            check_in_time=record.check_in_time,
            check_out_time=record.check_out_time,
            total_work_seconds=record.total_work_seconds,
            work_mode=record.work_mode,
            status=record.status,
            wfh_reason=record.wfh_reason,
            admin_remark=record.admin_remark,
            approved_by_id=record.approved_by_id,
            approved_at=record.approved_at,
            created_at=record.created_at,
            updated_at=record.updated_at
        ))

    return result


@router.post("/{record_id}/approve-wfh", response_model=AttendanceRecordResponse)
def approve_wfh(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Approve a WFH request (Admin and HR Access only).

    Changes status from WFH_PENDING to PRESENT_WFH.
    Sets approved_by_id and approved_at.

    Returns:
        200: AttendanceRecord updated
        403: Permission denied
        404: Record not found
        400: Record is not in WFH_PENDING status
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access Attendance Management."
        )

    # Find record
    record = db.query(AttendanceRecord).filter(AttendanceRecord.id == record_id).first()
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Attendance record not found."
        )

    # Check status
    if record.status != "WFH_PENDING":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only pending WFH requests can be approved."
        )

    # Update record
    record.status = "PRESENT_WFH"
    record.approved_by_id = current_user.id
    record.approved_at = normalize_datetime(get_utc_now())
    db.commit()
    db.refresh(record)

    print(f"[OK] Admin {current_user.email} approved WFH for record {record_id}")

    return AttendanceRecordResponse.model_validate(record)


@router.post("/{record_id}/reject-wfh", response_model=AttendanceRecordResponse)
def reject_wfh(
    record_id: int,
    request: WFHRejectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Reject a WFH request (Admin and HR Access only).

    Changes status from WFH_PENDING to WFH_REJECTED.
    Optionally saves admin_remark.

    Returns:
        200: AttendanceRecord updated
        403: Permission denied
        404: Record not found
        400: Record is not in WFH_PENDING status
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access Attendance Management."
        )

    # Find record
    record = db.query(AttendanceRecord).filter(AttendanceRecord.id == record_id).first()
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Attendance record not found."
        )

    # Check status
    if record.status != "WFH_PENDING":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only pending WFH requests can be rejected."
        )

    # Update record
    record.status = "WFH_REJECTED"
    if request.admin_remark:
        record.admin_remark = request.admin_remark
    record.approved_by_id = current_user.id
    record.approved_at = normalize_datetime(get_utc_now())
    db.commit()
    db.refresh(record)

    print(f"[OK] Admin {current_user.email} rejected WFH for record {record_id}")

    return AttendanceRecordResponse.model_validate(record)


@router.post("/mark-absent", response_model=AttendanceRecordResponse)
def mark_absent(
    request: MarkAbsentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Mark an employee absent (Admin and HR Access only).

    Creates or updates attendance record with status ABSENT.
    Sets total_work_seconds to 0.

    Returns:
        200: AttendanceRecord created or updated
        403: Permission denied
        404: User not found
        400: Invalid date format
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access Attendance Management."
        )

    # Validate user exists
    user = db.query(User).filter(User.id == request.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found."
        )

    # Parse date
    try:
        record_date = datetime.strptime(request.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Use YYYY-MM-DD."
        )

    # Find existing record or create new
    record = db.query(AttendanceRecord).filter(
        AttendanceRecord.user_id == request.user_id,
        AttendanceRecord.date == record_date
    ).first()

    if record:
        # Update existing
        record.status = "ABSENT"
        record.total_work_seconds = 0
        if request.admin_remark:
            record.admin_remark = request.admin_remark
    else:
        # Create new
        record = AttendanceRecord(
            user_id=request.user_id,
            date=record_date,
            status="ABSENT",
            work_mode="OFFICE",
            total_work_seconds=0,
            admin_remark=request.admin_remark
        )
        db.add(record)

    db.commit()
    db.refresh(record)

    print(f"[OK] Admin {current_user.email} marked {user.email} absent on {record_date}")

    return AttendanceRecordResponse.model_validate(record)


@router.post("/mark-leave", response_model=AttendanceRecordResponse)
def mark_leave(
    request: MarkLeaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Mark an employee on leave (Admin and HR Access only).

    Creates or updates attendance record with status ON_LEAVE.
    Sets total_work_seconds to 0.

    Returns:
        200: AttendanceRecord created or updated
        403: Permission denied
        404: User not found
        400: Invalid date format
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access Attendance Management."
        )

    # Validate user exists
    user = db.query(User).filter(User.id == request.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found."
        )

    # Parse date
    try:
        record_date = datetime.strptime(request.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Use YYYY-MM-DD."
        )

    # Find existing record or create new
    record = db.query(AttendanceRecord).filter(
        AttendanceRecord.user_id == request.user_id,
        AttendanceRecord.date == record_date
    ).first()

    if record:
        # Update existing
        record.status = "ON_LEAVE"
        record.total_work_seconds = 0
        if request.admin_remark:
            record.admin_remark = request.admin_remark
    else:
        # Create new
        record = AttendanceRecord(
            user_id=request.user_id,
            date=record_date,
            status="ON_LEAVE",
            work_mode="OFFICE",
            total_work_seconds=0,
            admin_remark=request.admin_remark
        )
        db.add(record)

    db.commit()
    db.refresh(record)

    print(f"[OK] Admin {current_user.email} marked {user.email} on leave on {record_date}")

    return AttendanceRecordResponse.model_validate(record)


# ============================================================================
# CSV EXPORT APIS
# ============================================================================


class EmployeeSuggestion(BaseModel):
    id: int
    full_name: str
    email: str
    team: Optional[str]
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None


@router.get("/employee-suggestions", response_model=List[EmployeeSuggestion])
def get_employee_suggestions(
    query: str = Query(""),
    branch_id: Optional[int] = Query(None),
    team_id: Optional[int] = Query(None),
    limit: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get employee suggestions based on name query (Admin and HR Access only).

    Query parameters:
    - query: Name or email to search for (partial match, case-insensitive)
    - branch_id: Optional branch filter
    - team_id: Optional team filter

    Returns:
        List of employees matching the query
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access employee suggestions."
        )

    search_text = (query or "").strip()
    if not search_text and branch_id is None and team_id is None:
        return []

    employees_query = db.query(User).filter(
        User.is_deleted != True,
        User.status == UserStatus.ACTIVE,
        User.role != UserRole.ADMIN,
    )

    if branch_id is not None:
        employees_query = employees_query.filter(User.branch_id == branch_id)

    if team_id is not None:
        employees_query = employees_query.filter(User.team_id == team_id)

    if search_text:
        search_term = f"%{search_text}%"
        employees_query = employees_query.filter(
            (User.full_name.ilike(search_term)) | (User.email.ilike(search_term))
        )

    employees = employees_query.order_by(User.full_name).limit(limit).all()

    suggestions = []
    for emp in employees:
        branch = db.query(Branch).filter(Branch.id == emp.branch_id).first() if emp.branch_id else None
        team_obj = db.query(Team).filter(Team.id == emp.team_id).first() if emp.team_id else None
        suggestions.append(EmployeeSuggestion(
            id=emp.id,
            full_name=emp.full_name,
            email=emp.email,
            team=emp.team,
            branch_id=emp.branch_id,
            branch_name=branch.name if branch else None,
            team_id=emp.team_id,
            team_name=team_obj.name if team_obj else emp.team,
        ))

    return suggestions


@router.get("/export-summary-csv")
def export_summary_csv(
    current_user: User = Depends(get_current_user),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    user_id: Optional[int] = Query(None),
    branch_id: Optional[int] = Query(None),
    team_id: Optional[int] = Query(None),
    team: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Export attendance summary CSV for HR reporting (Admin and HR Access only).

    Summarizes by employee with counts and total work time.

    Query parameters:
    - start_date: Start of date range (YYYY-MM-DD)
    - end_date: End of date range (YYYY-MM-DD)
    - user_id: Filter by user ID
    - team: Filter by employee team

    Returns:
        CSV file with employee attendance summary
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to export attendance data."
        )

    # SECURITY FIX P1: Apply role-based branch filtering
    query = db.query(AttendanceRecord).join(User, AttendanceRecord.user_id == User.id)

    # Branch managers should only export their own branch's data
    if current_user.role.value == "Branch Manager" and current_user.branch_id:
        query = query.filter(User.branch_id == current_user.branch_id)

    if start_date:
        try:
            start = datetime.strptime(start_date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRecord.date >= start)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid start_date format. Use YYYY-MM-DD."
            )

    if end_date:
        try:
            end = datetime.strptime(end_date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRecord.date <= end)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid end_date format. Use YYYY-MM-DD."
            )

    if user_id:
        query = query.filter(AttendanceRecord.user_id == user_id)

    if branch_id:
        query = query.filter(User.branch_id == branch_id)

    if team_id:
        query = query.filter(User.team_id == team_id)

    if team:
        query = query.filter(User.team == team)

    records = query.all()

    # Group by employee
    employee_summary = {}
    for record in records:
        emp_id = record.user_id
        if emp_id not in employee_summary:
            user = db.query(User).filter(User.id == emp_id).first()
            employee_summary[emp_id] = {
                "name": user.full_name if user else "Unknown",
                "email": user.email if user else "",
                "team": user.team if user else "",
                "total_records": 0,
                "present_office": 0,
                "present_wfh": 0,
                "wfh_pending": 0,
                "wfh_rejected": 0,
                "absent": 0,
                "on_leave": 0,
                "half_day": 0,
                "total_work_seconds": 0
            }

        emp_data = employee_summary[emp_id]
        emp_data["total_records"] += 1
        emp_data["total_work_seconds"] += record.total_work_seconds or 0

        # Count by status
        if record.status == "PRESENT" and record.work_mode == "OFFICE":
            emp_data["present_office"] += 1
        elif record.status == "PRESENT_WFH":
            emp_data["present_wfh"] += 1
        elif record.status == "WFH_PENDING":
            emp_data["wfh_pending"] += 1
        elif record.status == "WFH_REJECTED":
            emp_data["wfh_rejected"] += 1
        elif record.status == "ABSENT":
            emp_data["absent"] += 1
        elif record.status == "ON_LEAVE":
            emp_data["on_leave"] += 1
        elif record.status == "HALF_DAY":
            emp_data["half_day"] += 1

    # Generate CSV
    output = io.StringIO()
    writer = csv.writer(output)

    # Write header
    writer.writerow([
        "Employee Name", "Email", "Team", "From Date", "To Date",
        "Total Records", "Present (Office)", "Present (WFH)", "WFH Pending",
        "WFH Rejected", "Absent", "Leave", "Half Day", "Total Work Time (hours)"
    ])

    # Write data rows
    for emp_id, emp_data in sorted(employee_summary.items(), key=lambda x: x[1]["name"]):
        work_hours = emp_data["total_work_seconds"] / 3600 if emp_data["total_work_seconds"] else 0

        writer.writerow([
            emp_data["name"],
            emp_data["email"],
            emp_data["team"] or "",
            start_date or "",
            end_date or "",
            emp_data["total_records"],
            emp_data["present_office"],
            emp_data["present_wfh"],
            emp_data["wfh_pending"],
            emp_data["wfh_rejected"],
            emp_data["absent"],
            emp_data["on_leave"],
            emp_data["half_day"],
            f"{work_hours:.2f}"
        ])

    # Create response
    output.seek(0)
    filename = f"attendance_summary_{start_date or 'all'}_to_{end_date or 'all'}.csv"

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


# ============================================================================
# ATTENDANCE REQUESTS APIs (Phase A: Backend)
# ============================================================================

@router.post("/requests", response_model=AttendanceRequestResponse)
def create_attendance_request(
    request: AttendanceRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Employee creates attendance request (WFH, HALF_DAY, LEAVE, OTHER).

    Rules:
    - JWT required
    - user_id = current_user.id
    - request_type required (WFH, HALF_DAY, LEAVE, OTHER)
    - request_date required
    - reason required
    - If request_type = OTHER, other_request_text required
    - Cannot create duplicate PENDING request for same type and date
    - Status set to PENDING
    """
    # Validate request_type
    valid_types = ["WFH", "HALF_DAY", "LEAVE", "OTHER"]
    if request.request_type not in valid_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid request_type. Must be one of: {', '.join(valid_types)}"
        )

    # Validate OTHER requires other_request_text
    if request.request_type == "OTHER" and not request.other_request_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="other_request_text is required when request_type is OTHER"
        )

    # Check for duplicate PENDING request
    duplicate = db.query(AttendanceRequest).filter(
        AttendanceRequest.user_id == current_user.id,
        AttendanceRequest.request_type == request.request_type,
        AttendanceRequest.request_date == request.request_date,
        AttendanceRequest.status == "PENDING"
    ).first()

    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You already have a PENDING {request.request_type} request for {request.request_date}"
        )

    # Create request
    now = get_utc_now()
    db_request = AttendanceRequest(
        user_id=current_user.id,
        request_type=request.request_type,
        request_date=request.request_date,
        reason=request.reason,
        other_request_text=request.other_request_text,
        status="PENDING",
        created_at=now,
        updated_at=now
    )

    db.add(db_request)
    db.commit()
    db.refresh(db_request)

    return AttendanceRequestResponse(
        **{
            **db_request.__dict__,
            "employee_name": current_user.full_name,
            "employee_email": current_user.email,
            "employee_team": current_user.team
        }
    )


@router.get("/my-requests", response_model=AttendanceRequestListResponse)
def get_my_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Employee views own attendance requests.

    Rules:
    - JWT required
    - Returns only current_user requests
    - Sorted latest first
    """
    requests = db.query(AttendanceRequest).filter(
        AttendanceRequest.user_id == current_user.id
    ).order_by(AttendanceRequest.created_at.desc()).all()

    request_responses = []
    for req in requests:
        request_responses.append(
            AttendanceRequestResponse(
                **{
                    **req.__dict__,
                    "employee_name": current_user.full_name,
                    "employee_email": current_user.email,
                    "employee_team": current_user.team
                }
            )
        )

    return AttendanceRequestListResponse(
        total=len(request_responses),
        requests=request_responses
    )


@router.get("/requests/manage", response_model=AttendanceRequestListResponse)
def get_all_requests(
    current_user: User = Depends(get_current_user),
    status_filter: Optional[str] = Query(None, alias="status"),
    request_type: Optional[str] = Query(None),
    employee_name: Optional[str] = Query(None),
    team: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Admin/HR views all attendance requests with optional filters.

    Permission:
    - Admin or is_hr=true only

    Query parameters (optional):
    - status: PENDING, APPROVED, REJECTED
    - request_type: WFH, HALF_DAY, LEAVE, OTHER
    - employee_name: Search by employee name
    - team: Filter by team
    - start_date: Filter requests from this date
    - end_date: Filter requests to this date
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view attendance requests."
        )

    # Build query
    query = db.query(AttendanceRequest).join(User, AttendanceRequest.user_id == User.id)

    # Apply filters
    if status_filter:
        query = query.filter(AttendanceRequest.status == status_filter)

    if request_type:
        query = query.filter(AttendanceRequest.request_type == request_type)

    if employee_name:
        query = query.filter(User.full_name.ilike(f"%{employee_name}%"))

    if team:
        query = query.filter(User.team == team)

    if start_date:
        try:
            start = datetime.strptime(start_date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRequest.request_date >= start)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid start_date format. Use YYYY-MM-DD."
            )

    if end_date:
        try:
            end = datetime.strptime(end_date, "%Y-%m-%d").date()
            query = query.filter(AttendanceRequest.request_date <= end)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid end_date format. Use YYYY-MM-DD."
            )

    # Sort by latest first
    requests = query.order_by(AttendanceRequest.created_at.desc()).all()

    request_responses = []
    for req in requests:
        user = db.query(User).filter(User.id == req.user_id).first()
        request_responses.append(
            AttendanceRequestResponse(
                **{
                    **req.__dict__,
                    "employee_name": user.full_name if user else "Unknown",
                    "employee_email": user.email if user else "",
                    "employee_team": user.team if user else ""
                }
            )
        )

    return AttendanceRequestListResponse(
        total=len(request_responses),
        requests=request_responses
    )


@router.post("/requests/{request_id}/approve", response_model=AttendanceRequestResponse)
def approve_request(
    request_id: int,
    approval: AttendanceRequestApproveReject,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Admin/HR approves attendance request.

    Rules:
    - Admin or is_hr=true only
    - Only PENDING requests can be approved
    - Sets status = APPROVED
    - Records reviewed_by_id and reviewed_at
    - For WFH: Unlocks WFH check-in for that date (doesn't auto-mark attendance)
    - For HALF_DAY/LEAVE: Updates attendance_records accordingly
    - For OTHER: Only approves request, doesn't affect attendance
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to approve requests."
        )

    # Find request
    db_request = db.query(AttendanceRequest).filter(
        AttendanceRequest.id == request_id
    ).first()

    if not db_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Request not found"
        )

    # Check status is PENDING
    if db_request.status != "PENDING":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only PENDING requests can be approved. Current status: {db_request.status}"
        )

    # Update request
    now = get_utc_now()
    db_request.status = "APPROVED"
    db_request.reviewed_by_id = current_user.id
    db_request.reviewed_at = now
    if approval.admin_remark:
        db_request.admin_remark = approval.admin_remark
    db_request.updated_at = now

    # Handle request type specific logic
    if db_request.request_type in ["HALF_DAY", "LEAVE"]:
        # Create or update attendance record
        existing = db.query(AttendanceRecord).filter(
            AttendanceRecord.user_id == db_request.user_id,
            AttendanceRecord.date == db_request.request_date
        ).first()

        if existing:
            # Update existing record
            existing.status = "HALF_DAY" if db_request.request_type == "HALF_DAY" else "ON_LEAVE"
            existing.admin_remark = approval.admin_remark or existing.admin_remark
            existing.updated_at = now
        else:
            # Create new record
            new_record = AttendanceRecord(
                user_id=db_request.user_id,
                date=db_request.request_date,
                status="HALF_DAY" if db_request.request_type == "HALF_DAY" else "ON_LEAVE",
                work_mode="OFFICE",
                total_work_seconds=0,
                admin_remark=approval.admin_remark,
                created_at=now,
                updated_at=now
            )
            db.add(new_record)

    # Commit changes
    db.commit()
    db.refresh(db_request)

    # Send approval email and notification (after DB commit)
    email_notification_result = send_approval_email_and_notification(
        db=db,
        request=db_request,
        admin_remark=approval.admin_remark
    )

    # Get employee info
    user = db.query(User).filter(User.id == db_request.user_id).first()

    return AttendanceRequestResponse(
        **{
            **db_request.__dict__,
            "employee_name": user.full_name if user else "Unknown",
            "employee_email": user.email if user else "",
            "employee_team": user.team if user else ""
        }
    )


@router.post("/requests/{request_id}/reject", response_model=AttendanceRequestResponse)
def reject_request(
    request_id: int,
    rejection: AttendanceRequestApproveReject,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Admin/HR rejects attendance request.

    Rules:
    - Admin or is_hr=true only
    - Only PENDING requests can be rejected
    - Sets status = REJECTED
    - Records reviewed_by_id and reviewed_at
    - Does NOT affect existing attendance records
    """
    # Check permission
    if not can_manage_attendance(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to reject requests."
        )

    # Find request
    db_request = db.query(AttendanceRequest).filter(
        AttendanceRequest.id == request_id
    ).first()

    if not db_request:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Request not found"
        )

    # Check status is PENDING
    if db_request.status != "PENDING":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only PENDING requests can be rejected. Current status: {db_request.status}"
        )

    # Update request
    now = get_utc_now()
    db_request.status = "REJECTED"
    db_request.reviewed_by_id = current_user.id
    db_request.reviewed_at = now
    if rejection.admin_remark:
        db_request.admin_remark = rejection.admin_remark
    db_request.updated_at = now

    db.commit()
    db.refresh(db_request)

    # Send rejection email and notification (after DB commit)
    email_notification_result = send_rejection_email_and_notification(
        db=db,
        request=db_request,
        admin_remark=rejection.admin_remark
    )

    # Get employee info
    user = db.query(User).filter(User.id == db_request.user_id).first()

    return AttendanceRequestResponse(
        **{
            **db_request.__dict__,
            "employee_name": user.full_name if user else "Unknown",
            "employee_email": user.email if user else "",
            "employee_team": user.team if user else ""
        }
    )

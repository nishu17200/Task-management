from pydantic import BaseModel, Field, EmailStr
from typing import Optional
from datetime import datetime, date
from enum import Enum


class UserRole(str, Enum):
    ADMIN = "Admin"
    BRANCH_MANAGER = "Branch Manager"
    TEAM_LEAD = "Team Lead"
    EMPLOYEE = "Employee"


class UserStatus(str, Enum):
    PENDING_VERIFICATION = "Pending Verification"
    ACTIVE = "Active"
    INACTIVE = "Inactive"
    SUSPENDED = "Suspended"


class ImpactLevel(str, Enum):
    HIGH = "High"
    MEDIUM = "Medium"
    LOW = "Low"


class UrgencyLevel(str, Enum):
    HIGH = "High"
    MEDIUM = "Medium"
    LOW = "Low"


class PriorityLevel(str, Enum):
    P1 = "P1"
    P2 = "P2"
    P3 = "P3"
    P4 = "P4"


class TaskState(str, Enum):
    NEW = "New"
    IN_PROGRESS = "In Progress"
    ON_HOLD = "On Hold"
    NOT_COMPLETED = "Not Completed"
    RESOLVED = "Resolved"
    REOPENED = "Reopened"
    CLOSED = "Closed"
    CANCELED = "Canceled"


# Auth Schemas
class UserRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    confirm_password: str
    branch_id: int  # Required field for branch selection
    team_id: int  # Required field for team selection
    date_of_birth: Optional[date] = None  # Optional DOB


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: UserRole
    status: UserStatus
    email_verified: bool
    team: Optional[str] = None
    date_of_birth: Optional[date] = None
    is_hr: bool = False
    is_hr_admin: bool = False
    branch_id: Optional[int] = None
    team_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class TokenData(BaseModel):
    email: Optional[str] = None


class EmailVerificationRequest(BaseModel):
    email: EmailStr


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    password: Optional[str] = None
    date_of_birth: Optional[date] = None


class TaskCreate(BaseModel):
    caller: str
    short_description: str
    description: str
    category: str
    subcategory: str
    impact: ImpactLevel = ImpactLevel.MEDIUM
    urgency: UrgencyLevel = UrgencyLevel.MEDIUM
    assignment_group: str
    assigned_to: str
    assigned_to_id: int


class TaskUpdate(BaseModel):
    short_description: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    subcategory: Optional[str] = None
    impact: Optional[ImpactLevel] = None
    urgency: Optional[UrgencyLevel] = None
    state: Optional[TaskState] = None
    assignment_group: Optional[str] = None
    assigned_to: Optional[str] = None
    assigned_to_id: Optional[int] = None
    resolution_notes: Optional[str] = None


class TaskAssign(BaseModel):
    assigned_to: str
    assignment_group: str


class TaskAssignmentCreate(BaseModel):
    title: str
    description: str
    assigned_to_id: int
    scheduled_date: Optional[datetime] = None
    task_type: Optional[str] = "CUSTOM"


class TaskAssignmentResponse(BaseModel):
    id: int
    title: str
    description: str
    task_date: Optional[date] = None
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    assigned_to_id: Optional[int] = None
    assigned_employee_name: Optional[str] = None
    created_by_id: Optional[int] = None
    created_by_name: Optional[str] = None
    state: TaskState
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    actual_time_taken_seconds: int = 0
    completion_remark: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Employee task action schemas

class EmployeeTaskResponse(BaseModel):
    id: int
    title: str
    description: str
    task_date: Optional[date] = None
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    assigned_to_id: Optional[int] = None
    assigned_employee_name: Optional[str] = None
    created_by_id: Optional[int] = None
    created_by_name: Optional[str] = None
    state: TaskState
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    actual_time_taken_seconds: int = 0
    completion_remark: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class TaskStartRequest(BaseModel):
    pass


class TaskCompleteRequest(BaseModel):
    completion_remark: str = Field(..., min_length=1, max_length=1000)


class TaskResolve(BaseModel):
    state: TaskState = TaskState.RESOLVED
    resolution_notes: str


class TaskClose(BaseModel):
    state: TaskState = TaskState.CLOSED


class TaskCancel(BaseModel):
    state: TaskState = TaskState.CANCELED


class TaskResponse(BaseModel):
    id: int
    task_number: str
    caller: str
    created_by_id: Optional[int]
    short_description: str
    description: str
    category: str
    subcategory: str
    impact: ImpactLevel
    urgency: UrgencyLevel
    priority: PriorityLevel
    assignment_group: str
    assigned_to: Optional[str]
    assigned_to_id: Optional[int]
    state: TaskState
    resolution_notes: Optional[str]
    completion_remark: Optional[str] = None
    resolved_by_id: Optional[int]
    resolved_at: Optional[datetime]
    closed_by_id: Optional[int]
    closed_at: Optional[datetime]
    cancelled_by_id: Optional[int]
    cancelled_at: Optional[datetime]
    reopened_by_id: Optional[int]
    reopened_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    work_time_seconds: int = 0
    hold_time_seconds: int = 0
    reopen_count: int = 0
    work_started_at: Optional[datetime] = None
    hold_started_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# Enriched task details response shared across task views.
class TaskDetailsResponse(BaseModel):
    """
    Enriched task details with all relational data resolved.
    Used in Task Details modal across all dashboards.
    """
    id: int
    task_number: str
    title: Optional[str] = None
    short_description: Optional[str] = None
    description: Optional[str] = None
    caller_id: Optional[int] = None
    caller_name: Optional[str] = None
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None
    assigned_to_id: Optional[int] = None
    assigned_employee_name: Optional[str] = None
    task_type: Optional[str] = None
    task_date: Optional[date] = None
    state: TaskState
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    actual_time_taken_seconds: Optional[int] = None
    completion_remark: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Task History Enriched Response
class TaskHistoryResponse(BaseModel):
    """Task response enriched with related entity names (Branch, Team, Assigned By)"""
    id: int
    task_number: str
    title: Optional[str]
    short_description: str
    task_type: Optional[str]
    assigned_to_id: Optional[int]
    assigned_to: Optional[str]
    assigned_by: Optional[str]  # Full name of user who created task
    branch_id: Optional[int]
    branch_name: Optional[str]
    team_id: Optional[int]
    team_name: Optional[str]
    state: TaskState
    task_date: Optional[date]
    start_time: Optional[datetime]
    end_time: Optional[datetime]
    actual_time_taken_seconds: int
    completion_remark: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


# Attendance Schemas
class AttendanceCheckInRequest(BaseModel):
    work_mode: str = "OFFICE"
    wfh_reason: Optional[str] = None


class AttendanceRecordResponse(BaseModel):
    id: int
    user_id: int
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


class AttendanceTodayResponse(BaseModel):
    record: Optional[AttendanceRecordResponse] = None
    status: str


class AttendanceHistoryResponse(BaseModel):
    total_records: int
    records: list[AttendanceRecordResponse]


# Attendance Request Schemas
class AttendanceRequestCreate(BaseModel):
    request_type: str  # WFH, HALF_DAY, LEAVE, OTHER
    request_date: date
    reason: str
    other_request_text: Optional[str] = None

    class Config:
        from_attributes = True


class AttendanceRequestApproveReject(BaseModel):
    admin_remark: Optional[str] = None

    class Config:
        from_attributes = True


class AttendanceRequestResponse(BaseModel):
    id: int
    user_id: int
    employee_name: Optional[str] = None
    employee_email: Optional[str] = None
    employee_team: Optional[str] = None
    request_type: str
    request_date: date
    reason: str
    other_request_text: Optional[str] = None
    status: str
    reviewed_by_id: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    admin_remark: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class AttendanceRequestListResponse(BaseModel):
    total: int
    requests: list[AttendanceRequestResponse]


# Notification Schemas
class NotificationResponse(BaseModel):
    id: int
    user_id: int
    title: str
    message: str
    notification_type: str
    reference_type: Optional[str] = None
    reference_id: Optional[int] = None
    is_read: bool
    created_at: datetime
    read_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class UnreadCountResponse(BaseModel):
    unread_count: int


# Email Schemas
class EmailLogResponse(BaseModel):
    id: int
    user_id: Optional[int] = None
    email_to: str
    subject: str
    template_type: str
    reference_type: Optional[str] = None
    reference_id: Optional[int] = None
    status: str
    sent_at: Optional[datetime] = None
    error_message: Optional[str] = None
    date_key: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class EmailTestRequest(BaseModel):
    email_to: str


class EmailTestResponse(BaseModel):
    success: bool
    message: str
    email_log_id: Optional[int] = None


# Task Comment Schemas
class TaskCommentCreate(BaseModel):
    comment_text: str


class TaskCommentUpdate(BaseModel):
    comment_text: str


class TaskCommentResponse(BaseModel):
    id: int
    task_id: int
    user_id: int
    user_name: str
    user_role: str
    comment_text: str
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TaskCommentListResponse(BaseModel):
    total: int
    comments: list[TaskCommentResponse]


class TaskAttachmentResponse(BaseModel):
    id: int
    task_id: int
    uploaded_by_id: int
    uploaded_by_name: str
    original_filename: str
    file_size: int
    content_type: str
    created_at: datetime

    class Config:
        from_attributes = True


# Task analysis schemas

class TaskAnalysisSummaryResponse(BaseModel):
    total_tasks: int
    assigned_tasks: int
    in_progress_tasks: int
    completed_tasks: int
    total_actual_time_seconds: int
    average_actual_time_seconds: float


class BranchAnalysisRow(BaseModel):
    branch_id: int
    branch_name: str
    total_tasks: int
    assigned_tasks: int
    in_progress_tasks: int
    completed_tasks: int
    total_actual_time_seconds: int


class TeamAnalysisRow(BaseModel):
    branch_id: int
    branch_name: str
    team_id: int
    team_name: str
    total_tasks: int
    assigned_tasks: int
    in_progress_tasks: int
    completed_tasks: int
    total_actual_time_seconds: int


class BranchAnalysisSummaryResponse(BaseModel):
    branch_id: int
    branch_name: str
    total_tasks: int
    assigned_tasks: int
    in_progress_tasks: int
    completed_tasks: int
    total_actual_time_seconds: int
    average_actual_time_seconds: float


class TeamAnalysisSummaryResponse(BaseModel):
    team_id: int
    team_name: str
    branch_id: int
    branch_name: str
    total_tasks: int
    assigned_tasks: int
    in_progress_tasks: int
    completed_tasks: int
    total_actual_time_seconds: int
    average_actual_time_seconds: float


class TaskAnalysisTaskRow(BaseModel):
    task_id: int
    title: str
    description: str
    branch_name: str
    team_name: str
    assigned_employee_name: str
    state: str
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    actual_time_taken_seconds: int
    completion_remark: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class EmployeePerformanceEmployee(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    status: str
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    team_id: Optional[int] = None
    team_name: Optional[str] = None


class EmployeePerformanceSummary(BaseModel):
    total_tasks: int
    completed_tasks: int
    assigned_tasks: int
    in_progress_tasks: int
    not_completed_tasks: int = 0
    canceled_tasks: int
    total_time_seconds: int
    total_work_time_seconds: int
    average_time_seconds: float
    longest_task_seconds: int
    repeated_task_groups: int
    tasks_with_time: int


class EmployeePerformanceTaskRow(BaseModel):
    task_id: int
    task_number: str
    title: str
    description: str
    task_type: Optional[str] = None
    state: str
    branch_name: str
    team_name: str
    created_by_name: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    created_at: datetime
    task_date: Optional[date] = None
    actual_time_taken_seconds: int
    work_time_seconds: int
    time_taken_seconds: int
    completion_remark: Optional[str] = None


class EmployeePerformanceRepeatRow(BaseModel):
    title: str
    task_type: Optional[str] = None
    repeat_count: int
    completed_count: int
    total_time_seconds: int
    average_time_seconds: float
    max_time_seconds: int
    last_task_at: Optional[datetime] = None


class EmployeePerformanceResponse(BaseModel):
    employee: EmployeePerformanceEmployee
    summary: EmployeePerformanceSummary
    task_times: list[EmployeePerformanceTaskRow]
    repeat_analysis: list[EmployeePerformanceRepeatRow]
    slowest_tasks: list[EmployeePerformanceTaskRow]


class TaskAttachmentListResponse(BaseModel):
    total: int
    attachments: list[TaskAttachmentResponse]


# Daily Work Type Schemas
class DailyWorkTypeCreate(BaseModel):
    name: str
    description: Optional[str] = None
    default_team: Optional[str] = None
    unit_label: Optional[str] = None


class DailyWorkTypeUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    default_team: Optional[str] = None
    unit_label: Optional[str] = None


class DailyWorkTypeResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    default_team: Optional[str] = None
    unit_label: Optional[str] = None
    is_active: bool
    created_by_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True


# Daily Work Entry Schemas
class DailyWorkEntryCreate(BaseModel):
    work_date: Optional[date] = None
    work_type_id: Optional[int] = None
    custom_work_type_name: Optional[str] = None
    work_title: Optional[str] = None
    platform: Optional[str] = None
    reference_no: Optional[str] = None
    quantity: Optional[int] = 0
    status: Optional[str] = "PENDING"
    priority: Optional[str] = None
    remarks: Optional[str] = None


class DailyWorkEntryUpdate(BaseModel):
    work_date: Optional[date] = None
    work_type_id: Optional[int] = None
    work_title: Optional[str] = None
    platform: Optional[str] = None
    reference_no: Optional[str] = None
    quantity: Optional[int] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    remarks: Optional[str] = None
    admin_remark: Optional[str] = None


class DailyWorkStatusUpdate(BaseModel):
    status: str
    admin_remark: Optional[str] = None


class DailyWorkEntryResponse(BaseModel):
    id: int
    work_date: date
    employee_id: int
    employee_name: Optional[str] = None
    employee_email: Optional[str] = None
    team: Optional[str] = None
    work_type_id: Optional[int] = None
    work_type_name: Optional[str] = None
    work_title: str
    platform: Optional[str] = None
    reference_no: Optional[str] = None
    quantity: int
    status: str
    priority: Optional[str] = None
    assigned_by_id: Optional[int] = None
    is_self_entry: bool
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    time_spent_seconds: int
    remarks: Optional[str] = None
    admin_remark: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class DailyWorkListResponse(BaseModel):
    total: int
    entries: list[DailyWorkEntryResponse]


class DailyWorkRepeatAnalysisItem(BaseModel):
    work_type_id: Optional[int] = None
    work_type_name: str
    platform: Optional[str] = None
    team: Optional[str] = None
    repeat_count: int
    total_quantity: int
    completed_count: int
    pending_count: int
    in_progress_count: int
    on_hold_count: int
    cancelled_count: int
    total_time_spent_seconds: int
    average_time_spent_seconds: int
    employees_involved: list[str]
    last_performed: Optional[date] = None


class DailyWorkRepeatAnalysisResponse(BaseModel):
    total_repeated_works: int
    total_entries_analyzed: int
    items: list[DailyWorkRepeatAnalysisItem]

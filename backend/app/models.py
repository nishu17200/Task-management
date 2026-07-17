from sqlalchemy import Column, Integer, String, DateTime, Enum, Boolean, Date, ForeignKey, Text
from sqlalchemy.sql import func
from .database import Base
import enum
from datetime import datetime, timezone


class UserRole(str, enum.Enum):
    ADMIN = "Admin"
    BRANCH_MANAGER = "Branch Manager"
    TEAM_LEAD = "Team Lead"
    EMPLOYEE = "Employee"


class UserStatus(str, enum.Enum):
    PENDING_VERIFICATION = "Pending Verification"
    ACTIVE = "Active"
    INACTIVE = "Inactive"
    SUSPENDED = "Suspended"


class TaskState(str, enum.Enum):
    NEW = "New"
    IN_PROGRESS = "In Progress"
    ON_HOLD = "On Hold"
    RESOLVED = "Resolved"
    REOPENED = "Reopened"
    CLOSED = "Closed"
    CANCELED = "Canceled"


class ImpactLevel(str, enum.Enum):
    HIGH = "High"
    MEDIUM = "Medium"
    LOW = "Low"


class UrgencyLevel(str, enum.Enum):
    HIGH = "High"
    MEDIUM = "Medium"
    LOW = "Low"


class PriorityLevel(str, enum.Enum):
    P1 = "P1"
    P2 = "P2"
    P3 = "P3"
    P4 = "P4"


class Branch(Base):
    __tablename__ = "branches"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False, index=True)
    code = Column(String(50), unique=True, nullable=True, index=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<Branch(name={self.name}, code={self.code}, is_active={self.is_active})>"


class Team(Base):
    __tablename__ = "teams"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    team_lead_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    is_deleted = Column(Boolean, default=False, nullable=False, index=True)
    deleted_at = Column(DateTime, nullable=True, index=True)
    deleted_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<Team(name={self.name}, branch_id={self.branch_id}, team_lead_id={self.team_lead_id})>"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(Enum(UserRole, native_enum=False), default=UserRole.EMPLOYEE, nullable=False)
    status = Column(Enum(UserStatus), default=UserStatus.PENDING_VERIFICATION, nullable=False)
    email_verified = Column(Boolean, default=False, nullable=False)
    team = Column(String(100), nullable=True)
    date_of_birth = Column(Date, nullable=True)
    verification_token = Column(String(255), nullable=True, index=True)
    verification_token_expires_at = Column(DateTime, nullable=True)
    is_hr = Column(Boolean, default=False, nullable=False)
    is_hr_admin = Column(Boolean, default=False, nullable=False, index=True)
    is_deleted = Column(Boolean, default=False, nullable=False, index=True)
    deleted_at = Column(DateTime, nullable=True, index=True)
    deleted_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=True, index=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<User(email={self.email}, role={self.role}, team={self.team}, branch_id={self.branch_id}, team_id={self.team_id}, status={self.status})>"


class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    task_number = Column(String(50), unique=True, index=True, nullable=False)
    caller = Column(String(255), nullable=False)
    created_by_id = Column(Integer, nullable=True, index=True)
    assigned_to = Column(String(255), nullable=True)
    assigned_to_id = Column(Integer, nullable=True, index=True)
    assignment_group = Column(String(100), nullable=False)
    short_description = Column(String(500), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(100), nullable=False)
    subcategory = Column(String(100), nullable=False)
    impact = Column(Enum(ImpactLevel), default=ImpactLevel.MEDIUM, nullable=False)
    urgency = Column(Enum(UrgencyLevel), default=UrgencyLevel.MEDIUM, nullable=False)
    priority = Column(Enum(PriorityLevel), default=PriorityLevel.P3, nullable=False)
    state = Column(Enum(TaskState), default=TaskState.NEW, nullable=False)
    resolution_notes = Column(Text, nullable=True)
    resolved_by_id = Column(Integer, nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    closed_by_id = Column(Integer, nullable=True)
    closed_at = Column(DateTime, nullable=True)
    cancelled_by_id = Column(Integer, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)
    reopened_by_id = Column(Integer, nullable=True)
    reopened_at = Column(DateTime, nullable=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=True, index=True)
    title = Column(String(255), nullable=True)
    task_type = Column(String(50), default="CUSTOM", nullable=True)
    task_date = Column(Date, nullable=True, index=True)
    start_time = Column(DateTime, nullable=True)
    end_time = Column(DateTime, nullable=True)
    actual_time_taken_seconds = Column(Integer, default=0, nullable=False)
    completed_at = Column(DateTime, nullable=True)
    completion_remark = Column(Text, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)
    work_time_seconds = Column(Integer, default=0, nullable=False)
    hold_time_seconds = Column(Integer, default=0, nullable=False)
    reopen_count = Column(Integer, default=0, nullable=False)
    work_started_at = Column(DateTime, nullable=True)
    hold_started_at = Column(DateTime, nullable=True)
    is_archived = Column(Boolean, default=False, nullable=False, index=True)
    archived_at = Column(DateTime, nullable=True, index=True)

    def __repr__(self):
        return f"<Task(task_number={self.task_number}, state={self.state}, branch_id={self.branch_id}, team_id={self.team_id})>"


class RepeatableTask(Base):
    __tablename__ = "repeatable_tasks"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False, unique=True, index=True)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<RepeatableTask(name={self.name}, is_active={self.is_active})>"


class EmployeeRepeatableTask(Base):
    __tablename__ = "employee_repeatable_tasks"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False, index=True)
    description = Column(Text, nullable=True)
    assigned_to_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True, index=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=True, index=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<EmployeeRepeatableTask(name={self.name}, assigned_to_id={self.assigned_to_id}, is_active={self.is_active})>"


class TaskStateHistory(Base):
    __tablename__ = "task_state_history"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, nullable=False, index=True)
    old_state = Column(Enum(TaskState), nullable=True)
    new_state = Column(Enum(TaskState), nullable=False)
    changed_by_id = Column(Integer, nullable=True, index=True)
    changed_at = Column(DateTime, server_default=func.now(), nullable=False, index=True)
    remarks = Column(Text, nullable=True)

    def __repr__(self):
        return f"<TaskStateHistory(task_id={self.task_id}, {self.old_state}→{self.new_state})>"


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    check_in_time = Column(DateTime, nullable=True)
    check_out_time = Column(DateTime, nullable=True)
    total_work_seconds = Column(Integer, default=0, nullable=False)
    work_mode = Column(String(50), default="OFFICE", nullable=False)
    status = Column(String(50), default="PRESENT", nullable=False)
    wfh_reason = Column(Text, nullable=True)
    admin_remark = Column(Text, nullable=True)
    approved_by_id = Column(Integer, nullable=True)
    approved_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<AttendanceRecord(user_id={self.user_id}, date={self.date}, status={self.status})>"


class AttendanceRequest(Base):
    __tablename__ = "attendance_requests"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    request_type = Column(String(50), nullable=False)
    request_date = Column(Date, nullable=False, index=True)
    reason = Column(Text, nullable=False)
    other_request_text = Column(Text, nullable=True)
    status = Column(String(50), default="PENDING", nullable=False, index=True)
    reviewed_by_id = Column(Integer, nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    admin_remark = Column(Text, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<AttendanceRequest(user_id={self.user_id}, request_type={self.request_type}, request_date={self.request_date}, status={self.status})>"


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(100), nullable=False, index=True)
    reference_type = Column(String(100), nullable=True)
    reference_id = Column(Integer, nullable=True)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    date_key = Column(String(50), nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False, index=True)
    read_at = Column(DateTime, nullable=True)

    def __repr__(self):
        return f"<Notification(user_id={self.user_id}, notification_type={self.notification_type}, is_read={self.is_read})>"


class EmailLog(Base):
    __tablename__ = "email_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True, index=True)
    email_to = Column(String(255), nullable=False)
    subject = Column(String(255), nullable=False)
    template_type = Column(String(100), nullable=False, index=True)
    reference_type = Column(String(100), nullable=True)
    reference_id = Column(Integer, nullable=True)
    status = Column(String(50), default="PENDING", nullable=False, index=True)
    sent_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)
    date_key = Column(String(50), nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<EmailLog(user_id={self.user_id}, email_to={self.email_to}, template_type={self.template_type}, status={self.status})>"


class TaskComment(Base):
    __tablename__ = "task_comments"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, nullable=False, index=True)
    user_id = Column(Integer, nullable=False, index=True)
    comment_text = Column(Text, nullable=False)
    is_deleted = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False, index=True)
    updated_at = Column(DateTime, nullable=True)
    deleted_at = Column(DateTime, nullable=True)
    deleted_by_id = Column(Integer, nullable=True)

    def __repr__(self):
        return f"<TaskComment(task_id={self.task_id}, user_id={self.user_id}, is_deleted={self.is_deleted})>"


class TaskAttachment(Base):
    __tablename__ = "task_attachments"

    id = Column(Integer, primary_key=True, index=True)
    task_id = Column(Integer, nullable=False, index=True)
    uploaded_by_id = Column(Integer, nullable=False, index=True)
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True, index=True)
    file_path = Column(String(1000), nullable=False)
    file_size = Column(Integer, nullable=False)
    content_type = Column(String(255), nullable=False)
    is_deleted = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False, index=True)
    deleted_at = Column(DateTime, nullable=True)
    deleted_by_id = Column(Integer, nullable=True)

    def __repr__(self):
        return f"<TaskAttachment(task_id={self.task_id}, uploaded_by_id={self.uploaded_by_id}, is_deleted={self.is_deleted})>"


class DailyWorkType(Base):
    __tablename__ = "daily_work_types"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False, index=True)
    description = Column(Text, nullable=True)
    default_team = Column(String(100), nullable=True)
    unit_label = Column(String(50), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    created_by_id = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=True)

    def __repr__(self):
        return f"<DailyWorkType(name={self.name}, is_active={self.is_active})>"


class DailyWorkEntry(Base):
    __tablename__ = "daily_work_entries"

    id = Column(Integer, primary_key=True, index=True)
    work_date = Column(Date, nullable=False, index=True)
    employee_id = Column(Integer, nullable=False, index=True)
    team = Column(String(100), nullable=True)
    work_type_id = Column(Integer, nullable=True, index=True)
    work_type_name = Column(String(150), nullable=True)
    work_title = Column(String(255), nullable=False)
    platform = Column(String(100), nullable=True)
    reference_no = Column(String(150), nullable=True)
    quantity = Column(Integer, default=0, nullable=False)
    status = Column(String(50), default="PENDING", nullable=False, index=True)
    priority = Column(String(50), nullable=True)
    assigned_by_id = Column(Integer, nullable=True)
    is_self_entry = Column(Boolean, default=True, nullable=False)
    start_time = Column(DateTime, nullable=True)
    end_time = Column(DateTime, nullable=True)
    time_spent_seconds = Column(Integer, default=0, nullable=False)
    remarks = Column(Text, nullable=True)
    admin_remark = Column(Text, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False, index=True)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=True)
    completed_at = Column(DateTime, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)

    def __repr__(self):
        return f"<DailyWorkEntry(work_date={self.work_date}, employee_id={self.employee_id}, status={self.status})>"

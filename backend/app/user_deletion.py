"""
Comprehensive User Deletion Service
Handles cascade deletion of all user-related data from database

When a user is deleted:
1. All their tasks are deleted
2. All their attendance records are deleted
3. All their daily work entries are deleted
4. All their comments are deleted
5. All their notifications are deleted
6. All their email logs are deleted
7. All their attachments are deleted
8. All assignment history is cleared
9. Team lead role is removed
10. User record is finally deleted

Data is deleted with proper foreign key handling.
"""

from sqlalchemy.orm import Session
from sqlalchemy import or_, func
from datetime import datetime
from .models import (
    User, Task, AttendanceRecord, DailyWorkEntry, TaskComment,
    Notification, EmailLog, TaskAttachment, AttendanceRequest,
    EmployeeRepeatableTask, TaskStateHistory, DailyWorkType, Team
)
import logging

logger = logging.getLogger(__name__)


class UserDeletionService:
    """Service to handle complete user deletion with cascade cleanup"""

    @staticmethod
    def delete_user_completely(user_id: int, db: Session, admin_user: User = None) -> dict:
        """
        Completely delete a user and all related data from database.

        Args:
            user_id: User ID to delete
            db: Database session
            admin_user: Admin user performing the deletion (for audit trail)

        Returns:
            Dictionary with deletion summary

        Raises:
            ValueError: If user not found
            Exception: If any deletion fails
        """
        print(f"\n{'='*80}")
        print(f"[DELETE] COMPLETE USER DELETION - CASCADING ALL DATA")
        print(f"{'='*80}")
        print(f"User ID: {user_id}")
        if admin_user:
            print(f"Requested by: {admin_user.email}")

        # Find user
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise ValueError(f"User not found: {user_id}")

        user_email = user.email
        user_name = user.full_name

        print(f"Target User: {user_name} ({user_email})")

        # Track deletion summary
        summary = {
            "user_id": user_id,
            "user_email": user_email,
            "user_name": user_name,
            "deleted_at": datetime.utcnow(),
            "deleted_by": admin_user.email if admin_user else "system",
            "records_deleted": {}
        }

        try:
            # Step 1: Delete tasks created by user
            tasks_count = UserDeletionService._delete_user_tasks(user_id, db)
            summary["records_deleted"]["tasks"] = tasks_count
            print(f"[OK] Deleted {tasks_count} tasks")

            # Step 2: Delete attendance records
            attendance_count = UserDeletionService._delete_user_attendance(user_id, db)
            summary["records_deleted"]["attendance"] = attendance_count
            print(f"[OK] Deleted {attendance_count} attendance records")

            # Step 3: Delete attendance requests
            requests_count = UserDeletionService._delete_user_attendance_requests(user_id, db)
            summary["records_deleted"]["attendance_requests"] = requests_count
            print(f"[OK] Deleted {requests_count} attendance requests")

            # Step 4: Delete daily work entries
            work_count = UserDeletionService._delete_user_daily_work(user_id, db)
            summary["records_deleted"]["daily_work"] = work_count
            print(f"[OK] Deleted {work_count} daily work entries")

            # Step 5: Delete repeatable task assignments
            repeatable_count = UserDeletionService._delete_user_repeatable_tasks(user_id, db)
            summary["records_deleted"]["repeatable_tasks"] = repeatable_count
            print(f"[OK] Deleted {repeatable_count} repeatable task assignments")

            # Step 6: Delete task comments
            comments_count = UserDeletionService._delete_user_comments(user_id, db)
            summary["records_deleted"]["comments"] = comments_count
            print(f"[OK] Deleted {comments_count} task comments")

            # Step 7: Delete task attachments
            attachments_count = UserDeletionService._delete_user_attachments(user_id, db)
            summary["records_deleted"]["attachments"] = attachments_count
            print(f"[OK] Deleted {attachments_count} task attachments")

            # Step 8: Delete task state history created by user
            history_count = UserDeletionService._delete_user_task_state_history(user_id, db)
            summary["records_deleted"]["task_state_history"] = history_count
            print(f"[OK] Deleted {history_count} task state history records")

            # Step 9: Delete notifications
            notifications_count = UserDeletionService._delete_user_notifications(user_id, db)
            summary["records_deleted"]["notifications"] = notifications_count
            print(f"[OK] Deleted {notifications_count} notifications")

            # Step 10: Delete email logs
            emails_count = UserDeletionService._delete_user_email_logs(user_id, user_email, db)
            summary["records_deleted"]["email_logs"] = emails_count
            print(f"[OK] Deleted {emails_count} email logs")

            # Step 11: Clear team lead assignments
            team_count = UserDeletionService._clear_team_lead_assignments(user_id, db)
            summary["records_deleted"]["teams_cleared"] = team_count
            print(f"[OK] Cleared team lead role from {team_count} teams")

            # Step 12: Clear task assignments where user was assigned_to
            task_assign_count = UserDeletionService._clear_task_assignments(user_id, db)
            summary["records_deleted"]["tasks_unassigned"] = task_assign_count
            print(f"[OK] Cleared assignment from {task_assign_count} tasks")

            # Step 13: Clear branch manager assignments
            branch_count = UserDeletionService._clear_branch_assignments(user_id, db)
            summary["records_deleted"]["branch_unassigned"] = branch_count
            print(f"[OK] Cleared branch assignment from {branch_count} branches")

            # Step 14: Clear nullable references to this user from shared records
            refs_cleared = UserDeletionService._clear_user_references(user_id, db)
            summary["records_deleted"]["user_references_cleared"] = refs_cleared
            print(f"[OK] Cleared {refs_cleared} user references")

            # Step 15: Finally delete the user
            db.delete(user)
            db.commit()
            summary["records_deleted"]["user"] = 1
            print(f"[OK] User record deleted: {user_email}")

            print(f"\n{'='*80}")
            print(f"[SUCCESS] USER COMPLETELY DELETED")
            print(f"{'='*80}")
            print(f"Total Records Deleted: {sum(summary['records_deleted'].values())}")
            print(f"{'='*80}\n")

            return summary

        except Exception as e:
            db.rollback()
            print(f"[ERROR] Deletion failed: {str(e)}")
            raise Exception(f"Error during user deletion: {str(e)}")

    @staticmethod
    def _delete_user_tasks(user_id: int, db: Session) -> int:
        """Delete all tasks created by user"""
        tasks = db.query(Task).filter(Task.created_by_id == user_id).all()
        count = len(tasks)
        task_ids = [task.id for task in tasks]
        if task_ids:
            db.query(TaskComment).filter(
                TaskComment.task_id.in_(task_ids)
            ).delete(synchronize_session=False)
            db.query(TaskAttachment).filter(
                TaskAttachment.task_id.in_(task_ids)
            ).delete(synchronize_session=False)
            db.query(TaskStateHistory).filter(
                TaskStateHistory.task_id.in_(task_ids)
            ).delete(synchronize_session=False)
        for task in tasks:
            db.delete(task)
        db.flush()
        return count

    @staticmethod
    def _delete_user_attendance(user_id: int, db: Session) -> int:
        """Delete all attendance records for user"""
        records = db.query(AttendanceRecord).filter(
            AttendanceRecord.user_id == user_id
        ).all()
        count = len(records)
        for record in records:
            db.delete(record)
        db.flush()
        return count

    @staticmethod
    def _delete_user_attendance_requests(user_id: int, db: Session) -> int:
        """Delete all attendance requests made by user"""
        requests = db.query(AttendanceRequest).filter(
            AttendanceRequest.user_id == user_id
        ).all()
        count = len(requests)
        for req in requests:
            db.delete(req)
        db.flush()
        return count

    @staticmethod
    def _delete_user_daily_work(user_id: int, db: Session) -> int:
        """Delete all daily work entries for user"""
        entries = db.query(DailyWorkEntry).filter(
            DailyWorkEntry.employee_id == user_id
        ).all()
        count = len(entries)
        for entry in entries:
            db.delete(entry)
        db.flush()
        return count

    @staticmethod
    def _delete_user_repeatable_tasks(user_id: int, db: Session) -> int:
        """Delete repeatable task assignments owned by the user"""
        tasks = db.query(EmployeeRepeatableTask).filter(
            EmployeeRepeatableTask.assigned_to_id == user_id
        ).all()
        count = len(tasks)
        for task in tasks:
            db.delete(task)
        db.flush()
        return count

    @staticmethod
    def _delete_user_comments(user_id: int, db: Session) -> int:
        """Delete all comments made by user"""
        comments = db.query(TaskComment).filter(
            TaskComment.user_id == user_id
        ).all()
        count = len(comments)
        for comment in comments:
            db.delete(comment)
        db.flush()
        return count

    @staticmethod
    def _delete_user_attachments(user_id: int, db: Session) -> int:
        """Delete all attachments uploaded by user"""
        attachments = db.query(TaskAttachment).filter(
            TaskAttachment.uploaded_by_id == user_id
        ).all()
        count = len(attachments)
        for attachment in attachments:
            db.delete(attachment)
        db.flush()
        return count

    @staticmethod
    def _delete_user_task_state_history(user_id: int, db: Session) -> int:
        """Delete task history entries changed by user"""
        history_rows = db.query(TaskStateHistory).filter(
            TaskStateHistory.changed_by_id == user_id
        ).all()
        count = len(history_rows)
        for row in history_rows:
            db.delete(row)
        db.flush()
        return count

    @staticmethod
    def _delete_user_notifications(user_id: int, db: Session) -> int:
        """Delete all notifications for user"""
        notifications = db.query(Notification).filter(
            Notification.user_id == user_id
        ).all()
        count = len(notifications)
        for notification in notifications:
            db.delete(notification)
        db.flush()
        return count

    @staticmethod
    def _delete_user_email_logs(user_id: int, user_email: str, db: Session) -> int:
        """Delete all email logs for user"""
        filters = [EmailLog.user_id == user_id]
        if user_email:
            filters.append(func.lower(EmailLog.email_to) == user_email.lower())

        emails = db.query(EmailLog).filter(
            or_(*filters)
        ).all()
        count = len(emails)
        for email in emails:
            db.delete(email)
        db.flush()
        return count

    @staticmethod
    def _clear_team_lead_assignments(user_id: int, db: Session) -> int:
        """Clear team lead role assignments"""
        teams = db.query(Team).filter(Team.team_lead_id == user_id).all()
        count = len(teams)
        for team in teams:
            team.team_lead_id = None
        db.flush()
        return count

    @staticmethod
    def _clear_task_assignments(user_id: int, db: Session) -> int:
        """Clear task assignments where user was assigned_to"""
        tasks = db.query(Task).filter(Task.assigned_to_id == user_id).all()
        count = len(tasks)
        for task in tasks:
            task.assigned_to_id = None
            task.assigned_to = None
        db.flush()
        return count

    @staticmethod
    def _clear_branch_assignments(user_id: int, db: Session) -> int:
        """Clear branch manager assignments"""
        # Branches currently do not store a manager_id; users point to branches.
        return 0

    @staticmethod
    def _clear_field(model, field_name: str, user_id: int, db: Session) -> int:
        """Set a nullable user reference field to NULL."""
        field = getattr(model, field_name)
        rows = db.query(model).filter(field == user_id).all()
        for row in rows:
            setattr(row, field_name, None)
        return len(rows)

    @staticmethod
    def _clear_user_references(user_id: int, db: Session) -> int:
        """Clear nullable references to user from shared records."""
        references = [
            (Task, "created_by_id"),
            (Task, "resolved_by_id"),
            (Task, "closed_by_id"),
            (Task, "cancelled_by_id"),
            (Task, "reopened_by_id"),
            (AttendanceRecord, "approved_by_id"),
            (AttendanceRequest, "reviewed_by_id"),
            (TaskComment, "deleted_by_id"),
            (TaskAttachment, "deleted_by_id"),
            (DailyWorkEntry, "assigned_by_id"),
            (DailyWorkType, "created_by_id"),
            (EmployeeRepeatableTask, "created_by_id"),
            (Team, "deleted_by_id"),
            (User, "deleted_by_id"),
        ]

        count = 0
        for model, field_name in references:
            count += UserDeletionService._clear_field(model, field_name, user_id, db)
        db.flush()
        return count


def delete_user_by_email(email: str, db: Session, admin_user: User = None) -> dict:
    """
    Delete a user by email with complete cascade cleanup.

    Args:
        email: Email of user to delete
        db: Database session
        admin_user: Admin performing deletion

    Returns:
        Deletion summary
    """
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise ValueError(f"User not found: {email}")

    return UserDeletionService.delete_user_completely(user.id, db, admin_user)


def delete_user_by_id(user_id: int, db: Session, admin_user: User = None) -> dict:
    """
    Delete a user by ID with complete cascade cleanup.

    Args:
        user_id: ID of user to delete
        db: Database session
        admin_user: Admin performing deletion

    Returns:
        Deletion summary
    """
    return UserDeletionService.delete_user_completely(user_id, db, admin_user)

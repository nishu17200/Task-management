"""
Task archival utilities - safe soft-delete of tasks older than 3 months.

Archive logic:
- Tasks with task_date < (today_ist - 3 calendar months) are marked archived
- Fallback to created_at if task_date is null
- Only marks is_archived=False tasks (idempotent)
- Does not hard-delete (foreign key safe)
"""

from sqlalchemy.orm import Session
from sqlalchemy import and_, or_, func
from .models import Task
from .timezone_utils import get_today_ist, get_utc_now
from .retention_utils import RETENTION_MONTHS, subtract_months
import logging

logger = logging.getLogger(__name__)


def auto_archive_old_tasks(db: Session) -> dict:
    """
    Automatically archive tasks older than 3 calendar months.

    Archive condition: task_date < (today_ist - 3 calendar months)
    Fallback: If task_date is null, use created_at.date()

    Returns:
        dict: {
            'archived_count': int,
            'total_eligible': int,
            'success': bool,
            'error': str or None
        }
    """
    try:
        today_ist = get_today_ist()
        cutoff_date = subtract_months(today_ist, RETENTION_MONTHS)

        logger.info(f"Starting task archival process")
        logger.info(f"Today (IST): {today_ist}")
        logger.info(f"Cutoff date ({RETENTION_MONTHS} months ago): {cutoff_date}")
        logger.info(f"Will archive tasks with task_date < {cutoff_date}")

        # Find all eligible tasks that aren't already archived
        # Condition: (task_date < cutoff AND task_date IS NOT NULL)
        #            OR (task_date IS NULL AND created_at.date() < cutoff)
        # AND is_archived = False
        eligible_tasks = db.query(Task).filter(
            Task.is_archived == False,  # Only non-archived tasks
            or_(
                and_(
                    Task.task_date != None,
                    Task.task_date < cutoff_date
                ),
                and_(
                    Task.task_date == None,
                    func.date(Task.created_at) < cutoff_date
                )
            )
        ).all()

        total_eligible = len(eligible_tasks)
        logger.info(f"Found {total_eligible} eligible tasks to archive")

        if total_eligible == 0:
            logger.info("No tasks to archive")
            return {
                'archived_count': 0,
                'total_eligible': 0,
                'success': True,
                'error': None
            }

        # Archive each task
        archived_count = 0
        now_utc = get_utc_now()

        for task in eligible_tasks:
            try:
                task.is_archived = True
                task.archived_at = now_utc
                db.add(task)
                archived_count += 1

                if archived_count % 100 == 0:
                    logger.info(f"Archived {archived_count} tasks...")

            except Exception as e:
                logger.error(f"Error archiving task {task.id}: {str(e)}")
                continue

        # Commit all changes
        try:
            db.commit()
            logger.info(f"Successfully archived {archived_count} tasks")
        except Exception as e:
            db.rollback()
            logger.error(f"Error committing archive transaction: {str(e)}")
            return {
                'archived_count': 0,
                'total_eligible': total_eligible,
                'success': False,
                'error': f"Commit failed: {str(e)}"
            }

        return {
            'archived_count': archived_count,
            'total_eligible': total_eligible,
            'success': True,
            'error': None
        }

    except Exception as e:
        logger.error(f"Error in auto_archive_old_tasks: {str(e)}")
        return {
            'archived_count': 0,
            'total_eligible': 0,
            'success': False,
            'error': str(e)
        }


__all__ = ['auto_archive_old_tasks']

#!/usr/bin/env python
from datetime import date, datetime

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models import AttendanceRecord, AttendanceRequest, Base, TaskState, TaskStateHistory
from app.retention_utils import cleanup_old_attendance_and_history, get_retention_cutoff


engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def main():
    db = TestingSessionLocal()
    try:
        today = date(2026, 7, 14)
        cutoff = get_retention_cutoff(today)

        old_date = date(2026, 4, 13)
        cutoff_date = date(2026, 4, 14)
        recent_date = date(2026, 7, 14)

        db.add_all(
            [
                AttendanceRecord(user_id=1, date=old_date, status="PRESENT"),
                AttendanceRecord(user_id=1, date=cutoff_date, status="PRESENT"),
                AttendanceRecord(user_id=1, date=recent_date, status="PRESENT"),
                AttendanceRequest(
                    user_id=1,
                    request_type="WFH",
                    request_date=old_date,
                    reason="old",
                ),
                AttendanceRequest(
                    user_id=1,
                    request_type="WFH",
                    request_date=cutoff_date,
                    reason="cutoff",
                ),
                TaskStateHistory(
                    task_id=1,
                    new_state=TaskState.NEW,
                    changed_at=datetime(2026, 4, 13, 23, 59, 59),
                ),
                TaskStateHistory(
                    task_id=1,
                    new_state=TaskState.NEW,
                    changed_at=datetime(2026, 4, 14, 0, 0, 0),
                ),
            ]
        )
        db.commit()

        result = cleanup_old_attendance_and_history(db, today=today)

        assert result["success"] is True
        assert cutoff == cutoff_date
        assert result["attendance_records_deleted"] == 1
        assert result["attendance_requests_deleted"] == 1
        assert result["task_state_history_deleted"] == 1
        assert db.query(AttendanceRecord).count() == 2
        assert db.query(AttendanceRequest).count() == 1
        assert db.query(TaskStateHistory).count() == 1

        print("[OK] Retention cleanup keeps exactly the latest 3 calendar months")
    finally:
        db.close()


if __name__ == "__main__":
    main()

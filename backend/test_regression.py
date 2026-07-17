import sys
sys.path.insert(0, '.')

print("=" * 70)
print("REGRESSION TEST - VERIFYING EXISTING FUNCTIONALITY")
print("=" * 70)
print("")

from app.database import SessionLocal
from app.models import User, Task, TaskComment, TaskAttachment, AttendanceRecord

db = SessionLocal()

try:
    # Test 1: Users table
    print("[1] Users table...")
    user_count = db.query(User).count()
    print(f"    OK - Users table exists, {user_count} users")
    
    # Test 2: Tasks table
    print("[2] Tasks table...")
    task_count = db.query(Task).count()
    print(f"    OK - Tasks table exists, {task_count} tasks")
    
    # Test 3: Task comments
    print("[3] Task comments table...")
    comment_count = db.query(TaskComment).count()
    print(f"    OK - Task comments table exists, {comment_count} comments")
    
    # Test 4: Task attachments
    print("[4] Task attachments table...")
    attachment_count = db.query(TaskAttachment).count()
    print(f"    OK - Task attachments table exists, {attachment_count} attachments")
    
    # Test 5: Attendance records
    print("[5] Attendance records table...")
    attendance_count = db.query(AttendanceRecord).count()
    print(f"    OK - Attendance records table exists, {attendance_count} records")
    
    print("")
    print("=" * 70)
    print("REGRESSION TEST PASSED - ALL EXISTING TABLES INTACT")
    print("=" * 70)
    
except Exception as e:
    print(f"ERROR: {str(e)}")
    import traceback
    traceback.print_exc()
    sys.exit(1)
finally:
    db.close()

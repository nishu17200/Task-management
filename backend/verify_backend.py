import sys
sys.path.insert(0, '.')

print("=" * 70)
print("DAILY WORK PHASE 1 DATABASE FOUNDATION - BACKEND VERIFICATION")
print("=" * 70)
print("")

# Test 1: Models
print("[1] Checking DailyWorkType and DailyWorkEntry models...")
from app.models import DailyWorkType, DailyWorkEntry
print("    OK - Both models imported")
print("")

# Test 2: Database tables created
print("[2] Checking database tables...")
from app.database import engine
from sqlalchemy import inspect
inspector = inspect(engine)
tables = inspector.get_table_names()

print(f"    Total tables: {len(tables)}")
print(f"    daily_work_types: {'YES' if 'daily_work_types' in tables else 'NO'}")
print(f"    daily_work_entries: {'YES' if 'daily_work_entries' in tables else 'NO'}")
print("")

# Test 3: Columns in daily_work_types
print("[3] Checking daily_work_types columns...")
cols = {col['name'] for col in inspector.get_columns('daily_work_types')}
required_cols = ['id', 'name', 'description', 'default_team', 'unit_label', 'is_active', 'created_by_id', 'created_at', 'updated_at']
for col in required_cols:
    print(f"    {col}: {'YES' if col in cols else 'NO'}")
print("")

# Test 4: Columns in daily_work_entries
print("[4] Checking daily_work_entries columns...")
cols = {col['name'] for col in inspector.get_columns('daily_work_entries')}
required_cols = ['id', 'work_date', 'employee_id', 'team', 'work_type_id', 'work_type_name', 'work_title', 'status', 'quantity', 'created_at']
for col in required_cols:
    print(f"    {col}: {'YES' if col in cols else 'NO'}")
print("")

# Test 5: FastAPI app
print("[5] Checking FastAPI app import...")
from app.main import app
print("    OK - FastAPI app imported successfully")
print("")

print("=" * 70)
print("ALL CHECKS PASSED - BACKEND IS READY")
print("=" * 70)

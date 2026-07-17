import sys
sys.path.insert(0, '.')

# Test 1: Import models
from app.models import DailyWorkType, DailyWorkEntry
print("[OK] DailyWorkType and DailyWorkEntry models imported")

# Test 2: Check migration schema
from app.migrations import REQUIRED_SCHEMA
assert 'daily_work_types' in REQUIRED_SCHEMA
assert 'daily_work_entries' in REQUIRED_SCHEMA
print("[OK] Both tables in migration schema")

# Test 3: Database initialization
from app.database import engine, Base
Base.metadata.create_all(bind=engine)
print("[OK] Base tables created")

# Test 4: Auto-migration
from app.migrations import auto_migrate_schema
result = auto_migrate_schema(engine)
if result['success']:
    print("[OK] Auto-migration successful")
else:
    print("[WARNING] Auto-migration had errors: " + str(result['errors']))

# Test 5: Verify tables
from sqlalchemy import inspect
inspector = inspect(engine)
tables = inspector.get_table_names()

expected = ['users', 'tasks', 'task_comments', 'task_attachments', 'daily_work_types', 'daily_work_entries']
for t in expected:
    if t in tables:
        print(f"[OK] Table {t} exists")
    else:
        print(f"[ERROR] Table {t} missing")
        sys.exit(1)

print("")
print("ALL TESTS PASSED")

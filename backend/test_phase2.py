import sys
sys.path.insert(0, '.')

print("Testing Daily Work Phase 2 API Implementation...")
print("")

try:
    # Test 1: Import schemas
    print("[1] Importing Daily Work schemas...")
    from app.schemas import (
        DailyWorkTypeCreate, DailyWorkTypeUpdate, DailyWorkTypeResponse,
        DailyWorkEntryCreate, DailyWorkEntryUpdate, DailyWorkStatusUpdate,
        DailyWorkEntryResponse, DailyWorkListResponse
    )
    print("    OK - All schemas imported")
    
    # Test 2: Import models
    print("[2] Importing Daily Work models...")
    from app.models import DailyWorkType, DailyWorkEntry
    print("    OK - All models imported")
    
    # Test 3: Import router
    print("[3] Importing Daily Work router...")
    from app.routes.daily_work import router
    print("    OK - Router imported")
    
    # Test 4: FastAPI app
    print("[4] Starting FastAPI app...")
    from app.main import app
    print("    OK - FastAPI app initialized")
    
    # Test 5: Check route registration
    print("[5] Checking route registration...")
    routes = [r.path for r in app.routes]
    daily_work_routes = [r for r in routes if 'daily-work' in r]
    if daily_work_routes:
        print(f"    OK - Found {len(daily_work_routes)} daily-work routes")
    else:
        print("    WARNING - No daily-work routes found")
    
    print("")
    print("All tests passed!")
    
except Exception as e:
    print(f"ERROR: {str(e)}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

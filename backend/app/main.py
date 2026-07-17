from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from pathlib import Path
import os
from .database import Base, engine, SessionLocal
from .routes.tasks import router as tasks_router
from .routes.auth import router as auth_router
from .routes.users import router as users_router
from .routes.attendance import router as attendance_router
from .routes.notifications import router as notifications_router
from .routes.email import router as email_router
from .routes.birthdays import router as birthdays_router
from .routes.attachments import router as attachments_router
from .routes.daily_work import router as daily_work_router
from .routes.branches import router as branches_router
from .routes.teams import router as teams_router
from .routes.analysis import router as analysis_router
from .routes.dashboard import router as dashboard_router
from .routes.branch_manager import router as branch_manager_router
from .routes.repeatable_tasks import router as repeatable_tasks_router
from .routes.task_history import router as task_history_router
from .startup import (
    create_first_admin,
    initialize_daily_work_types,
    initialize_default_teams,
    initialize_default_branches,
    repair_role_integrity,
)
from .migrations import run_migrations, auto_migrate_schema
from .birthday_helpers import process_today_birthdays
from .archive_utils import auto_archive_old_tasks
from .retention_utils import cleanup_old_attendance_and_history

# Load environment variables
load_dotenv()

print("\n" + "="*80)
print("BACKEND STARTUP SEQUENCE")
print("="*80)

# Step 1: Create tables (Base.metadata creates all new tables with all columns)
print("\n[1/7] Creating/checking database tables...")
Base.metadata.create_all(bind=engine)
print("[OK] Database tables ready")

# Step 2: Smart auto-migration (checks schema and upgrades automatically)
print("\n[2/7] Running auto-schema migration...")
auto_migrate_schema(engine)
print("[OK] Schema migration complete")

# Step 3: Run tracked migrations (CRITICAL: role normalization happens here)
print("\n[3/7] Running database migrations (including role normalization)...")
run_migrations(engine)
print("[OK] All migrations complete")
print("     [CRITICAL] Role normalization applied to handle old enum values")

# Step 4: Create first admin if needed (safe now that roles are normalized)
print("\n[4/7] Initializing default admin user...")
create_first_admin()
print("[OK] Admin initialization complete")

# Step 4b: Initialize default daily work types
print("\n[4b/7] Initializing daily work types...")
initialize_daily_work_types()
print("[OK] Daily work types initialized")

# Step 4c: Initialize default branches
print("\n[4c/7] Initializing default branches...")
initialize_default_branches()
print("[OK] Default branches initialized")

# Step 4d: Initialize default teams
print("\n[4d/7] Initializing default teams...")
initialize_default_teams()
print("[OK] Default teams initialized")

print("\n[4e/7] Repairing role/branch/team integrity...")
repair_role_integrity()
print("[OK] Role integrity repair complete")

# Step 5: Process today's birthdays (safe to run multiple times - uses duplicate prevention)
print("\n[5/7] Processing today's birthdays...")
db = SessionLocal()
try:
    process_today_birthdays(db)
finally:
    db.close()
print("[OK] Birthday processing complete")

# Step 6: Cleanup attendance and history records outside the 3-month retention window
print("\n[6/7] Running 3-month attendance/history retention cleanup...")
db = SessionLocal()
try:
    result = cleanup_old_attendance_and_history(db)
    if result["success"]:
        print(
            "[OK] Retention cleanup complete "
            f"(cutoff={result['cutoff_date']}, "
            f"attendance_records={result['attendance_records_deleted']}, "
            f"attendance_requests={result['attendance_requests_deleted']}, "
            f"task_state_history={result['task_state_history_deleted']})"
        )
    else:
        print(f"[WARN] Retention cleanup failed: {result['error']}")
finally:
    db.close()

# Step 7: Auto-archive old tasks (3-month safe cycle)
print("\n[7/7] Running auto-archive for old tasks...")
db = SessionLocal()
try:
    result = auto_archive_old_tasks(db)
    if result['success']:
        print(f"[OK] Auto-archived {result['archived_count']} tasks (from {result['total_eligible']} eligible)")
    else:
        print(f"[WARN] Archive failed: {result['error']}")
finally:
    db.close()

print("\n" + "="*80)
print("[OK] BACKEND STARTUP COMPLETE - All systems ready")
print("="*80 + "\n")

# Create FastAPI app
app = FastAPI(
    title="Task Management System",
    description="Task management API with authentication, assignments, attendance, notifications, and reporting workflows.",
    version="1.0.0",
)

FRONTEND_BUILD_DIR = Path(__file__).resolve().parents[2] / "frontend" / "build"
FRONTEND_INDEX = FRONTEND_BUILD_DIR / "index.html"

API_COLLECTION_PATHS = {
    "/api/branches",
    "/api/repeatable-tasks",
    "/api/tasks",
    "/api/teams",
    "/api/users",
}


@app.middleware("http")
async def normalize_api_collection_paths(request: Request, call_next):
    path = request.scope.get("path")
    if path in API_COLLECTION_PATHS:
        request.scope["path"] = f"{path}/"

    return await call_next(request)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if (FRONTEND_BUILD_DIR / "static").is_dir():
    app.mount(
        "/static",
        StaticFiles(directory=str(FRONTEND_BUILD_DIR / "static")),
        name="static",
    )

# Include routes
app.include_router(auth_router, prefix="/api/auth", tags=["auth"])
app.include_router(users_router, prefix="/api/users", tags=["users"])
app.include_router(attendance_router, prefix="/api/attendance", tags=["attendance"])
app.include_router(notifications_router, prefix="/api/notifications", tags=["notifications"])
app.include_router(email_router, prefix="/api/email", tags=["email"])
app.include_router(birthdays_router, prefix="/api/birthdays", tags=["birthdays"])
app.include_router(branches_router, prefix="/api/branches", tags=["branches"])
app.include_router(teams_router, prefix="/api/teams", tags=["teams"])
app.include_router(dashboard_router, prefix="/api/dashboard", tags=["dashboard"])
app.include_router(branch_manager_router, tags=["branch_manager"])
app.include_router(repeatable_tasks_router)
app.include_router(tasks_router)
app.include_router(attachments_router)
app.include_router(daily_work_router)
app.include_router(analysis_router)
app.include_router(task_history_router)


@app.get("/")
def root():
    if FRONTEND_INDEX.exists():
        return FileResponse(FRONTEND_INDEX)

    return {
        "message": "Welcome to Task Management System",
        "docs": "/docs",
        "openapi": "/openapi.json",
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not found")

    if not FRONTEND_INDEX.exists():
        raise HTTPException(status_code=404, detail="Frontend build not found")

    requested_path = (FRONTEND_BUILD_DIR / full_path).resolve()
    build_root = FRONTEND_BUILD_DIR.resolve()

    try:
        requested_path.relative_to(build_root)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")

    if requested_path.is_file():
        return FileResponse(requested_path)

    return FileResponse(FRONTEND_INDEX)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)

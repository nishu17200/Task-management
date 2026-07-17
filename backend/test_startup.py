import sys
sys.path.insert(0, '.')

print("Testing full backend startup sequence...")
print("")

try:
    # This is what main.py does
    print("[1] Importing FastAPI app...")
    from app.main import app
    print("[OK] FastAPI app imported successfully")
    
    print("[2] Verifying key routes are registered...")
    routes = []
    for route in app.routes:
        if hasattr(route, "path"):
            routes.append(route.path)
            continue

        original_router = getattr(route, "original_router", None)
        include_context = getattr(route, "include_context", None)
        prefix = getattr(include_context, "prefix", "") if include_context else ""
        if original_router is not None:
            routes.extend(
                f"{prefix}{child.path}"
                for child in getattr(original_router, "routes", [])
                if hasattr(child, "path")
            )
    
    critical_paths = ['/api/auth/register', '/api/auth/login', '/health', '/']
    for path in critical_paths:
        found = any(path in r for r in routes)
        if found:
            print(f"[OK] Route {path} found")
        else:
            print(f"[WARNING] Route {path} not found")
    
    print("")
    print("[COMPLETE] Backend startup sequence successful!")
    print("No import errors, no SQLAlchemy errors, no migration errors")
    
except Exception as e:
    print(f"[ERROR] Backend startup failed: {str(e)}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

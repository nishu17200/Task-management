#!/usr/bin/env python
import json
from fastapi.testclient import TestClient
from app.main import app
from app.database import SessionLocal
from app.models import Task, User, UserRole

client = TestClient(app)

# Get a task and a user
db = SessionLocal()
task = db.query(Task).first()
user = db.query(User).filter(User.role == UserRole.ADMIN).first()

if not task:
    print("No task found")
    exit(1)

if not user:
    print("No admin user found")
    exit(1)

print(f"Task: {task.task_number}, State: {task.state}")
print(f"Admin user: {user.full_name}")

# Try to update task state
payload = {
    "state": "In Progress",
    "resolution_notes": None
}

print(f"\nSending payload: {json.dumps(payload)}")

# Note: Without a real token, this will fail with 401
# But we can test the schema validation at least
try:
    response = client.patch(f"/api/tasks/{task.id}", json=payload)
    print(f"Status: {response.status_code}")
    print(f"Response: {response.json()}")
except Exception as e:
    print(f"Error: {e}")

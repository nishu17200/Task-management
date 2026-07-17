#!/usr/bin/env python
"""Test state change functionality"""
import requests
import json
from app.database import SessionLocal
from app.models import Task, User, UserRole
from app.security import create_access_token

db = SessionLocal()

# Get admin user
admin = db.query(User).filter(User.role == UserRole.ADMIN).first()
if not admin:
    print("No admin user found")
    exit(1)

# Get a task
task = db.query(Task).first()
if not task:
    print("No task found")
    exit(1)

print(f"Admin: {admin.full_name} ({admin.email})")
print(f"Task: {task.task_number}, Current state: {task.state}")

# Create token for admin
token = create_access_token(data={"sub": admin.email})

# Test state change
headers = {
    "Authorization": f"Bearer {token}",
    "Content-Type": "application/json"
}

payload = {
    "state": "In Progress"
}

print(f"\nSending PATCH request to /api/tasks/{task.id}")
print(f"Payload: {json.dumps(payload)}")

response = requests.patch(
    f"http://127.0.0.1:8000/api/tasks/{task.id}",
    json=payload,
    headers=headers
)

print(f"\nResponse status: {response.status_code}")
print(f"Response body: {json.dumps(response.json(), indent=2)}")

if response.status_code == 200:
    print("\n✓ SUCCESS - State change worked!")
    updated_task = response.json()
    print(f"New state: {updated_task['state']}")
else:
    print(f"\n✗ FAILED - Error: {response.status_code}")
    print(f"Error detail: {response.json()}")

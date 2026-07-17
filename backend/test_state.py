#!/usr/bin/env python
from app.models import Task, TaskState
from app.database import SessionLocal

db = SessionLocal()
task = db.query(Task).first()
if task:
    print(f"Task found: {task.task_number}")
    print(f"Task state type: {type(task.state)}")
    print(f"Task state value: {task.state}")
    print(f"Task state repr: {repr(task.state)}")
    print(f"TaskState.NEW value: {TaskState.NEW.value}")
    print(f"TaskState.IN_PROGRESS value: {TaskState.IN_PROGRESS.value}")
    print(f"Comparison test: {task.state} == 'New': {task.state == 'New'}")
    print(f"Comparison test: {task.state} == TaskState.NEW: {task.state == TaskState.NEW}")
    print(f"Comparison test: {task.state.value} == 'New': {task.state.value == 'New'}")
else:
    print("No tasks in database")

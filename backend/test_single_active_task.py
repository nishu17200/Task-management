#!/usr/bin/env python
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models import Base, Branch, Task, TaskState, Team, User, UserRole, UserStatus
from app.routes.tasks import hold_task, start_task
from app.schemas import TaskStartRequest


engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def make_task(task_number: str, employee: User, creator: User) -> Task:
    return Task(
        task_number=task_number,
        caller=creator.full_name,
        created_by_id=creator.id,
        assigned_to=employee.full_name,
        assigned_to_id=employee.id,
        branch_id=employee.branch_id,
        team_id=employee.team_id,
        assignment_group="Team Tasks",
        short_description=f"{task_number} title",
        title=f"{task_number} title",
        description=f"{task_number} description",
        category="Task",
        subcategory="General",
        state=TaskState.NEW,
    )


def main():
    db = TestingSessionLocal()
    try:
        branch = Branch(name="Test Branch", code="TEST", is_active=True)
        db.add(branch)
        db.commit()
        db.refresh(branch)

        team = Team(name="Test Team", branch_id=branch.id, is_active=True)
        db.add(team)
        db.commit()
        db.refresh(team)

        employee = User(
            full_name="Employee One",
            email="employee@example.com",
            hashed_password="x",
            role=UserRole.EMPLOYEE,
            status=UserStatus.ACTIVE,
            email_verified=True,
            branch_id=branch.id,
            team_id=team.id,
        )
        creator = User(
            full_name="Team Lead",
            email="lead@example.com",
            hashed_password="x",
            role=UserRole.TEAM_LEAD,
            status=UserStatus.ACTIVE,
            email_verified=True,
            branch_id=branch.id,
            team_id=team.id,
        )
        db.add_all([employee, creator])
        db.commit()
        db.refresh(employee)
        db.refresh(creator)

        first_task = make_task("TASK0001", employee, creator)
        second_task = make_task("TASK0002", employee, creator)
        db.add_all([first_task, second_task])
        db.commit()
        db.refresh(first_task)
        db.refresh(second_task)

        start_task(first_task.id, TaskStartRequest(), employee, db)
        db.refresh(first_task)
        assert first_task.state == TaskState.IN_PROGRESS

        start_task(second_task.id, TaskStartRequest(), employee, db)
        db.refresh(first_task)
        db.refresh(second_task)
        assert first_task.state == TaskState.ON_HOLD
        assert second_task.state == TaskState.IN_PROGRESS

        hold_task(second_task.id, employee, db)
        db.refresh(second_task)
        assert second_task.state == TaskState.ON_HOLD

        start_task(first_task.id, TaskStartRequest(), employee, db)
        db.refresh(first_task)
        db.refresh(second_task)
        assert first_task.state == TaskState.IN_PROGRESS
        assert second_task.state == TaskState.ON_HOLD

        print("[OK] Employee can have only one in-progress task; hold/resume works")
    finally:
        db.close()


if __name__ == "__main__":
    main()

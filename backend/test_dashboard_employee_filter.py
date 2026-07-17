#!/usr/bin/env python
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models import Base, Branch, Task, TaskState, Team, User, UserRole, UserStatus
from app.routes.dashboard import get_current_day_tasks
from app.routes.users import get_employees
from app.timezone_utils import get_today_ist


engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def make_user(name, email, role, branch_id=None, team_id=None):
    return User(
        full_name=name,
        email=email,
        hashed_password="x",
        role=role,
        status=UserStatus.ACTIVE,
        email_verified=True,
        branch_id=branch_id,
        team_id=team_id,
    )


def make_task(number, employee, creator):
    return Task(
        task_number=number,
        caller=creator.full_name,
        created_by_id=creator.id,
        assigned_to=employee.full_name,
        assigned_to_id=employee.id,
        branch_id=employee.branch_id,
        team_id=employee.team_id,
        assignment_group="Team Tasks",
        short_description=f"{number} title",
        title=f"{number} title",
        description=f"{number} description",
        category="Task",
        subcategory="General",
        task_date=get_today_ist(),
        state=TaskState.NEW,
    )


def main():
    db = TestingSessionLocal()
    try:
        branch = Branch(name="Branch A", code="BR-A", is_active=True)
        db.add(branch)
        db.commit()
        db.refresh(branch)

        team_one = Team(name="Team One", branch_id=branch.id, is_active=True)
        team_two = Team(name="Team Two", branch_id=branch.id, is_active=True)
        db.add_all([team_one, team_two])
        db.commit()
        db.refresh(team_one)
        db.refresh(team_two)

        manager = make_user("Branch Manager", "manager@example.com", UserRole.BRANCH_MANAGER, branch.id)
        employee_one = make_user("Employee One", "one@example.com", UserRole.EMPLOYEE, branch.id, team_one.id)
        employee_one_duplicate = make_user("Employee One", "one-duplicate@example.com", UserRole.EMPLOYEE, branch.id, team_one.id)
        employee_two = make_user("Employee Two", "two@example.com", UserRole.EMPLOYEE, branch.id, team_two.id)
        db.add_all([manager, employee_one, employee_one_duplicate, employee_two])
        db.commit()
        db.refresh(manager)
        db.refresh(employee_one)
        db.refresh(employee_one_duplicate)
        db.refresh(employee_two)

        first_task = make_task("TASK0001", employee_one, manager)
        duplicate_name_task = make_task("TASK0003", employee_one_duplicate, manager)
        second_task = make_task("TASK0002", employee_two, manager)
        db.add_all([first_task, duplicate_name_task, second_task])
        db.commit()

        team_one_employees = get_employees(
            current_user=manager,
            db=db,
            team_id=team_one.id,
        )
        assert [employee.full_name for employee in team_one_employees] == ["Employee One", "Employee One"]

        response = get_current_day_tasks(
            branch_id=None,
            team_id=team_one.id,
            employee_id=None,
            employee_name="Employee One",
            page=1,
            page_size=50,
            current_user=manager,
            db=db,
        )
        assert response["total"] == 2
        assert {item["assigned_employee_name"] for item in response["items"]} == {"Employee One"}

        print("[OK] Dashboard current-day tasks filter by unique employee name")
    finally:
        db.close()


if __name__ == "__main__":
    main()

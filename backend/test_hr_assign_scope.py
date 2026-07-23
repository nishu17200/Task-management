#!/usr/bin/env python
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.models import Base, Branch, Task, Team, User, UserRole, UserStatus
from app.routes.tasks import assign_task
from app.schemas import TaskAssignmentCreate


engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def make_user(name, email, role, branch_id, team_id, is_hr=False):
    return User(
        full_name=name,
        email=email,
        hashed_password="x",
        role=role,
        status=UserStatus.ACTIVE,
        email_verified=True,
        branch_id=branch_id,
        team_id=team_id,
        team="HR" if is_hr else None,
        is_hr=is_hr,
        is_hr_admin=is_hr,
    )


def make_assignment(employee_id):
    return TaskAssignmentCreate(
        title="Cross-team HR assignment",
        description="HR should be able to assign outside their own team.",
        assigned_to_id=employee_id,
        scheduled_date=datetime(2026, 7, 23),
        task_type="CUSTOM",
    )


def main():
    db = TestingSessionLocal()
    try:
        branch = Branch(name="Branch A", code="BR-A", is_active=True)
        db.add(branch)
        db.commit()
        db.refresh(branch)

        hr_team = Team(name="HR", branch_id=branch.id, is_active=True)
        marketing_team = Team(name="Marketing", branch_id=branch.id, is_active=True)
        db.add_all([hr_team, marketing_team])
        db.commit()
        db.refresh(hr_team)
        db.refresh(marketing_team)

        hr_team_lead = make_user(
            "HR Team Lead",
            "hr-lead@example.com",
            UserRole.TEAM_LEAD,
            branch.id,
            hr_team.id,
            is_hr=True,
        )
        normal_team_lead = make_user(
            "Normal Team Lead",
            "normal-lead@example.com",
            UserRole.TEAM_LEAD,
            branch.id,
            hr_team.id,
        )
        employee = make_user(
            "Marketing Employee",
            "marketing-employee@example.com",
            UserRole.EMPLOYEE,
            branch.id,
            marketing_team.id,
        )
        db.add_all([hr_team_lead, normal_team_lead, employee])
        db.commit()
        db.refresh(hr_team_lead)
        db.refresh(normal_team_lead)
        db.refresh(employee)

        response = assign_task(make_assignment(employee.id), hr_team_lead, db)
        assert response.assigned_to_id == employee.id
        assert response.created_by_id == hr_team_lead.id
        assert db.query(Task).count() == 1

        try:
            assign_task(make_assignment(employee.id), normal_team_lead, db)
            raise AssertionError("Normal Team Lead cross-team assignment should fail")
        except HTTPException as exc:
            assert exc.status_code == 403
            assert "own team" in exc.detail

        print("[OK] HR access can assign cross-team while normal Team Lead stays scoped")
    finally:
        db.close()


if __name__ == "__main__":
    main()

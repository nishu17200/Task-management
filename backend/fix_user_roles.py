"""
Script to fix existing user roles:
1. Convert all MANAGER roles to EMPLOYEE
2. Keep only 2 ADMIN roles (first and second)
3. Convert extra ADMIN roles to EMPLOYEE
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import User, UserRole
import os

# Database connection
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./test.db")
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def fix_user_roles():
    db = SessionLocal()
    try:
        print("Starting user role fix...")

        # Step 1: Convert all MANAGER to EMPLOYEE
        manager_count = db.query(User).filter(User.role == "Manager").count()
        if manager_count > 0:
            print(f"Converting {manager_count} Manager roles to Employee...")
            db.query(User).filter(User.role == "Manager").update({User.role: UserRole.EMPLOYEE})
            db.commit()
            print(f"✅ Converted {manager_count} Manager users to Employee")

        # Step 2: Get all admins ordered by ID (first admin = lowest ID)
        admins = db.query(User).filter(User.role == UserRole.ADMIN).order_by(User.id).all()
        print(f"\nFound {len(admins)} Admin users")

        if len(admins) > 2:
            print(f"More than 2 admins found. Keeping first 2 and converting rest to Employee...")
            for idx, admin in enumerate(admins):
                if idx >= 2:
                    print(f"  Converting Admin {admin.full_name} (ID: {admin.id}) to Employee")
                    admin.role = UserRole.EMPLOYEE
                    db.add(admin)
            db.commit()
            print(f"✅ Converted {len(admins) - 2} extra admins to Employee")
        elif len(admins) == 0:
            print("⚠️  No admins found! At least 1 admin is required.")
        else:
            print(f"✅ Admin count is correct: {len(admins)}")

        # Step 3: Show final state
        final_admins = db.query(User).filter(User.role == UserRole.ADMIN).order_by(User.id).all()
        final_employees = db.query(User).filter(User.role == UserRole.EMPLOYEE).count()

        print("\n" + "="*50)
        print("FINAL STATE:")
        print("="*50)
        print(f"Admin users ({len(final_admins)}):")
        for idx, admin in enumerate(final_admins, 1):
            status = "(DEFAULT PROTECTED)" if idx == 1 else "(Can be demoted)"
            print(f"  {idx}. {admin.full_name} ({admin.email}) {status}")
        print(f"\nEmployee users: {final_employees}")
        print("="*50)
        print("✅ User role fix completed successfully!")

    except Exception as e:
        print(f"❌ Error: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    fix_user_roles()

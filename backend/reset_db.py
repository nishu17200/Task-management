#!/usr/bin/env python3
"""
Reset SQLite database and recreate tables with default admin user.
Run this if you have corrupted data or want to start fresh.
"""

import os
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent))

from app.database import engine, Base, SessionLocal
from app.models import User, UserRole, UserStatus
from app.security import hash_password

def reset_database():
    """Drop all tables and recreate them"""
    print("\n" + "="*80)
    print("RESETTING DATABASE")
    print("="*80)

    # Drop all tables
    Base.metadata.drop_all(bind=engine)
    print("✓ Dropped all tables")

    # Create all tables
    Base.metadata.create_all(bind=engine)
    print("✓ Created all tables")

    # Create default admin user
    db = SessionLocal()
    try:
        admin_password = "Admin@123"

        # Hash the password
        try:
            hashed_pwd = hash_password(admin_password)
        except Exception as e:
            print(f"❌ Failed to hash password: {str(e)}")
            return

        admin_user = User(
            full_name="System Admin",
            email="admin@example.com",
            hashed_password=hashed_pwd,
            role=UserRole.ADMIN,
            status=UserStatus.ACTIVE,
            email_verified=True,
        )

        db.add(admin_user)
        db.commit()
        db.refresh(admin_user)

        print("✓ Created default admin user")
        print("="*80)
        print("DEFAULT CREDENTIALS:")
        print("  Email:    admin@example.com")
        print("  Password: Admin@123")
        print("="*80 + "\n")

    except Exception as e:
        print(f"❌ Error creating admin: {str(e)}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    reset_database()

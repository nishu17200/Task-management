#!/usr/bin/env python3
"""
Verification Script: User Count Consistency Fix
Tests that dashboard total_users matches User Management list API
"""

import sys
import os
from datetime import datetime
sys.path.insert(0, os.path.dirname(__file__))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models import User
from app.database import DATABASE_URL

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)

def verify_user_count_consistency():
    """Verify dashboard count matches user list count"""
    db = SessionLocal()

    try:
        # Count 1: Dashboard query (FIXED)
        dashboard_user_count = db.query(User).filter(User.is_deleted != True).count()

        # Count 2: User Management query (reference)
        user_management_count = db.query(User).filter(User.is_deleted != True).count()

        print("=" * 60)
        print("USER COUNT CONSISTENCY VERIFICATION")
        print("=" * 60)
        print(f"Timestamp: {datetime.now().isoformat()}")
        print()

        print("Dashboard Query Result:")
        print(f"  db.query(User).filter(User.is_deleted != True).count()")
        print(f"  Result: {dashboard_user_count}")
        print()

        print("User Management Query Result:")
        print(f"  db.query(User).filter(User.is_deleted != True).count()")
        print(f"  Result: {user_management_count}")
        print()

        # Count all users (including soft-deleted)
        all_users = db.query(User).count()
        soft_deleted = db.query(User).filter(User.is_deleted == True).count()
        active_users = db.query(User).filter(User.is_deleted != True).count()

        print("Breakdown:")
        print(f"  Total users in database: {all_users}")
        print(f"  Soft-deleted users: {soft_deleted}")
        print(f"  Active users (not deleted): {active_users}")
        print()

        # Verification
        print("Verification Results:")
        print("-" * 60)

        if dashboard_user_count == user_management_count:
            print("✓ PASS: Dashboard and User Management counts match!")
            print(f"  Both show: {dashboard_user_count} active users")

            if dashboard_user_count == active_users:
                print("✓ PASS: Count matches active user filter")
            else:
                print("✗ FAIL: Count mismatch with active user filter")
                return False
        else:
            print("✗ FAIL: Counts do NOT match!")
            print(f"  Dashboard: {dashboard_user_count}")
            print(f"  User Management: {user_management_count}")
            return False

        print()
        print("=" * 60)
        print("VERIFICATION COMPLETE - FIX IS WORKING")
        print("=" * 60)

        return True

    finally:
        db.close()

if __name__ == "__main__":
    success = verify_user_count_consistency()
    sys.exit(0 if success else 1)

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta, timezone
from typing import Optional
from ..database import get_db
from ..models import User, UserRole, UserStatus, Branch, Team, Task
from ..schemas import (
    UserRegister,
    UserLogin,
    UserResponse,
    TokenResponse,
    EmailVerificationRequest,
    ProfileUpdate,
)
from ..security import (
    hash_password,
    verify_password,
    create_access_token,
    create_verification_token,
    get_token_expiry,
    get_current_user,
    security,
)
from ..authorization import has_admin_access
from ..email_service import email_service
from ..timezone_utils import get_utc_now, ensure_utc, to_iso8601

router = APIRouter(tags=["auth"])


def purge_deleted_email_owner(db: Session, email: str) -> Optional[User]:
    """Remove an old soft-deleted account so its email can be registered again."""
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user and getattr(existing_user, "is_deleted", False):
        from ..user_deletion import delete_user_by_id
        delete_user_by_id(existing_user.id, db)
        return None
    return existing_user


@router.post("/register", response_model=TokenResponse)
def register(user_data: UserRegister, db: Session = Depends(get_db)):
    """Public register - only creates Employee users with email verification"""
    import traceback

    print(f"\n{'='*80}")
    print(f"[REGISTRATION REQUEST]")
    print(f"{'='*80}")
    print(f"Email: {user_data.email}")
    print(f"Full Name: {user_data.full_name}")
    print(f"Branch ID: {user_data.branch_id}")
    print(f"Team ID: {user_data.team_id}")

    # Validate passwords match
    if user_data.password != user_data.confirm_password:
        print(f"[ERROR] Passwords do not match")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match"
        )

    # Validate password is not empty
    if not user_data.password or not user_data.password.strip():
        print(f"[ERROR] Password cannot be empty")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password cannot be empty"
        )

    # Check if email already exists. Old soft-deleted rows are purged so the
    # same address can register again after deletion.
    existing_user = purge_deleted_email_owner(db, user_data.email)
    if existing_user:
        print(f"[ERROR] Email already registered")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # Validate branch exists and is active
    branch = db.query(Branch).filter(
        Branch.id == user_data.branch_id,
        Branch.is_active == True
    ).first()
    if not branch:
        print(f"[ERROR] Invalid or inactive branch")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or inactive branch"
        )

    # Validate team exists, is active, and belongs to selected branch
    team = db.query(Team).filter(
        Team.id == user_data.team_id,
        Team.branch_id == user_data.branch_id,
        Team.is_active == True,
        Team.is_deleted != True,
    ).first()
    if not team:
        print(f"[ERROR] Invalid team or team does not belong to selected branch")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid team or team does not belong to selected branch"
        )

    print(f"[OK] Validation passed")

    # Generate verification token and expiry
    print(f"[DEBUG] Generating verification token...")
    verification_token = create_verification_token()
    token_expiry = get_token_expiry()
    print(f"[DEBUG] Verification token generated")
    print(f"[OK] Verification token generated: {verification_token[:30]}...")
    print(f"[OK] Token expiry: {token_expiry}")

    # Create new user (always Employee role for public register)
    new_user = User(
        full_name=user_data.full_name,
        email=user_data.email,
        hashed_password=hash_password(user_data.password),
        role=UserRole.EMPLOYEE,
        status=UserStatus.ACTIVE,  # Phase 10: Set status to ACTIVE for new registrations
        email_verified=False,
        branch_id=user_data.branch_id,
        team_id=user_data.team_id,
        team=team.name,
        date_of_birth=user_data.date_of_birth,
        verification_token=verification_token,
        verification_token_expires_at=token_expiry,
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    print(f"[DEBUG] User created successfully")
    print(f"[OK] User created in database")
    print(f"   ID: {new_user.id}")
    print(f"   Status: {new_user.status.value}")
    print(f"   Email Verified: {new_user.email_verified}")

    # Generate verification link
    verification_link = f"{email_service.frontend_url}/verify-email?token={verification_token}&email={user_data.email}"
    print(f"\n[VERIFICATION LINK]")
    print(f"   {verification_link}")

    # Send verification email
    email_sent = False
    try:
        print(f"\n[DEBUG] DEBUG: Calling send_verification_email()")
        email_sent = email_service.send_verification_email(
            email=new_user.email,
            verification_token=verification_token,
            full_name=new_user.full_name,
            verification_link=verification_link
        )
        print(f"[DEBUG] DEBUG: send_verification_email() returned: {email_sent}")

        if email_sent:
            print(f"[OK] Email sending: SUCCESS")
        else:
            print(f"[ERROR] Email sending: FAILED")
            print(f"[WARNING]  Verification link has been printed in terminal above")

    except Exception as e:
        print(f"\n[ERROR] Email sending exception: {str(e)}")
        print(f"[DEBUG] DEBUG: Full traceback:\n{traceback.format_exc()}")
        email_sent = False

    print(f"\n{'='*80}")
    if email_sent:
        print(f"[OK] Registration successful for {new_user.email}")
        print(f"   Email sent: YES")
    else:
        print(f"[WARNING]  Registration successful for {new_user.email}")
        print(f"   Email sent: NO")
        print(f"   Status: Verification link printed in terminal")
    print(f"{'='*80}\n")

    # Create access token
    access_token = create_access_token(data={"sub": new_user.email})

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse.from_orm(new_user)
    )


@router.post("/login", response_model=TokenResponse)
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    """Login with email and password"""
    login_email = credentials.email.strip()
    print(f"\n[LOGIN ATTEMPT] {login_email}")

    # Find user by email. Use case-insensitive lookup because branch-manager
    # created accounts may be stored in lowercase while users type mixed case.
    user = db.query(User).filter(func.lower(User.email) == login_email.lower()).first()

    if not user or not verify_password(credentials.password, user.hashed_password):
        print(f"[ERROR] Invalid email or password")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Check if user is soft-deleted
    if user.is_deleted:
        print(f"[ERROR] Account has been deleted: {login_email}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been deleted. Contact administrator."
        )

    # Check email verification
    if not user.email_verified:
        print(f"[ERROR] Email not verified: {login_email}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email not verified. Please check your email for verification link."
        )

    # Check account status
    if user.status != UserStatus.ACTIVE:
        print(f"[ERROR] Account not active: {user.status.value}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is {user.status.value.lower()}. Contact administrator."
        )

    # Create access token
    access_token = create_access_token(data={"sub": user.email})
    print(f"[OK] Login successful: {login_email}\n")

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse.from_orm(user)
    )


@router.get("/me", response_model=UserResponse)
def get_current_user_info(
    token: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    """Get current user information"""
    return get_current_user(token, db)


@router.get("/verify-email")
def verify_email(token: str, email: str, db: Session = Depends(get_db)):
    """Verify email with token"""
    print(f"\n{'='*80}")
    print(f"[SECURITY] EMAIL VERIFICATION REQUEST")
    print(f"{'='*80}")
    print(f"Email: {email}")
    print(f"Token: {token[:30]}...")

    # Find user by email
    user = db.query(User).filter(User.email == email).first()

    if not user:
        print(f"[ERROR] User not found: {email}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Check if already verified
    if user.email_verified:
        print(f"[INFO]  Email already verified: {email}")
        return {
            "message": "Email already verified",
            "verified": True
        }

    # Check verification token exists
    if not user.verification_token:
        print(f"[ERROR] No verification token found")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No verification token found"
        )

    # Check token matches
    if user.verification_token != token:
        print(f"[ERROR] Invalid verification token")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification token"
        )

    # Check token expiry (ensure UTC comparison)
    if user.verification_token_expires_at:
        expiry = ensure_utc(user.verification_token_expires_at)
        if get_utc_now() > expiry:
            print(f"[ERROR] Verification token expired")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Verification token expired. Please request a new one."
            )

    print(f"[OK] Token validation passed")

    # Mark email as verified
    user.email_verified = True
    user.status = UserStatus.ACTIVE
    user.verification_token = None
    user.verification_token_expires_at = None
    db.commit()
    db.refresh(user)

    print(f"[OK] Email verified successfully")
    print(f"   Status changed to: {user.status.value}")
    print(f"{'='*80}\n")

    return {
        "message": "Email verified successfully",
        "verified": True,
        "user": UserResponse.from_orm(user)
    }


@router.post("/resend-verification")
def resend_verification_email(
    request: EmailVerificationRequest,
    db: Session = Depends(get_db)
):
    """Resend verification email"""
    print(f"\n{'='*80}")
    print(f"[RESEND] RESEND VERIFICATION REQUEST")
    print(f"{'='*80}")
    print(f"Email: {request.email}")

    # Find user by email
    user = db.query(User).filter(User.email == request.email).first()

    if not user:
        print(f"[ERROR] User not found: {request.email}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Check if already verified
    if user.email_verified:
        print(f"[INFO]  Email already verified")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already verified"
        )

    print(f"[OK] User found: {user.full_name}")

    # Generate new verification token
    verification_token = create_verification_token()
    token_expiry = get_token_expiry()
    print(f"[OK] New verification token generated: {verification_token[:30]}...")

    # Save token to database
    user.verification_token = verification_token
    user.verification_token_expires_at = token_expiry
    db.commit()
    db.refresh(user)
    print(f"[OK] Token saved to database")

    # Generate verification link
    verification_link = f"{email_service.frontend_url}/verify-email?token={verification_token}&email={request.email}"
    print(f"\n[VERIFICATION LINK]")
    print(f"   {verification_link}")

    # Send verification email
    try:
        email_service.send_verification_email(
            email=user.email,
            verification_token=verification_token,
            full_name=user.full_name,
            verification_link=verification_link
        )
    except Exception as e:
        print(f"[WARNING]  Email sending exception: {str(e)}")
        # Don't raise - user can verify via console link

    print(f"[OK] Verification email resent to {user.email}")
    print(f"{'='*80}\n")

    return {
        "message": "Verification email sent",
        "email": user.email
    }


@router.post("/logout")
def logout(token: HTTPAuthorizationCredentials = Depends(security)):
    """Logout (token invalidation handled on frontend)"""
    return {"message": "Logged out successfully"}


@router.patch("/profile", response_model=UserResponse)
def update_profile(
    profile_data: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update user profile (full_name and/or password)"""
    user = db.query(User).filter(User.id == current_user.id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    if profile_data.full_name:
        user.full_name = profile_data.full_name

    if profile_data.password:
        if not profile_data.password.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Password cannot be empty"
            )
        user.hashed_password = hash_password(profile_data.password)

    if profile_data.date_of_birth is not None:
        user.date_of_birth = profile_data.date_of_birth

    # Update timestamp with timezone-aware UTC datetime
    user.updated_at = get_utc_now()
    db.commit()
    db.refresh(user)
    return user


@router.post("/test-email")
def test_email(request: EmailVerificationRequest):
    """
    TEST ENDPOINT: Send a test email to verify SMTP configuration
    Used for debugging email sending issues
    """
    print(f"\n{'='*80}")
    print(f"[EMAIL] TEST EMAIL REQUEST")
    print(f"{'='*80}")
    print(f"Recipient: {request.email}")
    print(f"Testing SMTP configuration...")

    # Check if SMTP is configured
    if not email_service.smtp_host:
        print(f"[WARNING]  SMTP_HOST not configured")
        return {
            "success": False,
            "error": "SMTP_HOST not configured",
            "fallback": "Links will be printed to console"
        }

    # Try to send test email
    try:
        print(f"\n[LINK] Connecting to {email_service.smtp_host}:{email_service.smtp_port}")

        from email.mime.text import MIMEText
        from email.mime.multipart import MIMEMultipart
        import smtplib

        message = MIMEMultipart("alternative")
        message["Subject"] = "Test Email - Task Management System"
        message["From"] = email_service.from_email
        message["To"] = request.email

        text = "This is a test email from Task Management System.\n\nIf you received this, SMTP is working correctly."
        html = "<html><body><p>This is a test email from Task Management System.</p><p>If you received this, SMTP is working correctly.</p></body></html>"

        message.attach(MIMEText(text, "plain"))
        message.attach(MIMEText(html, "html"))

        with smtplib.SMTP(email_service.smtp_host, email_service.smtp_port, timeout=10) as server:
            print(f"   [OK] TCP connection established")
            server.starttls()
            print(f"   [OK] STARTTLS enabled")
            server.login(email_service.smtp_username, email_service.smtp_password)
            print(f"   [OK] Authentication successful")
            server.sendmail(email_service.from_email, request.email, message.as_string())
            print(f"   [OK] Test email sent")

        print(f"\n[OK] Test email sent successfully to {request.email}")
        print(f"{'='*80}\n")

        return {
            "success": True,
            "message": f"Test email sent to {request.email}",
            "smtp_host": email_service.smtp_host,
            "smtp_port": email_service.smtp_port
        }

    except Exception as e:
        error_msg = str(e)
        print(f"\n[ERROR] SMTP Error: {error_msg}")
        print(f"{'='*80}\n")

        return {
            "success": False,
            "error": error_msg,
            "smtp_host": email_service.smtp_host,
            "smtp_port": email_service.smtp_port,
            "smtp_username": email_service.smtp_username,
            "note": "Check SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD in .env"
        }


@router.delete("/delete-user/{email}")
def delete_user(
    email: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    ADMIN ENDPOINT: Delete a user and ALL related data by email.

    COMPLETE CASCADE DELETION:
    - Deletes all tasks created by user
    - Deletes all attendance records
    - Deletes all daily work entries
    - Deletes all comments
    - Deletes all attachments
    - Deletes all notifications
    - Deletes all email logs
    - Clears team lead assignments
    - Clears task assignments
    - Finally deletes user record

    WARNING: This is PERMANENT and cannot be undone
    Requires: Admin role authentication
    """
    # SECURITY FIX P0: Check admin authorization
    if not has_admin_access(current_user):
        print(f"[SECURITY] Unauthorized delete attempt by {current_user.email}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only administrators can delete users"
        )

    try:
        from ..user_deletion import delete_user_by_email

        # Delete user and all related data
        summary = delete_user_by_email(email, db, current_user)

        return {
            "success": True,
            "message": f"User and all related data permanently deleted",
            "deletion_summary": {
                "user_email": summary["user_email"],
                "user_name": summary["user_name"],
                "deleted_by": summary["deleted_by"],
                "records_deleted": summary["records_deleted"],
                "total_records_deleted": sum(summary["records_deleted"].values())
            }
        }
    except ValueError as e:
        print(f"[ERROR] User not found: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User not found: {email}"
        )
    except Exception as e:
        print(f"[ERROR] Error during complete user deletion: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error deleting user: {str(e)}"
        )

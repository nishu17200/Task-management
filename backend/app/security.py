import os
import secrets
from datetime import datetime, timedelta
from passlib.context import CryptContext
from jose import JWTError, jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from .database import get_db
from .models import User, UserStatus
from .schemas import TokenData
from .authorization import has_admin_access

# Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-in-production")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", 60))

# Password hashing - use bcrypt with proper configuration
pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto",
    bcrypt__rounds=12
)

# HTTP Bearer security
security = HTTPBearer()


def hash_password(password: str) -> str:
    """
    Hash a plain password using bcrypt.
    IMPORTANT: Only pass plain passwords, never pre-hashed values.
    """
    if not password or not isinstance(password, str):
        raise ValueError("Password must be a non-empty string")

    # Truncate to 72 bytes (bcrypt limit)
    if len(password.encode('utf-8')) > 72:
        password = password[:72]

    try:
        hashed = pwd_context.hash(password)
        return hashed
    except Exception as e:
        raise ValueError(f"Password hashing failed: {str(e)}")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against a hashed password"""
    if not plain_password or not isinstance(plain_password, str):
        return False

    # Truncate to 72 bytes (bcrypt limit) for comparison
    if len(plain_password.encode('utf-8')) > 72:
        plain_password = plain_password[:72]

    try:
        return pwd_context.verify(plain_password, hashed_password)
    except Exception as e:
        return False


def create_access_token(data: dict, expires_delta: timedelta = None) -> str:
    """Create JWT access token"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)

    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def create_verification_token() -> str:
    """Create a secure random verification token"""
    return secrets.token_urlsafe(32)


def get_token_expiry() -> datetime:
    """Get verification token expiry time (24 hours from now)"""
    return datetime.utcnow() + timedelta(hours=24)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> User:
    """Get current authenticated user from JWT token"""
    token = credentials.credentials

    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication credentials",
            )
        token_data = TokenData(email=email)
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
        )

    user = db.query(User).filter(User.email == token_data.email).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    # Soft-deleted users must not keep using an old token.
    if getattr(user, "is_deleted", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been deleted. Contact administrator.",
        )

    # Check if user is active
    if user.status != UserStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"User account is {user.status.value.lower()}",
        )

    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Dependency to require Admin-level access."""
    if not has_admin_access(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return current_user


def require_employee_or_higher(current_user: User = Depends(get_current_user)) -> User:
    """Dependency to require Employee or higher role"""
    if current_user.role.value not in ["Employee", "Admin", "Branch Manager", "Team Lead"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Employee access required",
        )
    return current_user


# ============================================================================
# ROLE HELPER FUNCTIONS (Phase 2 Foundation)
# ============================================================================

def is_admin(user: User) -> bool:
    """Check if user has Admin-level access"""
    return has_admin_access(user)


def is_branch_manager(user: User) -> bool:
    """Check if user is a Branch Manager"""
    return user.role.value == "Branch Manager"


def is_team_lead(user: User) -> bool:
    """Check if user is a Team Lead"""
    return user.role.value == "Team Lead"


def is_employee(user: User) -> bool:
    """Check if user is an Employee"""
    return user.role.value == "Employee"


def normalize_role_value(role_input: str) -> str:
    """
    Normalize role input to standard format.
    Handles old and new role formats safely.

    Examples:
    - "admin" -> "Admin"
    - "Admin" -> "Admin"
    - "ADMIN" -> "Admin"
    - "branch_manager" -> "Branch Manager"
    - "BRANCH_MANAGER" -> "Branch Manager"
    - "Branch Manager" -> "Branch Manager"
    - "team_lead" -> "Team Lead"
    - "TEAM_LEAD" -> "Team Lead"
    - "Team Lead" -> "Team Lead"
    - "employee" -> "Employee"
    - "Employee" -> "Employee"
    """
    if not role_input or not isinstance(role_input, str):
        return "Employee"  # Default fallback

    role_lower = role_input.lower().strip()

    # Map old/alternate formats to standard
    role_map = {
        "admin": "Admin",
        "branch_manager": "Branch Manager",
        "branch manager": "Branch Manager",
        "team_lead": "Team Lead",
        "team lead": "Team Lead",
        "employee": "Employee",
        "emp": "Employee",
        # Fallback for any unknown Manager role
        "manager": "Employee",
    }

    if role_lower in role_map:
        return role_map[role_lower]

    # If it's already in standard format, return as-is
    if role_input in ["Admin", "Branch Manager", "Team Lead", "Employee"]:
        return role_input

    # Default fallback for unknown roles
    return "Employee"

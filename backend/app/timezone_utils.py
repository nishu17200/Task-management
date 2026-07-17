"""
Timezone utilities for consistent UTC handling across the backend.

All timestamps in the database are stored in UTC.
All timestamps returned by the API are in ISO-8601 UTC format.
The frontend is responsible for converting to local timezone.
"""

from datetime import date, datetime, timezone
from typing import Optional


def get_utc_now() -> datetime:
    """
    Get current UTC time as timezone-aware datetime object.

    Returns:
        datetime: Current UTC time with timezone info

    Example:
        >>> now = get_utc_now()
        >>> now.isoformat()
        '2026-07-01T04:15:34.123456+00:00'
    """
    return datetime.now(timezone.utc)


def get_today_utc() -> date:
    """
    Get today's date in UTC for attendance date filtering.

    Returns:
        date: Today's date in UTC (YYYY-MM-DD format)

    Example:
        >>> today = get_today_utc()
        >>> str(today)
        '2026-07-06'
    """
    return get_utc_now().date()


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """
    Ensure a datetime object is timezone-aware UTC.

    If the datetime is naive (no timezone), assumes it's UTC and adds timezone info.
    If the datetime is already timezone-aware, returns as-is.

    Args:
        dt: Datetime object (can be naive or aware)

    Returns:
        datetime: Timezone-aware UTC datetime, or None if input is None

    Example:
        >>> naive_dt = datetime(2026, 7, 1, 4, 15, 34)
        >>> aware_dt = ensure_utc(naive_dt)
        >>> aware_dt.tzinfo
        datetime.timezone.utc
    """
    if dt is None:
        return None

    # If already timezone-aware, return as-is
    if dt.tzinfo is not None and dt.tzinfo.utcoffset(dt) is not None:
        return dt

    # If naive, assume UTC and add timezone info
    return dt.replace(tzinfo=timezone.utc)


def to_iso8601(dt: Optional[datetime]) -> Optional[str]:
    """
    Convert datetime to ISO-8601 UTC format for API response.

    Args:
        dt: Datetime object (can be naive or aware)

    Returns:
        str: ISO-8601 formatted string (e.g., '2026-07-01T04:15:34Z')
             or None if input is None

    Example:
        >>> dt = datetime(2026, 7, 1, 4, 15, 34, tzinfo=timezone.utc)
        >>> to_iso8601(dt)
        '2026-07-01T04:15:34Z'
    """
    if dt is None:
        return None

    # Ensure UTC
    dt = ensure_utc(dt)

    # Return ISO-8601 format with Z suffix for UTC
    return dt.strftime('%Y-%m-%dT%H:%M:%SZ')


def from_iso8601(iso_string: str) -> datetime:
    """
    Parse ISO-8601 UTC string to timezone-aware datetime.

    Args:
        iso_string: ISO-8601 formatted string (e.g., '2026-07-01T04:15:34Z')

    Returns:
        datetime: Timezone-aware UTC datetime

    Raises:
        ValueError: If string format is invalid

    Example:
        >>> dt = from_iso8601('2026-07-01T04:15:34Z')
        >>> dt.tzinfo
        datetime.timezone.utc
    """
    # Handle both with and without 'Z' suffix
    if iso_string.endswith('Z'):
        iso_string = iso_string[:-1] + '+00:00'

    # Parse ISO-8601 format
    return datetime.fromisoformat(iso_string)


def normalize_to_naive_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """
    Normalize datetime to naive UTC for safe arithmetic operations.

    Handles mixed timezone-aware and naive datetimes by converting
    all to naive UTC datetimes. This is necessary for SQLite which
    stores naive datetimes, but may have mixed data from different
    sources.

    Args:
        dt: Datetime object (can be naive or aware), or None

    Returns:
        datetime: Naive UTC datetime, or None if input is None

    Example:
        >>> aware_dt = datetime(2026, 7, 1, 4, 15, 34, tzinfo=timezone.utc)
        >>> naive_dt = normalize_to_naive_utc(aware_dt)
        >>> naive_dt.tzinfo
        None
    """
    if dt is None:
        return None

    # If timezone-aware, convert to UTC and remove timezone info
    if dt.tzinfo is not None and dt.tzinfo.utcoffset(dt) is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)

    # If already naive, return as-is (assume it's UTC)
    return dt


def get_today_ist() -> "date":
    """
    Get today's date in IST (Asia/Kolkata) timezone.

    Returns:
        date: Today's date in IST (YYYY-MM-DD format)

    Example:
        >>> today = get_today_ist()
        >>> str(today)
        '2026-07-10'
    """
    from datetime import date, timedelta
    ist = timezone(timedelta(hours=5, minutes=30))
    return datetime.now(ist).date()


def is_same_day_ist(check_date: Optional["date"], reference_date: Optional["date"] = None) -> bool:
    """
    Check if a date (or datetime) is the same day as reference_date in IST.

    Args:
        check_date: Date or datetime to check (naive or aware)
        reference_date: Reference date to compare (defaults to today in IST)

    Returns:
        bool: True if same day in IST

    Example:
        >>> from datetime import date
        >>> task_date = date(2026, 7, 10)
        >>> is_same_day_ist(task_date)  # True if today is 2026-07-10 in IST
        True
    """
    from datetime import date as date_class

    if check_date is None:
        return False

    if isinstance(check_date, datetime):
        check_date = check_date.date()

    if reference_date is None:
        reference_date = get_today_ist()

    return check_date == reference_date


# Export public functions
__all__ = [
    'get_utc_now',
    'get_today_utc',
    'get_today_ist',
    'is_same_day_ist',
    'ensure_utc',
    'normalize_to_naive_utc',
    'to_iso8601',
    'from_iso8601',
]

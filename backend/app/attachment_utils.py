"""
Task attachment utilities for file upload, storage, and management.

Handles:
- File validation (type, size)
- Safe filename generation
- File storage and retrieval
- Upload folder management
"""

import os
import uuid
import mimetypes
from pathlib import Path
from typing import Tuple, Optional

# Allowed file extensions
ALLOWED_EXTENSIONS = {
    'pdf': 'application/pdf',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'webp': 'image/webp',
    'txt': 'text/plain',
    'doc': 'application/msword',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls': 'application/vnd.ms-excel',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'csv': 'text/csv',
}

# Max file size: 10 MB
MAX_FILE_SIZE = 10 * 1024 * 1024

# Upload base directory
UPLOAD_BASE_DIR = os.path.join(os.path.dirname(__file__), '..', 'uploads', 'task_attachments')


def ensure_upload_directory() -> str:
    """
    Ensure upload directory exists and is writable.

    Creates directory structure if missing:
    backend/uploads/task_attachments/

    Returns:
        str: Absolute path to upload directory

    Raises:
        OSError: If directory cannot be created
    """
    upload_dir = os.path.abspath(UPLOAD_BASE_DIR)

    try:
        os.makedirs(upload_dir, exist_ok=True)
        return upload_dir
    except Exception as e:
        raise OSError(f"Failed to create upload directory: {str(e)}")


def validate_file(filename: str, file_size: int) -> Tuple[bool, Optional[str]]:
    """
    Validate file extension and size.

    Args:
        filename: Original filename from upload
        file_size: File size in bytes

    Returns:
        Tuple[bool, Optional[str]]: (is_valid, error_message)

    Examples:
        >>> validate_file("document.pdf", 1000000)
        (True, None)

        >>> validate_file("script.exe", 1000)
        (False, "File type not allowed")

        >>> validate_file("large.pdf", 11000000)
        (False, "File size too large (max 10 MB)")
    """
    if not filename:
        return False, "Filename is required"

    # Get file extension
    _, ext = os.path.splitext(filename.lower())
    ext = ext.lstrip('.')

    # Check if extension is allowed
    if ext not in ALLOWED_EXTENSIONS:
        return False, "File type not allowed"

    # Check file size
    if file_size > MAX_FILE_SIZE:
        return False, f"File size too large (max {MAX_FILE_SIZE // (1024 * 1024)} MB)"

    return True, None


def get_stored_filename(original_filename: str) -> str:
    """
    Generate a safe, unique stored filename.

    Uses UUID to avoid conflicts and prevent path traversal attacks.
    Preserves original file extension for content-type detection.

    Args:
        original_filename: User-provided filename

    Returns:
        str: Safe stored filename (e.g., "a1b2c3d4-e5f6-7890.pdf")

    Example:
        >>> stored = get_stored_filename("my-document.pdf")
        >>> stored.endswith('.pdf')
        True
    """
    if not original_filename:
        original_filename = "file"

    # Get extension
    _, ext = os.path.splitext(original_filename.lower())

    # Generate UUID-based name
    unique_name = str(uuid.uuid4())

    # Add extension
    stored_filename = f"{unique_name}{ext}"

    return stored_filename


def get_content_type(filename: str) -> str:
    """
    Get MIME content type from filename.

    Falls back to application/octet-stream if type cannot be determined.

    Args:
        filename: Original or stored filename

    Returns:
        str: MIME content type (e.g., 'application/pdf')
    """
    _, ext = os.path.splitext(filename.lower())
    ext = ext.lstrip('.')

    # Try allowed extensions first
    if ext in ALLOWED_EXTENSIONS:
        return ALLOWED_EXTENSIONS[ext]

    # Try system mimetype
    mime_type, _ = mimetypes.guess_type(filename)
    if mime_type:
        return mime_type

    # Default to binary
    return 'application/octet-stream'


def get_file_path(stored_filename: str) -> str:
    """
    Get full filesystem path for a stored file.

    Args:
        stored_filename: Stored filename from database

    Returns:
        str: Absolute filesystem path

    Example:
        >>> path = get_file_path("a1b2c3d4.pdf")
        >>> path.endswith("a1b2c3d4.pdf")
        True
    """
    upload_dir = ensure_upload_directory()
    return os.path.join(upload_dir, stored_filename)


def sanitize_filename(filename: str) -> str:
    """
    Sanitize filename for safe display.

    Removes path traversal characters and non-safe characters.

    Args:
        filename: Filename to sanitize

    Returns:
        str: Sanitized filename

    Example:
        >>> sanitize_filename("../../../etc/passwd")
        "passwd"
    """
    # Get basename (remove any path)
    filename = os.path.basename(filename)

    # Replace dangerous characters
    dangerous_chars = ['\\', '/', ':', '*', '?', '"', '<', '>', '|']
    for char in dangerous_chars:
        filename = filename.replace(char, '_')

    return filename


__all__ = [
    'ALLOWED_EXTENSIONS',
    'MAX_FILE_SIZE',
    'UPLOAD_BASE_DIR',
    'ensure_upload_directory',
    'validate_file',
    'get_stored_filename',
    'get_content_type',
    'get_file_path',
    'sanitize_filename',
]

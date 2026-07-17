"""
Email Templates and Helper Functions

Provides reusable email template generation for various notification types.
Templates are designed to be used with the send_templated_email helper function.
"""

import os
from typing import Dict, Tuple


class EmailTemplates:
    """Email template generator with support for multiple template types."""

    COMPANY_NAME = os.getenv("COMPANY_NAME", "Company Team")

    @staticmethod
    def get_birthday_wish_template(employee_name: str) -> Tuple[str, str]:
        """
        Generate birthday wish email.

        Args:
            employee_name: Full name of the employee

        Returns:
            Tuple of (subject, body)
        """
        subject = f"Happy Birthday, {employee_name} 🎉"

        body = f"""\
Dear {employee_name},

Wishing you a very Happy Birthday from {EmailTemplates.COMPANY_NAME}.

May your day be filled with happiness, good health, and success.

Regards,
{EmailTemplates.COMPANY_NAME}
"""

        return subject, body

    @staticmethod
    def get_attendance_request_approved_template(
        employee_name: str,
        request_type: str,
        request_date: str,
        admin_remark: str = ""
    ) -> Tuple[str, str]:
        """
        Generate attendance request approved email.

        Args:
            employee_name: Full name of the employee
            request_type: Type of request (WFH, HALF_DAY, LEAVE, etc.)
            request_date: Date of the request (formatted as string)
            admin_remark: Optional remark from admin

        Returns:
            Tuple of (subject, body)
        """
        subject = f"Your {request_type} Request Has Been Approved"

        remark_text = ""
        if admin_remark:
            remark_text = f"\nHR/Admin Remark:\n{admin_remark}\n"

        body = f"""\
Dear {employee_name},

Your {request_type} request for {request_date} has been approved.
{remark_text}
Regards,
HR Team
"""

        return subject, body

    @staticmethod
    def get_attendance_request_rejected_template(
        employee_name: str,
        request_type: str,
        request_date: str,
        admin_remark: str = ""
    ) -> Tuple[str, str]:
        """
        Generate attendance request rejected email.

        Args:
            employee_name: Full name of the employee
            request_type: Type of request (WFH, HALF_DAY, LEAVE, etc.)
            request_date: Date of the request (formatted as string)
            admin_remark: Optional remark from admin

        Returns:
            Tuple of (subject, body)
        """
        subject = f"Your {request_type} Request Has Been Rejected"

        remark_text = ""
        if admin_remark:
            remark_text = f"\nReason:\n{admin_remark}\n"

        body = f"""\
Dear {employee_name},

Your {request_type} request for {request_date} has been rejected.
{remark_text}
Regards,
HR Team
"""

        return subject, body

    @staticmethod
    def get_system_test_template() -> Tuple[str, str]:
        """
        Generate system test email.

        Returns:
            Tuple of (subject, body)
        """
        subject = "Test Email - Task Management System"

        body = f"""\
This is a test email from the {EmailTemplates.COMPANY_NAME} Task Management System.

If you received this email, the email service is working correctly.

Regards,
{EmailTemplates.COMPANY_NAME}
"""

        return subject, body

    @staticmethod
    def get_template(
        template_type: str,
        **kwargs
    ) -> Tuple[str, str]:
        """
        Get email template by type.

        Args:
            template_type: Type of template (BIRTHDAY_WISH, ATTENDANCE_REQUEST_APPROVED, etc.)
            **kwargs: Template-specific parameters

        Returns:
            Tuple of (subject, body)

        Raises:
            ValueError: If template_type is not recognized
        """
        if template_type == "BIRTHDAY_WISH":
            return EmailTemplates.get_birthday_wish_template(
                employee_name=kwargs.get("employee_name", "Employee")
            )

        elif template_type == "ATTENDANCE_REQUEST_APPROVED":
            return EmailTemplates.get_attendance_request_approved_template(
                employee_name=kwargs.get("employee_name", "Employee"),
                request_type=kwargs.get("request_type", "Request"),
                request_date=kwargs.get("request_date", ""),
                admin_remark=kwargs.get("admin_remark", "")
            )

        elif template_type == "ATTENDANCE_REQUEST_REJECTED":
            return EmailTemplates.get_attendance_request_rejected_template(
                employee_name=kwargs.get("employee_name", "Employee"),
                request_type=kwargs.get("request_type", "Request"),
                request_date=kwargs.get("request_date", ""),
                admin_remark=kwargs.get("admin_remark", "")
            )

        elif template_type == "SYSTEM_TEST":
            return EmailTemplates.get_system_test_template()

        else:
            raise ValueError(f"Unknown template type: {template_type}")

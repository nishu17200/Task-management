import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Optional


class EmailService:
    def __init__(self):
        self.smtp_host = os.getenv("SMTP_HOST")
        self.smtp_port = int(os.getenv("SMTP_PORT", 587))
        self.smtp_username = os.getenv("SMTP_USERNAME")
        self.smtp_password = os.getenv("SMTP_PASSWORD")
        self.from_email = os.getenv("SMTP_FROM_EMAIL", "noreply@example.com")
        self.frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
        self.smtp_enabled = all([self.smtp_host, self.smtp_username, self.smtp_password])

        self._log_config()

    def _log_config(self):
        """Log email service configuration on startup"""
        print("\n" + "="*80)
        print("EMAIL SERVICE CONFIGURATION")
        print("="*80)
        if self.smtp_host:
            print(f"[OK] SMTP_HOST: {self.smtp_host}")
            print(f"[OK] SMTP_PORT: {self.smtp_port}")
            if self.smtp_username:
                print(f"[OK] SMTP_USERNAME: {self.smtp_username}")
                masked_pwd = "*" * len(self.smtp_password) if self.smtp_password else "NOT SET"
                print(f"[OK] SMTP_PASSWORD: {masked_pwd}")
            print(f"[OK] SMTP_FROM_EMAIL: {self.from_email}")
        print(f"[OK] FRONTEND_URL: {self.frontend_url}")

        if self.smtp_enabled:
            print("[OK] Status: SMTP ENABLED - Will send real emails")
        else:
            print("[WARN] SMTP not fully configured - Fallback: Print links to console")
        print("="*80 + "\n")

    def send_verification_email(
        self, email: str, verification_token: str, full_name: str, verification_link: str
    ) -> bool:
        """
        Send email verification link.

        Args:
            email: User's email address
            verification_token: The verification token
            full_name: User's full name
            verification_link: Full verification URL

        Returns:
            True if email sent successfully, False if any error occurs
        """
        import traceback

        print(f"\n[DEBUG] DEBUG: Entered send_verification_email()")
        print(f"   Email: {email}")
        print(f"   Full Name: {full_name}")
        print(f"   Token (first 20 chars): {verification_token[:20]}...")
        print(f"   Link: {verification_link}")

        print(f"\n[EMAIL] VERIFICATION EMAIL")
        print(f"   To: {email}")
        print(f"   Token: {verification_token[:20]}...")
        print(f"   Link: {verification_link}")

        # If SMTP not enabled, print to console and return False
        if not self.smtp_enabled:
            print("[WARNING]  SMTP not configured")
            print("[INFO] Printing verification link to console as fallback:\n")
            self._print_verification_link(email, verification_link, full_name)
            print("[DEBUG] DEBUG: Email send result: False (SMTP not configured)")
            return False

        # Try to send via SMTP
        try:
            print(f"\n[SMTP] Sending email via SMTP...")
            print(f"   Connecting to {self.smtp_host}:{self.smtp_port}")
            print(f"[DEBUG] DEBUG: SMTP config - HOST: {self.smtp_host}, PORT: {self.smtp_port}, USER: {self.smtp_username}")

            # Create email message
            message = MIMEMultipart("alternative")
            message["Subject"] = "Email Verification - Task Management System"
            message["From"] = self.from_email
            message["To"] = email

            # Plain text version
            text = f"""\
Hi {full_name},

Welcome to Task Management System!

Please verify your email by clicking the link below:

{verification_link}

This link will expire in 24 hours.

If you did not create this account, please ignore this email.

Best regards,
Task Management System Team
"""

            # HTML version
            html = f"""\
<html>
  <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
    <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2 style="color: #ff6b35;">Welcome to Task Management System</h2>
      <p>Hi {full_name},</p>
      <p>Thank you for registering! Please verify your email by clicking the button below:</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="{verification_link}" style="background-color: #ff6b35; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block;">
          Verify Email
        </a>
      </div>
      <p>Or copy and paste this link in your browser:</p>
      <p style="word-break: break-all; background-color: #f5f5f5; padding: 10px; border-radius: 5px;">
        {verification_link}
      </p>
      <p style="color: #666; font-size: 12px;">This link will expire in 24 hours.</p>
      <p style="color: #666; font-size: 12px;">If you did not create this account, please ignore this email.</p>
      <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
      <p style="color: #999; font-size: 12px;">Task Management System Team</p>
    </div>
  </body>
</html>
"""

            # Attach both versions
            part1 = MIMEText(text, "plain")
            part2 = MIMEText(html, "html")
            message.attach(part1)
            message.attach(part2)

            print(f"[DEBUG] DEBUG: Connecting to Gmail SMTP...")
            # Send email
            with smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=10) as server:
                print(f"   [OK] TCP connection established")
                print(f"[DEBUG] DEBUG: SMTP connection opened")

                server.starttls()
                print(f"   [OK] TLS/STARTTLS enabled")
                print(f"[DEBUG] DEBUG: STARTTLS successful")

                server.login(self.smtp_username, self.smtp_password)
                print(f"   [OK] Authentication successful")
                print(f"[DEBUG] DEBUG: SMTP Login Successful")

                print(f"[DEBUG] DEBUG: Sending email...")
                server.sendmail(self.from_email, email, message.as_string())
                print(f"   [OK] Email message sent")
                print(f"[DEBUG] DEBUG: Email sent successfully")

            print(f"[OK] Verification email sent successfully to {email}")
            print(f"[DEBUG] DEBUG: Email send result: True (SUCCESS)")
            print()
            return True

        except smtplib.SMTPAuthenticationError as e:
            error_msg = f"SMTP Authentication Error: Invalid username or password"
            print(f"\n[ERROR] {error_msg}")
            print(f"   Details: {str(e)}")
            print(f"\n[DEBUG] DEBUG: Full traceback:\n{traceback.format_exc()}")
            print("\n[INFO] Printing verification link to console as fallback:\n")
            self._print_verification_link(email, verification_link, full_name)
            print(f"[DEBUG] DEBUG: Email send result: False (SMTP AUTHENTICATION ERROR)")
            return False

        except smtplib.SMTPException as e:
            error_msg = f"SMTP Error: {str(e)}"
            print(f"\n[ERROR] {error_msg}")
            print(f"\n[DEBUG] DEBUG: Full traceback:\n{traceback.format_exc()}")
            print("\n[INFO] Printing verification link to console as fallback:\n")
            self._print_verification_link(email, verification_link, full_name)
            print(f"[DEBUG] DEBUG: Email send result: False (SMTP ERROR)")
            return False

        except Exception as e:
            error_msg = f"Email service error: {str(e)}"
            print(f"\n[ERROR] {error_msg}")
            print(f"\n[DEBUG] DEBUG: Full traceback:\n{traceback.format_exc()}")
            print("\n[INFO] Printing verification link to console as fallback:\n")
            self._print_verification_link(email, verification_link, full_name)
            print(f"[DEBUG] DEBUG: Email send result: False (EXCEPTION)")
            return False

    def _print_verification_link(self, email: str, verification_link: str, full_name: str):
        """Print verification link to console (for development/fallback)"""
        print("="*80)
        print("COPY THIS LINK AND PASTE IN YOUR BROWSER TO VERIFY EMAIL:")
        print("="*80)
        print(f"\nTo: {email}")
        print(f"For: {full_name}\n")
        print(f">>> {verification_link} <<<\n")
        print("This link will expire in 24 hours.")
        print("="*80 + "\n")

    def send_templated_email(
        self, email: str, subject: str, body: str
    ) -> bool:
        """
        Send a generic templated email (plain text).

        Args:
            email: Recipient email address
            subject: Email subject
            body: Email body (plain text)

        Returns:
            True if email sent successfully, False otherwise
        """
        import traceback

        print(f"\n[EMAIL] SENDING TEMPLATED EMAIL")
        print(f"   To: {email}")
        print(f"   Subject: {subject}")

        # If SMTP not enabled, print to console and return False
        if not self.smtp_enabled:
            print("[WARNING] SMTP not configured")
            print("[INFO] Email would be sent to console in fallback mode")
            return False

        # Try to send via SMTP
        try:
            print(f"\n[SMTP] Sending templated email via SMTP...")

            # Create email message
            message = MIMEMultipart("alternative")
            message["Subject"] = subject
            message["From"] = self.from_email
            message["To"] = email

            # Plain text version
            part1 = MIMEText(body, "plain")
            message.attach(part1)

            # Send email
            with smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=10) as server:
                print(f"   [OK] TCP connection established")

                server.starttls()
                print(f"   [OK] TLS/STARTTLS enabled")

                server.login(self.smtp_username, self.smtp_password)
                print(f"   [OK] Authentication successful")

                server.sendmail(self.from_email, email, message.as_string())
                print(f"   [OK] Email message sent")

            print(f"[OK] Templated email sent successfully to {email}\n")
            return True

        except smtplib.SMTPAuthenticationError as e:
            error_msg = f"SMTP Authentication Error: Invalid username or password"
            print(f"\n[ERROR] {error_msg}")
            print(f"   Details: {str(e)}")
            return False

        except smtplib.SMTPException as e:
            error_msg = f"SMTP Error: {str(e)}"
            print(f"\n[ERROR] {error_msg}")
            return False

        except Exception as e:
            error_msg = f"Email service error: {str(e)}"
            print(f"\n[ERROR] {error_msg}")
            return False


# Create email service instance
email_service = EmailService()

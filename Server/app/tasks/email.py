import logging
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

from app.config import settings

logger = logging.getLogger(__name__)


async def send_password_reset_email(ctx: dict, email: str, username: str, reset_url: str) -> None:
    """
    ARQ task — sends a password reset email via SendGrid.

    ARQ retries this task up to 3 times (configured in WorkerSettings).
    Any unhandled exception causes ARQ to reschedule the job.

    ctx is the ARQ worker context (holds the Redis pool, etc.).
    """
    if not settings.SENDGRID_API_KEY:
        # Dev mode: log the link instead of sending an email
        logger.warning(
            f"SENDGRID_API_KEY not set. Reset link for {email}: {reset_url}"
        )
        return

    message = Mail(
        from_email=(settings.EMAIL_FROM, settings.EMAIL_FROM_NAME),
        to_emails=email,
        subject="Reset your StudyAid password",
        html_content=f"""
        <p>Hi {username},</p>
        <p>We received a request to reset your password.</p>
        <p>
            <a href="{reset_url}" style="
                display:inline-block;
                padding:12px 24px;
                background:#4f46e5;
                color:#fff;
                border-radius:6px;
                text-decoration:none;
                font-weight:600;
            ">Reset password</a>
        </p>
        <p>This link expires in {settings.RESET_TOKEN_EXPIRE_MINUTES} minutes.</p>
        <p>If you did not request this, ignore this email — your password will not change.</p>
        """,
    )

    try:
        sg = SendGridAPIClient(settings.SENDGRID_API_KEY)
        response = sg.send(message)
        logger.info(f"Password reset email sent to {email} — status {response.status_code}")
    except Exception as exc:
        logger.error(f"Failed to send reset email to {email}: {exc}")
        raise  # re-raise so ARQ retries the job

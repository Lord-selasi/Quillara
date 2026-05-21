import logging
import resend

from app.config import settings

logger = logging.getLogger(__name__)

# Set API key once at module load — avoids race condition when multiple
# concurrent ARQ tasks each write to the same module-level global.
if settings.RESEND_API_KEY:
    resend.api_key = settings.RESEND_API_KEY


async def send_password_reset_email(ctx: dict, email: str, username: str, reset_url: str) -> None:
    """
    ARQ task — sends a password reset email via Resend.

    Uses the ARQ job_id as an idempotency key so that retries do not
    send duplicate emails if the first attempt partially succeeded.
    """
    if not settings.RESEND_API_KEY:
        logger.warning("RESEND_API_KEY not set — password reset email not sent for %s", email)
        return

    job_id: str = ctx.get("job_id", "")

    params: resend.Emails.SendParams = {
        "from": f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>",
        "to": [email],
        "subject": "Reset your Quillara password",
        "html": f"""
        <p>Hi {username},</p>
        <p>We received a request to reset your Quillara password.</p>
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
    }
    options: resend.Emails.SendOptions = {"idempotency_key": job_id} if job_id else {}

    try:
        await resend.Emails.send_async(params, options or None)
        logger.info("Password reset email sent to %s", email)
    except Exception as exc:
        logger.error("Failed to send reset email to %s: %s", email, exc)
        raise  # re-raise so ARQ retries the job

import logging
import resend

from app.config import settings

logger = logging.getLogger(__name__)

if settings.RESEND_API_KEY:
    resend.api_key = settings.RESEND_API_KEY

_BASE_URL = "https://quillara.org"

def _email_template(title: str, preview: str, body: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{title}</title>
</head>
<body style="margin:0;padding:0;background:#0f0f13;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <!-- Preview text -->
  <div style="display:none;max-height:0;overflow:hidden;color:#0f0f13;">{preview}</div>

  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f0f13;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">

          <!-- Header -->
          <tr>
            <td style="padding-bottom:32px;text-align:center;">
              <a href="{_BASE_URL}" style="text-decoration:none;">
                <span style="font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.5px;">Quillara</span>
              </a>
            </td>
          </tr>

          <!-- Card -->
          <tr>
            <td style="background:#1a1a24;border:1px solid #2a2a3a;border-radius:12px;padding:40px 36px;">
              {body}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding-top:28px;text-align:center;">
              <p style="margin:0 0 8px;font-size:12px;color:#4a4a5a;">
                You're receiving this email because you have an account at
                <a href="{_BASE_URL}" style="color:#6d6dff;text-decoration:none;">quillara.org</a>.
              </p>
              <p style="margin:0 0 8px;font-size:12px;color:#4a4a5a;">
                <a href="{_BASE_URL}/settings" style="color:#4a4a5a;text-decoration:underline;">Account settings</a>
                &nbsp;·&nbsp;
                <a href="mailto:support@quillara.org" style="color:#4a4a5a;text-decoration:underline;">Contact support</a>
              </p>
              <p style="margin:0;font-size:11px;color:#33333f;">
                © 2026 Quillara. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _verification_body(username: str, verification_url: str) -> str:
    return f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">
        Verify your email
      </h1>
      <p style="margin:0 0 24px;font-size:14px;color:#8888a0;line-height:1.6;">
        Hi {username}, thanks for signing up. Confirm your email address to activate your account and start using Quillara.
      </p>

      <!-- CTA button -->
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
        <tr>
          <td>
            <a href="{verification_url}"
               style="display:inline-block;padding:13px 28px;background:#5c5cf9;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;border-radius:8px;letter-spacing:0.1px;">
              Verify email address
            </a>
          </td>
        </tr>
      </table>

      <p style="margin:0 0 16px;font-size:13px;color:#6a6a80;line-height:1.6;">
        This link expires in <strong style="color:#9090b0;">24 hours</strong>.
        If you didn't create an account, you can safely ignore this email — no account will be activated.
      </p>

      <hr style="border:none;border-top:1px solid #2a2a3a;margin:24px 0;" />

      <p style="margin:0;font-size:12px;color:#4a4a5a;line-height:1.6;">
        Or copy and paste this link into your browser:<br />
        <a href="{verification_url}" style="color:#6d6dff;text-decoration:none;word-break:break-all;font-size:11px;">{verification_url}</a>
      </p>
    """


def _reset_body(username: str, reset_url: str, expires_minutes: int) -> str:
    return f"""
      <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">
        Reset your password
      </h1>
      <p style="margin:0 0 24px;font-size:14px;color:#8888a0;line-height:1.6;">
        Hi {username}, we received a request to reset the password for your Quillara account.
        Click the button below to choose a new password.
      </p>

      <!-- CTA button -->
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
        <tr>
          <td>
            <a href="{reset_url}"
               style="display:inline-block;padding:13px 28px;background:#5c5cf9;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;border-radius:8px;letter-spacing:0.1px;">
              Reset password
            </a>
          </td>
        </tr>
      </table>

      <!-- Security notice -->
      <table width="100%" cellpadding="0" cellspacing="0"
             style="background:#12121c;border:1px solid #2a2a3a;border-radius:8px;margin-bottom:20px;">
        <tr>
          <td style="padding:14px 16px;">
            <p style="margin:0;font-size:12px;color:#6a6a80;line-height:1.6;">
              ⏱ This link expires in <strong style="color:#9090b0;">{expires_minutes} minutes</strong>.<br />
              🔒 If you didn't request a password reset, you can safely ignore this email — your password will not change.
            </p>
          </td>
        </tr>
      </table>

      <hr style="border:none;border-top:1px solid #2a2a3a;margin:24px 0;" />

      <p style="margin:0;font-size:12px;color:#4a4a5a;line-height:1.6;">
        Or copy and paste this link into your browser:<br />
        <a href="{reset_url}" style="color:#6d6dff;text-decoration:none;word-break:break-all;font-size:11px;">{reset_url}</a>
      </p>
    """


async def send_verification_email(ctx: dict, email: str, username: str, verification_url: str) -> None:
    """ARQ task — sends an email verification link via Resend."""
    if not settings.RESEND_API_KEY:
        logger.warning("RESEND_API_KEY not set — verification email not sent for %s", email)
        return

    job_id: str = ctx.get("job_id", "")
    html = _email_template(
        title="Verify your Quillara email",
        preview="Confirm your email to activate your Quillara account.",
        body=_verification_body(username, verification_url),
    )

    params: resend.Emails.SendParams = {
        "from": f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>",
        "to": [email],
        "subject": "Verify your email address — Quillara",
        "html": html,
    }
    options: resend.Emails.SendOptions = {"idempotency_key": job_id} if job_id else {}

    try:
        await resend.Emails.send_async(params, options or None)
        logger.info("Verification email sent to %s", email)
    except Exception as exc:
        logger.error("Failed to send verification email to %s: %s", email, exc)
        raise


async def send_password_reset_email(ctx: dict, email: str, username: str, reset_url: str) -> None:
    """ARQ task — sends a password reset email via Resend."""
    if not settings.RESEND_API_KEY:
        logger.warning("RESEND_API_KEY not set — password reset email not sent for %s", email)
        return

    job_id: str = ctx.get("job_id", "")
    html = _email_template(
        title="Reset your Quillara password",
        preview="We received a request to reset your Quillara password.",
        body=_reset_body(username, reset_url, settings.RESET_TOKEN_EXPIRE_MINUTES),
    )

    params: resend.Emails.SendParams = {
        "from": f"{settings.EMAIL_FROM_NAME} <{settings.EMAIL_FROM}>",
        "to": [email],
        "subject": "Reset your Quillara password",
        "html": html,
    }
    options: resend.Emails.SendOptions = {"idempotency_key": job_id} if job_id else {}

    try:
        await resend.Emails.send_async(params, options or None)
        logger.info("Password reset email sent to %s", email)
    except Exception as exc:
        logger.error("Failed to send reset email to %s: %s", email, exc)
        raise

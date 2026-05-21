"""
Billing API — Stripe integration for Free/Pro plans.

Endpoints:
  POST /billing/checkout        — Create a Stripe Checkout session (redirect to hosted page)
  POST /billing/portal          — Create a Stripe Customer Portal session (manage/cancel)
  POST /billing/webhook         — Receive and verify Stripe webhook events
  GET  /billing/status          — Return the current user's plan and subscription info
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Optional

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.billing import Subscription
from app.models.user import User

logger = logging.getLogger(__name__)
router = APIRouter()

stripe.api_key = settings.STRIPE_SECRET_KEY

_ACTIVE_STATUSES = {"active", "trialing"}


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class CheckoutResponse(BaseModel):
    checkout_url: str


class PortalResponse(BaseModel):
    portal_url: str


class TrialUsage(BaseModel):
    url_imports_used: int
    url_imports_limit: int
    gap_sessions_used: int
    gap_sessions_limit: int
    mentor_sessions_used: int
    mentor_sessions_limit: int


class BillingStatusResponse(BaseModel):
    plan: str
    status: Optional[str]
    current_period_end: Optional[datetime]
    trial: TrialUsage


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _get_or_create_customer(user: User, db: Session) -> str:
    """Return the Stripe customer ID for the user, creating one if needed."""
    if user.stripe_customer_id:
        return user.stripe_customer_id

    customer = stripe.Customer.create(
        email=user.email,
        metadata={"user_id": str(user.id), "username": user.username},
    )
    user.stripe_customer_id = customer.id
    db.commit()
    return customer.id


def _sync_subscription(db: Session, stripe_sub: stripe.Subscription) -> None:
    """
    Upsert a Subscription row and update users.plan / users.is_premium
    based on the Stripe subscription object.
    """
    customer_id: str = (
        stripe_sub["customer"]
        if isinstance(stripe_sub["customer"], str)
        else stripe_sub["customer"]["id"]
    )
    user: Optional[User] = db.query(User).filter(User.stripe_customer_id == customer_id).first()
    if not user:
        logger.warning("Webhook: no user found for customer %s", customer_id)
        return

    stripe_status: str = stripe_sub["status"]
    plan = "pro" if stripe_status in _ACTIVE_STATUSES else "free"
    period_end_ts = stripe_sub.get("current_period_end")
    period_end = (
        datetime.fromtimestamp(period_end_ts, tz=timezone.utc) if period_end_ts else None
    )

    sub: Optional[Subscription] = (
        db.query(Subscription).filter(Subscription.user_id == user.id).first()
    )
    if sub is None:
        sub = Subscription(
            user_id=user.id,
            stripe_subscription_id=stripe_sub["id"],
            status=stripe_status,
            plan=plan,
            current_period_end=period_end,
        )
        db.add(sub)
    else:
        sub.stripe_subscription_id = stripe_sub["id"]
        sub.status = stripe_status
        sub.plan = plan
        sub.current_period_end = period_end

    # Keep users table in sync so existing upload-quota checks keep working
    user.plan = plan
    user.is_premium = plan == "pro"
    db.commit()


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/checkout", response_model=CheckoutResponse)
def create_checkout_session(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CheckoutResponse:
    if not settings.STRIPE_SECRET_KEY or not settings.STRIPE_PRO_PRICE_ID:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Billing not configured")

    if current_user.plan == "pro":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Already on Pro plan")

    customer_id = _get_or_create_customer(current_user, db)

    session = stripe.checkout.Session.create(
        customer=customer_id,
        mode="subscription",
        line_items=[{"price": settings.STRIPE_PRO_PRICE_ID, "quantity": 1}],
        success_url=f"{settings.FRONTEND_URL}/billing?upgraded=true",
        cancel_url=f"{settings.FRONTEND_URL}/billing",
        allow_promotion_codes=True,
        subscription_data={
            "trial_period_days": 14,
            "metadata": {"user_id": str(current_user.id)},
        },
    )
    return CheckoutResponse(checkout_url=session.url)


@router.post("/portal", response_model=PortalResponse)
def create_portal_session(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PortalResponse:
    if not current_user.stripe_customer_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No billing account found")

    portal = stripe.billing_portal.Session.create(
        customer=current_user.stripe_customer_id,
        return_url=f"{settings.FRONTEND_URL}/billing",
    )
    return PortalResponse(portal_url=portal.url)


@router.post("/webhook", status_code=status.HTTP_200_OK)
async def stripe_webhook(request: Request, db: Session = Depends(get_db)) -> dict:
    if not settings.STRIPE_WEBHOOK_SECRET:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Webhook not configured")

    payload = await request.body()
    sig_header = request.headers.get("stripe-signature", "")

    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, settings.STRIPE_WEBHOOK_SECRET
        )
    except stripe.error.SignatureVerificationError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid webhook signature")

    event_type: str = event["type"]
    data_object = event["data"]["object"]

    try:
        if event_type in (
            "customer.subscription.created",
            "customer.subscription.updated",
            "customer.subscription.deleted",
        ):
            _sync_subscription(db, data_object)

        elif event_type == "invoice.payment_failed":
            customer_id = data_object.get("customer")
            user = db.query(User).filter(User.stripe_customer_id == customer_id).first()
            if user:
                logger.warning("Payment failed for user_id=%s", user.id)
                # Stripe will retry; status update comes via subscription.updated webhook

    except Exception:
        logger.exception("Error processing webhook event %s", event_type)
        # Return 200 to prevent Stripe from retrying on our logic errors
        return {"received": True}

    return {"received": True}


@router.get("/status", response_model=BillingStatusResponse)
def billing_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BillingStatusResponse:
    sub: Optional[Subscription] = (
        db.query(Subscription).filter(Subscription.user_id == current_user.id).first()
    )
    return BillingStatusResponse(
        plan=current_user.plan,
        status=sub.status if sub else None,
        current_period_end=sub.current_period_end if sub else None,
        trial=TrialUsage(
            url_imports_used=current_user.url_imports_used,
            url_imports_limit=1,
            gap_sessions_used=current_user.gap_sessions_used,
            gap_sessions_limit=2,
            mentor_sessions_used=current_user.mentor_sessions_used,
            mentor_sessions_limit=2,
        ),
    )

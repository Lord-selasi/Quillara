from datetime import datetime
from typing import Optional

from pydantic import BaseModel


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

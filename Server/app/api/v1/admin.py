from fastapi import APIRouter, Depends

from app.core.metrics import metrics_collector
from app.core.security import get_current_active_user
from app.models.user import User

router = APIRouter()


@router.get("/metrics")
async def get_metrics(current_user: User = Depends(get_current_active_user)):
    """Returns live server metrics. Requires authentication."""
    return metrics_collector.snapshot()

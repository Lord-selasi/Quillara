from fastapi import APIRouter, Depends

from app.core.metrics import metrics_collector
from app.core.security import get_current_admin
from app.models.user import User

router = APIRouter()


@router.get("/metrics")
async def get_metrics(current_user: User = Depends(get_current_admin)):
    """Returns live server metrics. Admin only."""
    return metrics_collector.snapshot()

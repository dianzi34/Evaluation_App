"""Organizer API: aggregated router (same URLs as before: /api/organizer/...)."""

from fastapi import APIRouter

from app.api.organizer import assignments, export, insights, judges, messages, monitor, posters, settings

router = APIRouter()
router.include_router(posters.router)
router.include_router(judges.router)
router.include_router(monitor.router)
router.include_router(assignments.router)
router.include_router(insights.router)
router.include_router(export.router)
router.include_router(messages.router)
router.include_router(settings.router)

__all__ = ["router"]

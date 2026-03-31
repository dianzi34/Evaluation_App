"""Normalize CSV/API leaderboard track strings to PRD enum values."""

from app.models.poster import LeaderboardTrack


def coerce_leaderboard_track(raw: str | None) -> LeaderboardTrack:
    """Accept PRD values (research, discovery_seeds) and legacy aliases."""
    v = (raw or "").strip().lower()
    if v in ("", "research", "research_innovation"):
        return LeaderboardTrack.RESEARCH
    if v in ("discovery_seeds", "discovery"):
        return LeaderboardTrack.DISCOVERY_SEEDS
    raise ValueError(f"Invalid leaderboard_track: {raw!r}")

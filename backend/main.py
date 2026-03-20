from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import auth, judge, organizer, checkin
from app.core.config import settings

app = FastAPI(
    title="Evaluation App API",
    description="API for Research Showcase Evaluation System",
    version="0.1.0",
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])
app.include_router(judge.router, prefix="/api/judge", tags=["judge"])
app.include_router(organizer.router, prefix="/api/organizer", tags=["organizer"])
app.include_router(checkin.router, prefix="/api", tags=["checkin"])


@app.get("/")
def root():
    return {"message": "Evaluation App API"}


@app.get("/api/health")
def health_check():
    return {"status": "healthy"}

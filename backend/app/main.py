from fastapi import FastAPI, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.config.database import engine, Base, get_db, run_non_destructive_migrations
from app.config.settings import settings
# Ensure all models are registered before create_all
from app.models import customer_model, worker_model, official_model, booking_model  # noqa: F401
from app.routes import (
    health_routes,
    auth_routes,
    customer_routes,
    worker_routes,
    official_routes,
    booking_routes,
    ml_routes,
)

# Create database tables & run non-destructive migrations
Base.metadata.create_all(bind=engine)
run_non_destructive_migrations()

limiter = Limiter(key_func=get_remote_address)

app = FastAPI(
    title="NammaNeeru API",
    description="Backend API for NammaNeeru - Bengaluru water crisis monitoring platform",
    version="1.0.0",
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(health_routes.router)
app.include_router(auth_routes.router)
app.include_router(customer_routes.router)
app.include_router(worker_routes.router)
app.include_router(official_routes.router)
app.include_router(booking_routes.router)
app.include_router(
    ml_routes.router,
    prefix="/api/ml",
    tags=["ML"],
)


@app.get("/")
@limiter.limit("30/minute")
def root(request: Request):
    return {"message": "Welcome to NammaNeeru API. Go to /docs for API documentation."}


@app.get("/db-test")
def test_db(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"message": "Database connected successfully"}
    except Exception as e:
        return {"error": str(e)}

# Consolidated database module: re-export from app.config.database
from app.config.database import engine, SessionLocal, Base, get_db

__all__ = ["engine", "SessionLocal", "Base", "get_db"]

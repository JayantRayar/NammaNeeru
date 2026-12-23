from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base

from app.config.settings import settings

engine = create_engine(settings.DATABASE_URL)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def run_non_destructive_migrations():
    """Safely add new columns to existing PostgreSQL tables without dropping data."""
    statements = [
        # Workers table additions
        "ALTER TABLE workers ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT TRUE",
        "ALTER TABLE workers ADD COLUMN IF NOT EXISTS current_lat DOUBLE PRECISION",
        "ALTER TABLE workers ADD COLUMN IF NOT EXISTS current_lng DOUBLE PRECISION",
        "ALTER TABLE workers ADD COLUMN IF NOT EXISTS capacity_liters INTEGER NOT NULL DEFAULT 2000",
        "ALTER TABLE workers ADD COLUMN IF NOT EXISTS rating DOUBLE PRECISION NOT NULL DEFAULT 4.8",
        # Bookings table additions
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id)",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS delivery_lat DOUBLE PRECISION",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS delivery_lng DOUBLE PRECISION",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ward_name VARCHAR(120)",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS delivery_type VARCHAR(50) NOT NULL DEFAULT 'Instant'",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS special_instructions VARCHAR(255)",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS priority_score DOUBLE PRECISION NOT NULL DEFAULT 0.0",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS feedback_rating INTEGER",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS feedback_comment VARCHAR(500)",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ",
        "ALTER TABLE bookings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ",
    ]
    with engine.begin() as conn:
        for stmt in statements:
            conn.execute(text(stmt))

"""Secure CLI script to create or update a BWSSB official account in PostgreSQL."""
import argparse
import getpass
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND_DIR))

from app.config.database import SessionLocal, Base, engine  # noqa: E402
from app.models import official_model  # noqa: F401, E402
from app.services.official_service import OfficialService  # noqa: E402
from app.utils.security import hash_password  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description="Create a BWSSB Official account")
    parser.add_argument("--official-id", required=True, help="Unique official ID (e.g. BWSSB_ADMIN_01)")
    parser.add_argument("--password", help="Password (omit to enter securely via prompt)")
    args = parser.parse_args()

    password = args.password or getpass.getpass("Enter official password: ")
    if len(password) < 6:
        print("Error: Password must be at least 6 characters.", file=sys.stderr)
        sys.exit(1)

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        existing = OfficialService.get_official_by_officialId_str(db, args.official_id)
        if existing:
            existing.hashed_password = hash_password(password)
            existing.is_active = True
            db.commit()
            print(f"Updated official '{args.official_id}' (id={existing.id}).")
        else:
            official = OfficialService.create_official(db, args.official_id, password)
            print(f"Created official '{official.officialId}' (id={official.id}).")
    finally:
        db.close()


if __name__ == "__main__":
    main()

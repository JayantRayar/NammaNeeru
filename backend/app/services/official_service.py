from sqlalchemy.orm import Session
from app.models.official_model import Official
from app.utils.security import hash_password


class OfficialService:
    @staticmethod
    def get_official(db: Session, official_id: int):
        return db.query(Official).filter(Official.id == official_id).first()

    @staticmethod
    def get_official_by_officialId_str(db: Session, officialId: str):
        return db.query(Official).filter(Official.officialId == officialId).first()

    @staticmethod
    def get_officials(db: Session, skip: int = 0, limit: int = 100):
        return db.query(Official).offset(skip).limit(limit).all()

    @staticmethod
    def create_official(db: Session, officialId: str, password: str):
        db_official = Official(
            officialId=officialId,
            hashed_password=hash_password(password),
            role="official",
            is_active=True,
        )
        db.add(db_official)
        db.commit()
        db.refresh(db_official)
        return db_official

    @staticmethod
    def delete_official(db: Session, official_id: int):
        db_official = db.query(Official).filter(Official.id == official_id).first()
        if db_official:
            db.delete(db_official)
            db.commit()
            return db_official
        return None

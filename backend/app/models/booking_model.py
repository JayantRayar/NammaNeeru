import enum
from sqlalchemy import Column, Integer, String, Float, DateTime, Enum, ForeignKey
from sqlalchemy.sql import func
from app.config.database import Base


class BookingStatus(str, enum.Enum):
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"
    completed = "completed"


class PaymentStatus(str, enum.Enum):
    pending = "pending"
    paid = "paid"


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True, index=True)
    customer_name = Column(String(100), nullable=False)
    mobile_number = Column(String(15), nullable=False)
    detailed_address = Column(String(255), nullable=False)
    delivery_lat = Column(Float, nullable=True)
    delivery_lng = Column(Float, nullable=True)
    ward_name = Column(String(120), nullable=True)
    water_capacity = Column(Integer, nullable=False)
    delivery_type = Column(String(50), default="Instant", nullable=False)
    special_instructions = Column(String(255), nullable=True)
    payment_amount = Column(Float, nullable=False)
    payment_status = Column(Enum(PaymentStatus), default=PaymentStatus.pending, nullable=False)
    booking_status = Column(Enum(BookingStatus), default=BookingStatus.pending, nullable=False)
    worker_id = Column(Integer, ForeignKey("workers.id"), nullable=True, index=True)
    priority_score = Column(Float, default=0.0, nullable=False)
    feedback_rating = Column(Integer, nullable=True)
    feedback_comment = Column(String(500), nullable=True)
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

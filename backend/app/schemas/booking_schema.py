from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class BookingCreate(BaseModel):
    customer_name: Optional[str] = None
    mobile_number: Optional[str] = None
    detailed_address: str
    delivery_lat: Optional[float] = None
    delivery_lng: Optional[float] = None
    ward_name: Optional[str] = None
    water_capacity: int = Field(..., ge=500, le=20000)
    payment_amount: float = Field(..., ge=0)
    delivery_type: Optional[str] = "Instant"
    special_instructions: Optional[str] = None


class BookingFeedbackCreate(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    comment: Optional[str] = Field(None, max_length=500)


class BookingResponse(BaseModel):
    id: int
    customer_id: Optional[int] = None
    customer_name: str
    mobile_number: str
    detailed_address: str
    delivery_lat: Optional[float] = None
    delivery_lng: Optional[float] = None
    ward_name: Optional[str] = None
    water_capacity: int
    delivery_type: str = "Instant"
    special_instructions: Optional[str] = None
    payment_amount: float
    payment_status: str
    booking_status: str
    worker_id: Optional[int] = None
    priority_score: float = 0.0
    feedback_rating: Optional[int] = None
    feedback_comment: Optional[str] = None
    accepted_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True

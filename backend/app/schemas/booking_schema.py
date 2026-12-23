from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class BookingCreate(BaseModel):
    customer_name: str
    mobile_number: str
    detailed_address: str
    water_capacity: int
    payment_amount: float
    delivery_type: Optional[str] = "Instant"
    special_instructions: Optional[str] = None


class BookingResponse(BaseModel):
    id: int
    customer_name: str
    mobile_number: str
    detailed_address: str
    water_capacity: int
    delivery_type: str = "Instant"
    special_instructions: Optional[str] = None
    payment_amount: float
    payment_status: str
    booking_status: str
    worker_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True

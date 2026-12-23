from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.config.database import get_db
from app.models.booking_model import Booking, BookingStatus, PaymentStatus
from app.schemas.booking_schema import BookingCreate, BookingResponse
from app.utils.dependencies import get_optional_current_user

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.post("", status_code=status.HTTP_201_CREATED)
def create_booking(booking_data: BookingCreate, db: Session = Depends(get_db)):
    try:
        new_booking = Booking(
            customer_name=booking_data.customer_name,
            mobile_number=booking_data.mobile_number,
            detailed_address=booking_data.detailed_address,
            water_capacity=booking_data.water_capacity,
            delivery_type=booking_data.delivery_type or "Instant",
            special_instructions=booking_data.special_instructions,
            payment_amount=booking_data.payment_amount,
            payment_status=PaymentStatus.pending,
            booking_status=BookingStatus.pending,
        )
        db.add(new_booking)
        db.commit()
        db.refresh(new_booking)

        return {
            "message": "Booking created successfully",
            "booking_id": new_booking.id,
            "booking": BookingResponse.model_validate(new_booking),
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to create booking: {str(e)}")


@router.get("", response_model=List[BookingResponse])
def get_all_bookings(db: Session = Depends(get_db)):
    try:
        return db.query(Booking).order_by(Booking.created_at.desc()).all()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch bookings: {str(e)}")


@router.get("/pending", response_model=List[BookingResponse])
def get_pending_bookings(db: Session = Depends(get_db)):
    try:
        return (
            db.query(Booking)
            .filter(Booking.booking_status == BookingStatus.pending)
            .order_by(Booking.created_at.desc())
            .all()
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch pending bookings: {str(e)}")


@router.put("/{booking_id}/accept")
def accept_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_optional_current_user),
):
    try:
        booking = db.query(Booking).filter(Booking.id == booking_id).first()
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")

        booking.booking_status = BookingStatus.accepted
        if current_user and getattr(current_user, "role", None) == "worker":
            booking.worker_id = current_user.id
        db.commit()
        db.refresh(booking)

        return {"message": "Booking accepted successfully", "booking_id": booking.id}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to accept booking: {str(e)}")


@router.put("/{booking_id}/reject")
def reject_booking(booking_id: int, db: Session = Depends(get_db)):
    try:
        booking = db.query(Booking).filter(Booking.id == booking_id).first()
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")

        booking.booking_status = BookingStatus.rejected
        db.commit()

        return {"message": "Booking rejected successfully", "booking_id": booking.id}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to reject booking: {str(e)}")


@router.put("/{booking_id}/complete")
def complete_booking(booking_id: int, db: Session = Depends(get_db)):
    try:
        booking = db.query(Booking).filter(Booking.id == booking_id).first()
        if not booking:
            raise HTTPException(status_code=404, detail="Booking not found")

        booking.booking_status = BookingStatus.completed
        booking.payment_status = PaymentStatus.paid
        db.commit()

        return {"message": "Booking completed successfully", "booking_id": booking.id}
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to complete booking: {str(e)}")

from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.models.booking_model import Booking, BookingStatus, PaymentStatus
from app.schemas.booking_schema import BookingCreate, BookingFeedbackCreate, BookingResponse
from app.services.ml_service import compute_booking_priority
from app.utils.dependencies import require_role

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.post("", status_code=status.HTTP_201_CREATED)
def create_booking(
    booking_data: BookingCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["customer"])),
):
    try:
        delivery_type = booking_data.delivery_type or "Instant"
        priority_score = compute_booking_priority(
            ward_name=booking_data.ward_name,
            delivery_type=delivery_type,
        )

        new_booking = Booking(
            customer_id=current_user.id,
            customer_name=booking_data.customer_name or current_user.user,
            mobile_number=booking_data.mobile_number or current_user.mobile,
            detailed_address=booking_data.detailed_address,
            delivery_lat=booking_data.delivery_lat,
            delivery_lng=booking_data.delivery_lng,
            ward_name=booking_data.ward_name,
            water_capacity=booking_data.water_capacity,
            delivery_type=delivery_type,
            special_instructions=booking_data.special_instructions,
            payment_amount=booking_data.payment_amount,
            payment_status=PaymentStatus.pending,
            booking_status=BookingStatus.pending,
            priority_score=priority_score,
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


@router.get("/my", response_model=List[BookingResponse])
def get_my_bookings(
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["customer"])),
):
    return (
        db.query(Booking)
        .filter(Booking.customer_id == current_user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )


@router.get("/pending", response_model=List[BookingResponse])
def get_pending_bookings(
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["worker", "official"])),
):
    return (
        db.query(Booking)
        .filter(Booking.booking_status == BookingStatus.pending)
        .order_by(Booking.priority_score.desc(), Booking.created_at.asc())
        .all()
    )


@router.get("/assigned", response_model=List[BookingResponse])
def get_assigned_bookings(
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["worker"])),
):
    return (
        db.query(Booking)
        .filter(
            Booking.worker_id == current_user.id,
            Booking.booking_status == BookingStatus.accepted,
        )
        .order_by(Booking.priority_score.desc(), Booking.accepted_at.asc())
        .all()
    )


@router.get("/worker-history")
def get_worker_history(
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["worker"])),
):
    bookings = (
        db.query(Booking)
        .filter(Booking.worker_id == current_user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )
    completed = [b for b in bookings if b.booking_status == BookingStatus.completed]
    today_date = datetime.now(timezone.utc).date()
    today_earnings = sum(
        b.payment_amount
        for b in completed
        if b.completed_at and b.completed_at.astimezone(timezone.utc).date() == today_date
    )
    total_earnings = sum(b.payment_amount for b in completed)

    return {
        "bookings": [BookingResponse.model_validate(b) for b in bookings],
        "completed_count": len(completed),
        "total_earnings": round(total_earnings, 2),
        "today_earnings": round(today_earnings, 2),
    }


@router.get("", response_model=List[BookingResponse])
def get_all_bookings(
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    return db.query(Booking).order_by(Booking.created_at.desc()).all()


@router.put("/{booking_id}/accept")
def accept_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["worker"])),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).with_for_update().first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.booking_status != BookingStatus.pending or booking.worker_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Booking is already {booking.booking_status.value}",
        )

    booking.booking_status = BookingStatus.accepted
    booking.worker_id = current_user.id
    booking.accepted_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(booking)

    return {
        "message": "Booking accepted successfully",
        "booking_id": booking.id,
        "booking": BookingResponse.model_validate(booking),
    }


@router.put("/{booking_id}/reject")
def reject_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["worker", "official"])),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.booking_status != BookingStatus.pending:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only pending bookings can be rejected (current: {booking.booking_status.value})",
        )

    booking.booking_status = BookingStatus.rejected
    db.commit()
    return {"message": "Booking rejected successfully", "booking_id": booking.id}


@router.put("/{booking_id}/complete")
def complete_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["worker"])),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.worker_id != current_user.id:
        raise HTTPException(status_code=403, detail="You are not assigned to this booking")
    if booking.booking_status != BookingStatus.accepted:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only accepted bookings can be completed (current: {booking.booking_status.value})",
        )

    booking.booking_status = BookingStatus.completed
    booking.completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(booking)
    return {
        "message": "Booking completed successfully",
        "booking_id": booking.id,
        "booking": BookingResponse.model_validate(booking),
    }


@router.post("/{booking_id}/feedback")
def submit_booking_feedback(
    booking_id: int,
    payload: BookingFeedbackCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["customer"])),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only rate your own bookings")
    if booking.booking_status != BookingStatus.completed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Feedback can only be submitted for completed deliveries",
        )

    booking.feedback_rating = payload.rating
    booking.feedback_comment = payload.comment
    db.commit()
    db.refresh(booking)
    return {
        "message": "Feedback submitted successfully",
        "booking": BookingResponse.model_validate(booking),
    }

from collections import defaultdict
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.models.booking_model import Booking, BookingStatus
from app.models.customer_model import Customer
from app.models.worker_model import Worker
from app.schemas.official_schema import OfficialResponse
from app.controllers.official_controller import OfficialController
from app.services.ml_service import get_heatmap_data
from app.utils.dependencies import require_role

router = APIRouter(
    prefix="/api/officials",
    tags=["officials"],
)


class UserStatusUpdate(BaseModel):
    is_active: bool


class AssignWorkerRequest(BaseModel):
    worker_id: int


@router.get("/analytics")
def get_official_analytics(
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    bookings = db.query(Booking).order_by(Booking.created_at.asc()).all()
    customers = db.query(Customer).all()
    workers = db.query(Worker).all()

    pending_count = sum(1 for b in bookings if b.booking_status == BookingStatus.pending)
    accepted_count = sum(1 for b in bookings if b.booking_status == BookingStatus.accepted)
    completed_count = sum(1 for b in bookings if b.booking_status == BookingStatus.completed)
    rejected_count = sum(1 for b in bookings if b.booking_status == BookingStatus.rejected)

    delivery_durations = [
        (b.completed_at - b.accepted_at).total_seconds() / 60.0
        for b in bookings
        if b.booking_status == BookingStatus.completed and b.completed_at and b.accepted_at
    ]
    avg_delivery_minutes = (
        round(sum(delivery_durations) / len(delivery_durations), 1)
        if delivery_durations
        else None
    )

    daily_map = defaultdict(lambda: {"demand_liters": 0, "supply_liters": 0, "bookings": 0})
    for b in bookings:
        day_label = b.created_at.strftime("%d %b") if b.created_at else "Today"
        daily_map[day_label]["demand_liters"] += b.water_capacity
        daily_map[day_label]["bookings"] += 1
        if b.booking_status in (BookingStatus.accepted, BookingStatus.completed):
            daily_map[day_label]["supply_liters"] += b.water_capacity

    daily_trend = [
        {"day": day, "demand": vals["demand_liters"], "supply": vals["supply_liters"], "bookings": vals["bookings"]}
        for day, vals in daily_map.items()
    ]

    heatmap = get_heatmap_data()
    high_risk_wards = heatmap["summary"]["high_risk_count"]

    return {
        "total_bookings": len(bookings),
        "pending_bookings": pending_count,
        "accepted_bookings": accepted_count,
        "completed_bookings": completed_count,
        "rejected_bookings": rejected_count,
        "total_customers": len(customers),
        "total_workers": len(workers),
        "active_workers": sum(1 for w in workers if w.is_active),
        "available_workers": sum(1 for w in workers if w.is_active and w.is_available),
        "avg_delivery_minutes": avg_delivery_minutes,
        "crisis_zones_count": high_risk_wards,
        "daily_trend": daily_trend,
        "reservoir_data_status": "unavailable",
    }


@router.patch("/users/{role}/{user_id}/status")
def update_user_status(
    role: str,
    user_id: int,
    payload: UserStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    if role == "customer":
        target = db.query(Customer).filter(Customer.id == user_id).first()
    elif role == "worker":
        target = db.query(Worker).filter(Worker.id == user_id).first()
    else:
        raise HTTPException(status_code=400, detail="Role must be 'customer' or 'worker'")

    if not target:
        raise HTTPException(status_code=404, detail=f"{role.capitalize()} not found")

    target.is_active = payload.is_active
    db.commit()
    db.refresh(target)
    return {"message": f"{role.capitalize()} status updated", "id": target.id, "is_active": target.is_active}


@router.post("/bookings/{booking_id}/assign")
def assign_booking_to_worker(
    booking_id: int,
    payload: AssignWorkerRequest,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.booking_status != BookingStatus.pending or booking.worker_id is not None:
        raise HTTPException(status_code=409, detail="Booking is not pending or already assigned")

    worker = db.query(Worker).filter(Worker.id == payload.worker_id, Worker.is_active == True).first()  # noqa: E712
    if not worker:
        raise HTTPException(status_code=404, detail="Active worker not found")

    booking.worker_id = worker.id
    booking.booking_status = BookingStatus.accepted
    booking.accepted_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": "Booking assigned to worker", "booking_id": booking.id, "worker_id": worker.id}


@router.get("/", response_model=List[OfficialResponse])
def read_officials(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    return OfficialController.get_officials(db, skip=skip, limit=limit)


@router.get("/me", response_model=OfficialResponse)
def read_current_official(current_user=Depends(require_role(["official"]))):
    return current_user


@router.get("/{official_id}", response_model=OfficialResponse)
def read_official(
    official_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    return OfficialController.get_official(db, official_id=official_id)


@router.delete("/{official_id}")
def delete_official(
    official_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    return OfficialController.delete_official(db, official_id=official_id)

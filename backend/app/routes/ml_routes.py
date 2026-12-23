from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.models.booking_model import Booking, BookingStatus
from app.schemas.booking_schema import BookingResponse
from app.services.ml_service import (
    get_all_ward_names,
    get_heatmap_data,
    get_priority_wards,
    optimize_route,
    predict_water_risk,
)

router = APIRouter()


class PredictionInput(BaseModel):
    ward_name: Optional[str] = None
    subdivision: Optional[str] = None
    service_station: Optional[str] = None
    days_supply: Optional[str] = None
    timing_length: Optional[float] = None

    model_config = {
        "json_schema_extra": {
            "examples": [
                {"ward_name": "Yelahanka Satellite town"},
                {
                    "ward_name": "Jakkur",
                    "subdivision": "C-1",
                    "service_station": "CHIKKALALBAGH 1 & 2",
                    "days_supply": "Daily",
                    "timing_length": 2.5,
                },
            ]
        }
    }


class RoutePoint(BaseModel):
    id: Optional[int] = None
    lat: float
    lng: float
    label: Optional[str] = None


class RouteOptimizeRequest(BaseModel):
    origin: RoutePoint
    stops: List[RoutePoint]


@router.post("/high-risk-areas", summary="Predict water crisis risk for an area")
def predict(data: PredictionInput):
    if not data.ward_name and not data.subdivision:
        return {"error": "Provide at least 'ward_name' or 'subdivision' to predict."}
    return predict_water_risk(data.model_dump())


@router.get("/wards", summary="List all available ward names")
def list_wards(search: Optional[str] = Query(default=None, description="Filter by partial name")):
    all_wards = get_all_ward_names()
    if search:
        all_wards = [w for w in all_wards if search.lower() in w.lower()]
    return {"wards": all_wards, "count": len(all_wards)}


@router.get("/heatmap", summary="Get ML-predicted crisis risk for all Bengaluru wards")
def get_crisis_heatmap(subdivision: Optional[str] = Query(default=None)):
    return get_heatmap_data(subdivision=subdivision)


@router.get("/priority-allocation", summary="Get priority-ranked wards and pending bookings")
def get_priority_allocation(
    limit: int = Query(default=15, ge=1, le=50),
    db: Session = Depends(get_db),
):
    pending = (
        db.query(Booking)
        .filter(Booking.booking_status == BookingStatus.pending)
        .order_by(Booking.priority_score.desc(), Booking.created_at.asc())
        .all()
    )
    return {
        "priority_wards": get_priority_wards(limit=limit),
        "priority_bookings": [BookingResponse.model_validate(b) for b in pending],
    }


@router.post("/optimize-route", summary="Optimize tanker delivery stop order")
def optimize_delivery_route(payload: RouteOptimizeRequest):
    return optimize_route(
        origin=payload.origin.model_dump(),
        stops=[s.model_dump() for s in payload.stops],
    )

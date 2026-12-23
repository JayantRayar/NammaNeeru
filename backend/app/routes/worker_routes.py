from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.models.worker_model import Worker
from app.schemas.worker_schema import (
    WorkerResponse,
    WorkerPublicResponse,
    WorkerAvailabilityUpdate,
    WorkerLocationUpdate,
)
from app.controllers.worker_controller import WorkerController
from app.utils.dependencies import require_role

router = APIRouter(
    prefix="/api/workers",
    tags=["workers"],
)


@router.get("/available", response_model=List[WorkerPublicResponse])
def read_available_workers(db: Session = Depends(get_db)):
    return (
        db.query(Worker)
        .filter(Worker.is_active == True, Worker.is_available == True)  # noqa: E712
        .all()
    )


@router.get("/", response_model=List[WorkerResponse])
def read_workers(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    return WorkerController.get_workers(db, skip=skip, limit=limit)


@router.get("/me", response_model=WorkerResponse)
def read_current_worker(current_user=Depends(require_role(["worker"]))):
    return current_user


@router.put("/me/availability", response_model=WorkerResponse)
def update_worker_availability(
    payload: WorkerAvailabilityUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["worker"])),
):
    worker = db.query(Worker).filter(Worker.id == current_user.id).first()
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")
    worker.is_available = payload.is_available
    db.commit()
    db.refresh(worker)
    return worker


@router.put("/me/location", response_model=WorkerResponse)
def update_worker_location(
    payload: WorkerLocationUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["worker"])),
):
    worker = db.query(Worker).filter(Worker.id == current_user.id).first()
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")
    worker.current_lat = payload.lat
    worker.current_lng = payload.lng
    db.commit()
    db.refresh(worker)
    return worker


@router.get("/{worker_id}", response_model=WorkerResponse)
def read_worker(
    worker_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official", "worker"])),
):
    if current_user.role == "worker" and current_user.id != worker_id:
        raise HTTPException(status_code=403, detail="Operation not permitted")
    return WorkerController.get_worker(db, worker_id=worker_id)


@router.delete("/{worker_id}")
def delete_worker(
    worker_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(require_role(["official"])),
):
    return WorkerController.delete_worker(db, worker_id=worker_id)

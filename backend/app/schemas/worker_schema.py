from datetime import datetime
from typing import Optional
from fastapi import Form, UploadFile, File
from pydantic import BaseModel


class WorkerBase(BaseModel):
    user: str
    mobile: str
    aadhaar: str
    vehicle: Optional[str] = None
    dl: Optional[str] = None


class WorkerRegisterForm:
    def __init__(
        self,
        user: str = Form(...),
        mobile: str = Form(...),
        aadhaar: str = Form(...),
        password: str = Form(...),
        vehicle: Optional[str] = Form(None),
        dl: Optional[str] = Form(None),
        dl_image: UploadFile = File(None),
    ):
        self.user = user
        self.mobile = mobile
        self.aadhaar = aadhaar
        self.password = password
        self.vehicle = vehicle
        self.dl = dl
        self.dl_image = dl_image


class WorkerLogin(BaseModel):
    mobile: str
    password: str


class WorkerResponse(WorkerBase):
    id: int
    dl_image: Optional[str] = None
    role: str = "worker"
    is_active: bool
    is_available: bool = True
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None
    capacity_liters: int = 2000
    rating: float = 4.8
    created_at: datetime

    class Config:
        from_attributes = True


class WorkerPublicResponse(BaseModel):
    id: int
    user: str
    vehicle: Optional[str] = None
    is_available: bool = True
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None
    capacity_liters: int = 2000
    rating: float = 4.8

    class Config:
        from_attributes = True


class WorkerAvailabilityUpdate(BaseModel):
    is_available: bool


class WorkerLocationUpdate(BaseModel):
    lat: float
    lng: float

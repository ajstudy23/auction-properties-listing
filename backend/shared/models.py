"""
Pydantic v2 models for all entities.
Used for request validation, response serialisation, and DynamoDB item mapping.
"""
from __future__ import annotations

from datetime import datetime, date
from typing import Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from shared.constants import (
    PropertyStatus, PropertyType, AssetSubType, AuctionMode,
    EnquiryStatus, SubmissionStatus, Role,
)


# ── Base ───────────────────────────────────────────────────────────────────────

class BaseEntity(BaseModel):
    model_config = {"use_enum_values": True, "populate_by_name": True}


# ── Property ───────────────────────────────────────────────────────────────────

class PropertyDocument(BaseEntity):
    key: str                  # S3 object key, e.g. documents/prop123/notice.pdf
    name: str                 # Display name, e.g. "Auction Notice"
    doc_type: str             # "auction_notice" | "possession_cert" | "other"
    uploaded_at: str          # ISO datetime


class PropertyBase(BaseEntity):
    title: str                        = Field(min_length=5, max_length=300)
    description: Optional[str]        = None
    property_type: PropertyType
    sub_type: Optional[AssetSubType]  = None
    bank_name: str                    = Field(min_length=2, max_length=200)
    bank_slug: str                    # slugified bank_name, e.g. "state-bank-of-india"
    branch_name: Optional[str]        = None
    branch_address: Optional[str]     = None
    contact_person: Optional[str]     = None
    contact_phone: Optional[str]      = None
    drt_case_ref: Optional[str]       = None
    address: str
    pincode: str                      = Field(pattern=r"^\d{6}$")
    city: str
    city_slug: str
    state: str
    state_code: str                   = Field(min_length=2, max_length=3)
    latitude: Optional[float]         = None
    longitude: Optional[float]        = None
    reserve_price: int                = Field(gt=0)
    emd_amount: Optional[int]         = Field(default=None, gt=0)
    market_price: Optional[int]       = Field(default=None, gt=0)            # estimated open-market value (INR)
    expected_monthly_rent: Optional[int] = Field(default=None, gt=0)         # INR per month
    auction_date: date
    auction_time: Optional[str]       = None
    auction_mode: AuctionMode
    auction_platform_url: Optional[str] = None
    area_sqft: Optional[float]        = Field(default=None, gt=0)
    floor: Optional[int]              = None
    property_age_years: Optional[int] = None
    possession_status: Optional[str]  = None  # "vacant" | "occupied"


class PropertyCreate(PropertyBase):
    pass


class PropertyUpdate(BaseEntity):
    """All fields optional — PATCH semantics."""
    title: Optional[str]              = None
    description: Optional[str]        = None
    property_type: Optional[PropertyType] = None
    sub_type: Optional[AssetSubType]  = None
    reserve_price: Optional[int]      = None
    emd_amount: Optional[int]         = None
    market_price: Optional[int]       = None
    expected_monthly_rent: Optional[int] = None
    auction_date: Optional[date]      = None
    auction_time: Optional[str]       = None
    auction_mode: Optional[AuctionMode] = None
    auction_platform_url: Optional[str] = None
    area_sqft: Optional[float]        = None
    floor: Optional[int]              = None
    possession_status: Optional[str]  = None
    contact_person: Optional[str]     = None
    contact_phone: Optional[str]      = None
    bank_name: Optional[str]          = None
    branch_name: Optional[str]        = None
    branch_address: Optional[str]     = None


class PropertyStatusUpdate(BaseEntity):
    status: PropertyStatus


class Property(PropertyBase):
    property_id: str
    status: PropertyStatus = PropertyStatus.DRAFT
    images: list[str]      = Field(default_factory=list)  # CloudFront URLs
    videos: list[str]      = Field(default_factory=list)  # CloudFront URLs
    documents: list[PropertyDocument] = Field(default_factory=list)
    submitted_by_broker_id: Optional[str] = None
    created_by_admin_id: Optional[str]    = None
    view_count: int        = 0
    created_at: str
    updated_at: str


# ── User ───────────────────────────────────────────────────────────────────────

class UserProfile(BaseEntity):
    user_id: str
    email: str
    phone: Optional[str]  = None
    full_name: Optional[str] = None
    role: Role            = Role.RETAIL_BUYER
    city: Optional[str]   = None
    state: Optional[str]  = None
    is_active: bool        = True
    created_at: str


class UserProfileUpdate(BaseEntity):
    full_name: Optional[str] = None
    phone: Optional[str]     = None
    city: Optional[str]      = None
    state: Optional[str]     = None


# ── Enquiry ────────────────────────────────────────────────────────────────────

class EnquiryCreate(BaseEntity):
    property_id: str
    message: str = Field(min_length=10, max_length=2000)


class Enquiry(BaseEntity):
    enquiry_id: str
    user_id: str
    property_id: str
    message: str
    status: EnquiryStatus = EnquiryStatus.NEW
    admin_notes: Optional[str] = None
    created_at: str
    updated_at: str


class EnquiryStatusUpdate(BaseEntity):
    status: EnquiryStatus
    admin_notes: Optional[str] = None


# ── Broker Submission ──────────────────────────────────────────────────────────

class SubmissionCreate(PropertyBase):
    """Brokers submit the same fields as a property."""
    pass


class SubmissionReview(BaseEntity):
    action: str           # "approve" | "reject"
    admin_notes: Optional[str] = None

    @field_validator("action")
    @classmethod
    def validate_action(cls, v: str) -> str:
        if v not in ("approve", "reject"):
            raise ValueError("action must be 'approve' or 'reject'")
        return v


class Submission(BaseEntity):
    submission_id: str
    broker_id: str
    raw_property_data: dict
    status: SubmissionStatus = SubmissionStatus.PENDING
    admin_notes: Optional[str]  = None
    linked_property_id: Optional[str] = None
    created_at: str
    updated_at: str


# ── Saved Property ─────────────────────────────────────────────────────────────

class SavePropertyRequest(BaseEntity):
    property_id: str


class SavedProperty(BaseEntity):
    property_id: str
    saved_at: str


# ── Search Alert ───────────────────────────────────────────────────────────────

class AlertFilters(BaseEntity):
    state_code: Optional[str]        = None
    city_slug: Optional[str]         = None
    property_type: Optional[PropertyType] = None
    max_price: Optional[int]         = None
    min_price: Optional[int]         = None
    bank_slug: Optional[str]         = None
    auction_mode: Optional[AuctionMode] = None


class AlertCreate(BaseEntity):
    name: str                         = Field(min_length=1, max_length=100)
    filters: AlertFilters
    is_active: bool                   = True
    frequency: str                    = "instant"  # "instant" | "daily" | "weekly"

    @field_validator("frequency")
    @classmethod
    def validate_frequency(cls, v: str) -> str:
        if v not in ("instant", "daily", "weekly"):
            raise ValueError("frequency must be instant, daily, or weekly")
        return v


class Alert(AlertCreate):
    alert_id: str
    user_id: str
    created_at: str
    updated_at: str


# ── Feature Flag ───────────────────────────────────────────────────────────────

class FeatureFlagUpdate(BaseEntity):
    is_enabled: bool


class FeatureFlagItem(BaseEntity):
    flag_name: str
    is_enabled: bool
    description: Optional[str] = None
    updated_by: Optional[str]  = None
    updated_at: Optional[str]  = None


# ── Presigned URL ──────────────────────────────────────────────────────────────

class PresignedUploadResponse(BaseEntity):
    upload_url: str      # PUT to this URL
    object_key: str      # S3 key — use to confirm upload
    expires_in: int      # seconds


class PresignedDownloadResponse(BaseEntity):
    download_url: str    # GET from this URL
    object_key: str
    name: str
    doc_type: str
    expires_in: int

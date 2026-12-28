"""Citizen profile API routes backed by SQLAlchemy."""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user
from app.database.connection import get_db
from app.models import User, UserProfile
from app.schemas.user import UserProfileCreate, UserProfileResponse

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=UserProfileResponse, response_model_exclude_none=True)
@router.get(
    "/",
    response_model=UserProfileResponse,
    response_model_exclude_none=True,
    include_in_schema=False,
)
def get_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    profile = db.execute(
        select(UserProfile).where(UserProfile.user_id == current_user.id)
    ).scalar_one_or_none()
    if profile is None:
        return UserProfileResponse()
    return profile


@router.post("", response_model=UserProfileResponse, response_model_exclude_none=True)
@router.post(
    "/",
    response_model=UserProfileResponse,
    response_model_exclude_none=True,
    include_in_schema=False,
)
def update_profile(
    profile_data: UserProfileCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    profile = db.execute(
        select(UserProfile).where(UserProfile.user_id == current_user.id)
    ).scalar_one_or_none()
    if profile is None:
        profile = UserProfile(
            user_id=current_user.id,
            **profile_data.model_dump(exclude_unset=True),
        )
        db.add(profile)
    else:
        for key, value in profile_data.model_dump(exclude_unset=True).items():
            setattr(profile, key, value)

    db.commit()
    db.refresh(profile)
    return profile

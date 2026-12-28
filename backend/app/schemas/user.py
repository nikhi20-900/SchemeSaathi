"""User and profile Pydantic schemas."""

from typing import Optional, Union

from pydantic import BaseModel, ConfigDict


class UserProfileBase(BaseModel):
    name: Optional[str] = None
    age: Optional[int] = None
    state: Optional[str] = None
    district: Optional[str] = None
    education: Optional[str] = None
    course: Optional[str] = None
    annual_income: Optional[float] = None
    student_status: Optional[bool] = None
    category: Optional[str] = None


class UserProfileCreate(UserProfileBase):
    pass


class UserProfileResponse(UserProfileBase):
    id: Optional[Union[int, str]] = None

    model_config = ConfigDict(from_attributes=True)

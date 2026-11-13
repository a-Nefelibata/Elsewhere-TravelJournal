from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Input(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True, allow_inf_nan=False)


class DateRange(Input):
    start_date: date
    end_date: date

    @model_validator(mode='after')
    def date_order(self):
        if self.end_date < self.start_date:
            raise ValueError('结束日期不能早于开始日期')
        return self


class TripInput(DateRange):
    name: str = Field(min_length=1, max_length=200)
    memory: str | None = Field(default=None, max_length=500)
    cover_media_id: int | None = Field(default=None, gt=0)


class CityInput(Input):
    name: str = Field(min_length=1, max_length=160)
    country_code: str = Field(min_length=2, max_length=2)
    region: str | None = Field(default=None, max_length=160)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

    @field_validator('country_code')
    @classmethod
    def uppercase_country(cls, value):
        return value.upper()


class StayInput(DateRange):
    city_id: int = Field(gt=0)
    status: Literal['pending', 'visited'] | None = None
    include_in_footprint: bool = True
    color: Literal['pink', 'purple', 'blue', 'yellow', 'green', 'orange'] = 'pink'

from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import String, and_, cast, func, or_, select
from sqlalchemy.orm import Session

from app.models import City, Country, Media, Stay, Trip
from app.schemas import CityInput, StayInput, TripInput

router = APIRouter(prefix='/api')


def get_session(request: Request):
    with Session(request.app.state.engine) as session:
        try:
            yield session
        except Exception:
            session.rollback()
            raise


def valid_footprint():
    return and_(Stay.status == 'visited', Stay.include_in_footprint.is_(True))


def required(session: Session, model, identifier):
    record = session.get(model, identifier)
    if record is None:
        raise HTTPException(404, '记录不存在或已删除')
    return record


def city_output(city: City, country: Country):
    return {
        'id': city.id, 'name': city.name, 'aliases': city.aliases, 'region': city.region,
        'country_code': city.country_code, 'country_name': country.name,
        'continent': country.continent, 'latitude': city.latitude, 'longitude': city.longitude,
    }


def trip_output(trip: Trip, session: Session, city_names: list[str] | None = None):
    names = city_names
    if names is None:
        arrivals = session.execute(select(City.id, City.name).join(Stay).where(Stay.trip_id == trip.id)
                                   .order_by(Stay.start_date, Stay.end_date, Stay.id))
        names = []
        previous_city_id = None
        for city_id, name in arrivals:
            if city_id != previous_city_id:
                names.append(name)
            previous_city_id = city_id
    return {field: getattr(trip, field) for field in ('id', 'name', 'start_date', 'end_date', 'memory', 'cover_media_id', 'created_at', 'updated_at')} | {
        'city_names': names, 'cover_url': f'/media/{trip.cover_media_id}' if trip.cover_media_id is not None else None,
    }


def validate_trip_cover(payload: TripInput, session: Session):
    if payload.cover_media_id is not None and session.get(Media, payload.cover_media_id) is None:
        raise HTTPException(422, '封面图片不存在，请重新上传后保存')


def stay_output(stay: Stay, session: Session):
    city = required(session, City, stay.city_id)
    country = required(session, Country, city.country_code)
    return {field: getattr(stay, field) for field in ('id', 'trip_id', 'city_id', 'start_date', 'end_date', 'status', 'include_in_footprint', 'color')} | {
        'city': city_output(city, country),
        'footprint_active': stay.status == 'visited' and stay.include_in_footprint,
    }


def page(items, total, offset, limit):
    return {'items': items, 'total': total, 'offset': offset, 'limit': limit}


@router.get('/config', tags=['config'])
def app_config(request: Request):
    timezone = request.app.state.settings.app_timezone
    return {'timezone': timezone, 'today': datetime.now(ZoneInfo(timezone)).date().isoformat()}


@router.get('/countries', tags=['geography'])
def countries(session: Session = Depends(get_session)):
    return [{'code': country.code, 'name': country.name, 'continent': country.continent}
            for country in session.scalars(select(Country).order_by(Country.name))]


@router.get('/cities', tags=['geography'])
def cities(q: str = Query('', max_length=160), country_code: str | None = Query(None, min_length=2, max_length=2),
           footprint_only: bool = False, offset: int = Query(0, ge=0), limit: int = Query(30, ge=1, le=100),
           session: Session = Depends(get_session)):
    conditions = []
    if q.strip():
        pattern = '%' + q.strip().replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
        conditions.append(or_(City.name.ilike(pattern, escape='\\'), cast(City.aliases, String).ilike(pattern, escape='\\')))
    if country_code:
        conditions.append(City.country_code == country_code.upper())
    if footprint_only:
        conditions.append(select(Stay.id).where(Stay.city_id == City.id, valid_footprint()).exists())
    total = session.scalar(select(func.count()).select_from(City).where(*conditions))
    rows = session.execute(select(City, Country).join(Country).where(*conditions).order_by(City.name, City.id).offset(offset).limit(limit)).all()
    return page([city_output(city, country) for city, country in rows], total, offset, limit)


@router.post('/cities', status_code=201, tags=['geography'])
def create_city(payload: CityInput, session: Session = Depends(get_session)):
    country = session.get(Country, payload.country_code)
    if country is None:
        raise HTTPException(422, '请选择目录中的国家或地区')
    city = City(**payload.model_dump())
    session.add(city)
    session.commit()
    session.refresh(city)
    return city_output(city, country)


@router.get('/trips', tags=['trips'])
def trips(offset: int = Query(0, ge=0), limit: int = Query(12, ge=1, le=100), session: Session = Depends(get_session)):
    total = session.scalar(select(func.count()).select_from(Trip))
    records = session.scalars(select(Trip).order_by(Trip.start_date.desc(), Trip.id.desc()).offset(offset).limit(limit)).all()
    return page([trip_output(trip, session) for trip in records], total, offset, limit)


@router.post('/trips', status_code=201, tags=['trips'])
def create_trip(payload: TripInput, session: Session = Depends(get_session)):
    validate_trip_cover(payload, session)
    trip = Trip(**payload.model_dump())
    session.add(trip)
    session.commit()
    session.refresh(trip)
    return trip_output(trip, session)


@router.get('/trips/{trip_id}', tags=['trips'])
def get_trip(trip_id: int, session: Session = Depends(get_session)):
    return trip_output(required(session, Trip, trip_id), session)


@router.put('/trips/{trip_id}', tags=['trips'])
def update_trip(trip_id: int, payload: TripInput, session: Session = Depends(get_session)):
    trip = required(session, Trip, trip_id)
    validate_trip_cover(payload, session)
    excluded = {'cover_media_id'} if 'cover_media_id' not in payload.model_fields_set else set()
    for field, value in payload.model_dump(exclude=excluded).items():
        setattr(trip, field, value)
    session.commit()
    session.refresh(trip)
    return trip_output(trip, session)


@router.delete('/trips/{trip_id}', status_code=204, tags=['trips'])
def delete_trip(trip_id: int, session: Session = Depends(get_session)):
    session.delete(required(session, Trip, trip_id))
    session.commit()
    return Response(status_code=204)


@router.get('/trips/{trip_id}/stays', tags=['stays'])
def stays(trip_id: int, offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100), session: Session = Depends(get_session)):
    required(session, Trip, trip_id)
    total = session.scalar(select(func.count()).select_from(Stay).where(Stay.trip_id == trip_id))
    records = session.scalars(select(Stay).where(Stay.trip_id == trip_id).order_by(Stay.start_date, Stay.end_date, Stay.id).offset(offset).limit(limit)).all()
    return page([stay_output(stay, session) for stay in records], total, offset, limit)


def stay_values(payload: StayInput, request: Request, existing: Stay | None = None):
    values = payload.model_dump()
    if existing is not None and 'color' not in payload.model_fields_set:
        values['color'] = existing.color
    if values['status'] is None:
        today = datetime.now(ZoneInfo(request.app.state.settings.app_timezone)).date()
        values['status'] = existing.status if existing else ('pending' if payload.start_date > today else 'visited')
    return values


@router.post('/trips/{trip_id}/stays', status_code=201, tags=['stays'])
def create_stay(trip_id: int, payload: StayInput, request: Request, session: Session = Depends(get_session)):
    required(session, Trip, trip_id)
    required(session, City, payload.city_id)
    stay = Stay(trip_id=trip_id, **stay_values(payload, request))
    session.add(stay)
    session.commit()
    session.refresh(stay)
    return stay_output(stay, session)


@router.put('/stays/{stay_id}', tags=['stays'])
def update_stay(stay_id: int, payload: StayInput, request: Request, session: Session = Depends(get_session)):
    stay = required(session, Stay, stay_id)
    required(session, City, payload.city_id)
    for field, value in stay_values(payload, request, stay).items():
        setattr(stay, field, value)
    session.commit()
    session.refresh(stay)
    return stay_output(stay, session)


@router.delete('/stays/{stay_id}', status_code=204, tags=['stays'])
def delete_stay(stay_id: int, session: Session = Depends(get_session)):
    session.delete(required(session, Stay, stay_id))
    session.commit()
    return Response(status_code=204)

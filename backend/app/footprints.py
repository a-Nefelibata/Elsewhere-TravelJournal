"""Read-only footprint projections from explicitly included, visited stays."""
from collections import defaultdict

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import City, Country, Diary, DiaryStay, Stay, Trip
from app.routes import city_output, get_session, required, stay_output, trip_output, valid_footprint

router = APIRouter(prefix='/api/footprints', tags=['footprints'])


def valid_rows(session: Session, *conditions):
    return session.execute(select(Stay, City, Country).select_from(Stay).join(City, Stay.city_id == City.id)
                           .join(Country, City.country_code == Country.code).where(
        valid_footprint(), *conditions,
    ).order_by(Stay.start_date.desc(), Stay.end_date.desc(), Stay.id.desc())).all()


def stay_statistics(stays):
    """Count inclusive date unions by merging intervals, never enumerating days."""
    intervals = sorted((stay.start_date.toordinal(), stay.end_date.toordinal()) for stay in stays)
    total = 0
    start = end = None
    for next_start, next_end in intervals:
        if start is None:
            start, end = next_start, next_end
        elif next_start <= end + 1:
            end = max(end, next_end)
        else:
            total += end - start + 1
            start, end = next_start, next_end
    if start is not None:
        total += end - start + 1
    return {'stay_days': total, 'visit_count': len(stays), 'trip_count': len({stay.trip_id for stay in stays})}


def country_summary(country: Country, cities, stays):
    return {'code': country.code, 'name': country.name, 'continent': country.continent,
            'city_count': len(cities), 'cities': cities} | stay_statistics(stays)


def summaries(rows):
    city_stays = defaultdict(list)
    country_stays = defaultdict(list)
    directory_cities = {}
    directory_countries = {}
    for stay, city, country in rows:
        city_stays[city.id].append(stay)
        country_stays[country.code].append(stay)
        directory_cities[city.id] = city
        directory_countries[country.code] = country
    cities = [city_output(city, directory_countries[city.country_code]) | stay_statistics(city_stays[city.id])
              for city in sorted(directory_cities.values(), key=lambda city: (city.name, city.id))]
    cities_by_country = defaultdict(list)
    for city in cities:
        cities_by_country[city['country_code']].append(city)
    countries = [country_summary(country, cities_by_country[country.code], country_stays[country.code])
                 for country in sorted(directory_countries.values(), key=lambda country: (country.name, country.code))]
    return cities, countries


def related_trips(session: Session, trip_ids):
    if not trip_ids:
        return []
    records = session.scalars(select(Trip).where(Trip.id.in_(trip_ids)).order_by(Trip.start_date.desc(), Trip.id.desc())).all()
    # Trip route labels include all stays, as on the ordinary trip endpoint.
    # Load those labels once for all related trips rather than once per visit.
    route_names = defaultdict(list)
    previous_ids = {}
    arrivals = session.execute(select(Stay.trip_id, City.id, City.name).join(City).where(
        Stay.trip_id.in_(trip_ids),
    ).order_by(Stay.trip_id, Stay.start_date, Stay.end_date, Stay.id))
    for trip_id, city_id, name in arrivals:
        if previous_ids.get(trip_id) != city_id:
            route_names[trip_id].append(name)
        previous_ids[trip_id] = city_id
    return [trip_output(record, session, city_names=route_names[record.id]) for record in records]


def detail_content(session: Session, rows, *conditions):
    trips = related_trips(session, {stay.trip_id for stay, _, _ in rows})
    trips_by_id = {trip['id']: trip for trip in trips}
    visits = [stay_output(stay, session) | {'trip': trips_by_id[stay.trip_id]} for stay, _, _ in rows]
    # An explicit association to any effective visit is sufficient; DISTINCT
    # prevents a diary linked to several visits from appearing more than once.
    records = session.scalars(select(Diary).join(DiaryStay).join(Stay, DiaryStay.stay_id == Stay.id).join(City).where(
        valid_footprint(), *conditions,
    ).distinct().order_by(Diary.start_date.desc(), Diary.created_at.desc(), Diary.id.desc())).all() if rows else []
    diaries = [{field: getattr(record, field) for field in ('id', 'trip_id', 'title', 'start_date', 'end_date', 'starred')}
               for record in records]
    return {'visits': visits, 'trips': trips, 'diaries': diaries}


@router.get('')
def footprints(session: Session = Depends(get_session)):
    cities, countries = summaries(valid_rows(session))
    trip_count = session.scalar(select(func.count()).select_from(Trip))
    return {'summary': {'country_count': len(countries), 'city_count': len(cities), 'trip_count': trip_count},
            'countries': countries, 'cities': cities}


@router.get('/countries/{code}')
def country_footprint(code: str, session: Session = Depends(get_session)):
    country = required(session, Country, code.upper())
    conditions = (City.country_code == country.code,)
    rows = valid_rows(session, *conditions)
    cities, countries = summaries(rows)
    summary = countries[0] if countries else country_summary(country, [], [])
    return {'country': summary, 'cities': cities} | detail_content(session, rows, *conditions)


@router.get('/cities/{city_id}')
def city_footprint(city_id: int, session: Session = Depends(get_session)):
    city = required(session, City, city_id)
    country = required(session, Country, city.country_code)
    conditions = (Stay.city_id == city.id,)
    rows = valid_rows(session, *conditions)
    cities, _ = summaries(rows)
    summary = cities[0] if cities else city_output(city, country) | stay_statistics([])
    return {'city': summary} | detail_content(session, rows, *conditions)

"""Read-only chart projections using the same saved facts as footprints and diaries."""
from calendar import monthrange
from collections import defaultdict
from datetime import date, datetime
import re
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.footprints import related_trips, summaries, valid_rows
from app.models import Diary, Trip
from app.routes import city_output, get_session

router = APIRouter(prefix='/api/statistics', tags=['statistics'])


def month_index(value: str) -> int:
    if not re.fullmatch(r'[0-9]{4}-[0-9]{2}', value):
        raise HTTPException(422, '月份格式必须为 YYYY-MM')
    try:
        parsed = date.fromisoformat(value + '-01')
    except ValueError:
        raise HTTPException(422, '月份格式或范围不正确') from None
    return (parsed.year - 1) * 12 + parsed.month - 1


@router.get('')
def statistics(request: Request, start_month: str | None = None, end_month: str | None = None,
               session: Session = Depends(get_session)):
    today = datetime.now(ZoneInfo(request.app.state.settings.app_timezone)).date()
    start_month = f'{today.year:04}-01' if start_month is None else start_month
    end_month = f'{today.year:04}-12' if end_month is None else end_month
    first, last = month_index(start_month), month_index(end_month)
    if last < first or last - first >= 120:
        raise HTTPException(422, '起止月份顺序不正确或范围超过120个月')

    rows = valid_rows(session)
    _, countries = summaries(rows)
    trips = related_trips(session, {stay.trip_id for stay, _, _ in rows})
    continent_trip_ids = defaultdict(set)
    for stay, _, country in rows:
        continent_trip_ids[country.continent].add(stay.trip_id)
    countries_by_continent = defaultdict(list)
    for country in countries:
        countries_by_continent[country['continent']].append(country)
    continents = [
        {'code': code, 'country_count': len(group),
         'percentage': round(len(group) * 100 / len(countries), 2), 'countries': group,
         'trips': [trip for trip in trips if trip['id'] in continent_trip_ids[code]]}
        for code, group in sorted(countries_by_continent.items())
    ]

    months = []
    for index in range(first, last + 1):
        year, month = index // 12 + 1, index % 12 + 1
        month_start = date(year, month, 1)
        month_end = min(date(year, month, monthrange(year, month)[1]), today)
        cities = {}
        trip_ids = set()
        if month_start <= today:
            for stay, city, country in rows:
                if stay.start_date <= month_end and stay.end_date >= month_start:
                    cities[city.id] = city_output(city, country)
                    trip_ids.add(stay.trip_id)
        months.append({
            'month': f'{year:04}-{month:02}', 'city_count': len(cities),
            'cities': sorted(cities.values(), key=lambda city: (city['name'], city['id'])),
            'trips': [trip for trip in trips if trip['id'] in trip_ids],
        })

    counts = {trip_id: (count, words) for trip_id, count, words in session.execute(
        select(Diary.trip_id, func.count(), func.sum(Diary.word_count))
        .where(Diary.has_content.is_(True)).group_by(Diary.trip_id)
    )}
    diaries = [
        {'trip_id': trip.id, 'name': trip.name, 'start_date': trip.start_date, 'end_date': trip.end_date,
         'diary_count': counts.get(trip.id, (0, 0))[0], 'word_count': counts.get(trip.id, (0, 0))[1]}
        for trip in session.scalars(select(Trip).order_by(Trip.start_date.desc(), Trip.id.desc()))
    ]
    return {'today': today, 'start_month': start_month, 'end_month': end_month,
            'continents': continents, 'months': months, 'diaries': diaries}

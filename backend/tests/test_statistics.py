from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import event

from test_diaries import payload
from test_footprints import other_country_city, stay
from test_trips import city, trip


def test_empty_statistics_default_to_current_configured_year(client):
    today = datetime.now(ZoneInfo(client.app.state.settings.app_timezone)).date()
    response = client.get('/api/statistics')
    assert response.status_code == 200
    result = response.json()
    assert result['today'] == today.isoformat()
    assert result['start_month'] == f'{today.year:04}-01'
    assert result['end_month'] == f'{today.year:04}-12'
    assert result['continents'] == result['diaries'] == []
    assert result['months'] == [
        {'month': f'{today.year:04}-{month:02}', 'city_count': 0, 'cities': [], 'trips': []}
        for month in range(1, 13)
    ]


@pytest.mark.parametrize('query', [
    'start_month=2026-1', 'start_month=0000-01', 'start_month=2026-13',
    'end_month=bad', 'start_month=', 'start_month=2026-02&end_month=2026-01',
    'start_month=2000-01&end_month=2010-01',
])
def test_invalid_month_ranges_return_422(client, query):
    response = client.get('/api/statistics?' + query)
    assert response.status_code == 422
    assert response.json()['message']


def test_month_range_accepts_120_months_and_extreme_supported_years(client):
    for query, count in [
        ('start_month=2000-01&end_month=2009-12', 120),
        ('start_month=1950-01&end_month=1950-01', 1),
        ('start_month=2100-12&end_month=2100-12', 1),
    ]:
        response = client.get('/api/statistics?' + query)
        assert response.status_code == 200
        assert len(response.json()['months']) == count


def test_continents_deduplicate_countries_and_ignore_month_filter(client):
    first, second = trip(client), trip(client, '再次出行')
    one, two, abroad = city(client), city(client, '第二城'), other_country_city(client)
    stay(client, first, one, '2025-01-01', '2025-01-02')
    stay(client, second, two, '2025-01-02', '2025-01-03')
    stay(client, second, one, '2025-01-03', '2025-01-03')
    stay(client, second, abroad, '2099-01-01', '2099-01-01')
    result = client.get('/api/statistics?start_month=2020-01&end_month=2020-01').json()
    continents = {row['code']: row for row in result['continents']}
    assert set(continents) == {'AS', 'EU'}
    assert all(row['country_count'] == 1 and row['percentage'] == 50 for row in continents.values())
    assert continents['AS']['countries'][0]['city_count'] == 2
    assert {row['id'] for row in continents['AS']['trips']} == {first['id'], second['id']}
    assert continents['EU']['countries'][0]['code'] == 'ZY'
    assert continents['EU']['trips'][0]['city_names']
    assert result['months'][0]['city_count'] == 0


def test_months_use_stay_overlap_city_ids_and_current_day_cutoff(client, monkeypatch):
    from app import statistics

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 3, 1, 1, tzinfo=ZoneInfo('Asia/Shanghai')).astimezone(tz)

    monkeypatch.setattr(statistics, 'datetime', Clock)
    client.app.state.settings.app_timezone = 'America/Los_Angeles'
    journey, another = trip(client), trip(client, '重复旅程')
    one, same_name, excluded = city(client), city(client), city(client, '不计入')
    stay(client, journey, one, '2025-12-31', '2026-01-02')
    stay(client, journey, one, '2026-01-30', '2026-02-02')
    stay(client, another, one, '2026-02-01', '2026-02-01')
    stay(client, journey, same_name, '2026-02-28', '2026-03-03')
    stay(client, journey, excluded, '2026-01-01', '2026-03-31', status='pending')
    stay(client, journey, excluded, '2026-01-01', '2026-03-31', include_in_footprint=False)
    stay(client, journey, excluded, '2026-03-01', '2026-03-01')
    result = client.get('/api/statistics?start_month=2025-12&end_month=2026-04').json()
    assert result['today'] == '2026-02-28'
    assert [row['city_count'] for row in result['months']] == [1, 1, 2, 0, 0]
    assert {row['id'] for row in result['months'][2]['cities']} == {one['id'], same_name['id']}
    assert {row['id'] for row in result['months'][2]['trips']} == {journey['id'], another['id']}
    assert result['months'][3]['cities'] == result['months'][3]['trips'] == []


def test_diary_comparison_uses_saved_content_and_refreshes_after_changes(client):
    journey, empty = trip(client), trip(client, '没有日记')
    url = f"/api/trips/{journey['id']}/diaries"
    client.post(url, json=payload(title='仅标题', body={'type': 'doc', 'content': [
        {'type': 'paragraph', 'content': [{'type': 'text', 'text': ' \n  '}]}]}))
    text = client.post(url, json=payload(body={'type': 'doc', 'content': [
        {'type': 'paragraph', 'content': [{'type': 'text', 'text': '你好 hello 123！🙂'}]}]})).json()
    card = client.post(url, json=payload(body={'type': 'doc', 'content': [
        {'type': 'placeCard', 'attrs': {'name': '地点', 'mapUrl': 'https://example.com'}}]}))
    assert card.status_code == 201
    comparison = {row['trip_id']: row for row in client.get('/api/statistics').json()['diaries']}
    assert comparison[journey['id']]['diary_count'] == 2
    assert comparison[journey['id']]['word_count'] == 10
    assert comparison[empty['id']]['diary_count'] == comparison[empty['id']]['word_count'] == 0
    assert comparison[journey['id']]['name'] == journey['name']
    assert client.put(f"{url}/{text['id']}", json=payload()).status_code == 200
    assert client.delete(f"{url}/{card.json()['id']}").status_code == 204
    row = next(row for row in client.get('/api/statistics').json()['diaries'] if row['trip_id'] == journey['id'])
    assert row['diary_count'] == row['word_count'] == 0


def test_statistics_queries_are_batched_and_do_not_enumerate_days(client):
    place = city(client)
    for index in range(6):
        journey = trip(client, str(index))
        stay(client, journey, place, '0001-01-01', '9999-12-31')
    statements = []

    def count_queries(connection, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith('SELECT'):
            statements.append(statement)

    engine = client.app.state.engine
    event.listen(engine, 'before_cursor_execute', count_queries)
    try:
        response = client.get('/api/statistics?start_month=2020-01&end_month=2029-12')
    finally:
        event.remove(engine, 'before_cursor_execute', count_queries)
    assert response.status_code == 200
    assert len(response.json()['months']) == 120
    assert response.json()['months'][0]['city_count'] == 1
    assert len(statements) <= 7

from datetime import date

from sqlalchemy import event, text

from test_trips import city, trip


def stay(client, journey, place, start, end, **changes):
    response = client.post(f"/api/trips/{journey['id']}/stays", json={
        'city_id': place['id'], 'start_date': start, 'end_date': end,
        'status': 'visited', 'include_in_footprint': True,
    } | changes)
    assert response.status_code == 201
    return response.json()


def diary(client, journey, stays, title):
    response = client.post(f"/api/trips/{journey['id']}/diaries", json={
        'title': title, 'start_date': '2026-01-01', 'end_date': '2026-01-02',
        'body': {'type': 'doc', 'content': [{'type': 'paragraph'}]}, 'stay_ids': stays,
    })
    assert response.status_code == 201
    return response.json()


def other_country_city(client):
    from app.routes import get_session
    sessions = client.app.dependency_overrides[get_session]()
    session = next(sessions)
    try:
        session.execute(text("INSERT INTO countries(code,name,continent) VALUES ('ZY','另一个国家','EU')"))
        session.commit()
    finally:
        sessions.close()
    response = client.post('/api/cities', json={
        'name': '另一城市', 'country_code': 'ZY', 'latitude': 10, 'longitude': 20,
    })
    assert response.status_code == 201
    return response.json()


def test_empty_footprint_and_unvisited_directory_details(client):
    response = client.get('/api/footprints')
    assert response.status_code == 200
    assert response.json() == {'summary': {'country_count': 0, 'city_count': 0, 'trip_count': 0}, 'countries': [], 'cities': []}
    journey, place = trip(client), city(client)
    stay(client, journey, place, '2026-01-01', '2026-01-05', status='pending')
    empty = client.get('/api/footprints').json()
    assert empty['summary'] == {'country_count': 0, 'city_count': 0, 'trip_count': 1}
    assert empty['countries'] == [] and empty['cities'] == []
    country_detail = client.get('/api/footprints/countries/ZZ').json()
    assert country_detail['country']['stay_days'] == 0 and country_detail['country']['city_count'] == 0
    assert country_detail['cities'] == country_detail['visits'] == country_detail['trips'] == country_detail['diaries'] == []
    city_detail = client.get(f"/api/footprints/cities/{place['id']}").json()
    assert city_detail['city']['stay_days'] == city_detail['city']['trip_count'] == city_detail['city']['visit_count'] == 0
    assert city_detail['visits'] == city_detail['trips'] == city_detail['diaries'] == []
    assert client.get('/api/footprints/countries/XX').status_code == 404
    assert client.get('/api/footprints/cities/99999999').status_code == 404


def test_aggregate_ids_inclusive_date_union_and_authoritative_status(client):
    a, b, empty_trip = trip(client, '首次'), trip(client, '再次'), trip(client, '仅有旅程')
    one, two, excluded = city(client, '同名城', '东'), city(client, '同名城', '西'), city(client, '纯经过')
    abroad = other_country_city(client)
    first = stay(client, a, one, '2026-01-01', '2026-01-04')
    stay(client, b, one, '2026-01-03', '2026-01-06')
    stay(client, a, two, '2026-01-04', '2026-01-08')
    stay(client, b, one, '2026-01-10', '2026-01-10')
    stay(client, a, excluded, '2026-01-01', '2026-12-31', include_in_footprint=False)
    stay(client, b, excluded, '2026-01-01', '2026-12-31', status='pending')
    stay(client, a, abroad, '2026-01-05', '2026-01-07')
    # Manual visited status is authoritative; monthly charts alone will use a today cutoff.
    stay(client, b, abroad, '2099-01-01', '2099-01-01')
    result = client.get('/api/footprints').json()
    assert result['summary'] == {'country_count': 2, 'city_count': 3, 'trip_count': 3}
    countries = {row['code']: row for row in result['countries']}
    zz = countries['ZZ']
    assert {row['id'] for row in zz['cities']} == {one['id'], two['id']}
    assert (zz['city_count'], zz['stay_days'], zz['trip_count'], zz['visit_count']) == (2, 9, 2, 4)
    assert countries['ZY']['stay_days'] == 4
    cities = {row['id']: row for row in result['cities']}
    assert cities[one['id']]['stay_days'] == 7 and cities[one['id']]['visit_count'] == 3
    assert cities[two['id']]['stay_days'] == 5 and cities[two['id']]['trip_count'] == 1
    assert cities[one['id']]['latitude'] == one['latitude'] and cities[one['id']]['country_name'] == '测试国家'
    client.put(f"/api/stays/{first['id']}", json={
        'city_id': one['id'], 'start_date': '2026-01-01', 'end_date': '2026-01-04',
        'status': 'visited', 'include_in_footprint': False,
    })
    refreshed = client.get('/api/footprints').json()
    assert refreshed['summary']['city_count'] == 3
    updated = next(row for row in refreshed['cities'] if row['id'] == one['id'])
    assert updated['visit_count'] == 2 and updated['stay_days'] == 5


def test_details_visits_related_trips_and_explicit_valid_diaries(client):
    a, b = trip(client, '第一次'), trip(client, '第二次')
    place, other = city(client, '足迹城市'), city(client, '非足迹城市')
    first = stay(client, a, place, '2026-01-01', '2026-01-03')
    duplicate = stay(client, a, place, '2026-01-02', '2026-01-04')
    second = stay(client, b, place, '2026-02-01', '2026-02-01')
    invalid = stay(client, a, other, '2026-01-01', '2026-01-05', include_in_footprint=False)
    linked = diary(client, a, [first['id'], duplicate['id']], '关联两次仍只一篇')
    second_diary = diary(client, b, [second['id']], '另一旅程')
    diary(client, a, [invalid['id']], '只关联无效足迹')
    diary(client, a, [], '没有关联不推断')
    detail = client.get(f"/api/footprints/cities/{place['id']}").json()
    assert detail['city']['stay_days'] == 5
    assert {row['id'] for row in detail['visits']} == {first['id'], duplicate['id'], second['id']}
    assert {row['id'] for row in detail['trips']} == {a['id'], b['id']}
    assert all(row['trip']['id'] == row['trip_id'] and row['city']['id'] == place['id'] for row in detail['visits'])
    assert {row['id'] for row in detail['diaries']} == {linked['id'], second_diary['id']}
    assert all('starred' in row and 'start_date' in row and 'trip_id' in row for row in detail['diaries'])
    country = client.get('/api/footprints/countries/zz').json()
    assert country['country']['code'] == 'ZZ'
    assert [row['id'] for row in country['cities']] == [place['id']]
    assert len(country['visits']) == 3 and len(country['diaries']) == 2


def test_date_union_handles_full_supported_date_range_without_day_enumeration(client):
    journey, place = trip(client), city(client)
    stay(client, journey, place, '0001-01-01', '9999-12-31')
    stay(client, journey, place, '2024-02-29', '2024-03-01')
    result = client.get('/api/footprints').json()
    expected_days = (date.max - date.min).days + 1
    assert result['countries'][0]['stay_days'] == expected_days
    assert result['cities'][0]['stay_days'] == expected_days


def test_detail_queries_are_batched_across_many_visits_and_trips(client):
    place = city(client)
    for index in range(5):
        journey = trip(client, f'第{index}次旅程')
        for day in range(1, 4):
            stay(client, journey, place, f'2026-01-{day:02}', f'2026-01-{day:02}')
    statements = []

    def count_queries(connection, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith('SELECT'):
            statements.append(statement)

    engine = client.app.state.engine
    event.listen(engine, 'before_cursor_execute', count_queries)
    try:
        response = client.get(f"/api/footprints/cities/{place['id']}")
    finally:
        event.remove(engine, 'before_cursor_execute', count_queries)
    assert response.status_code == 200
    assert len(response.json()['visits']) == 15 and len(response.json()['trips']) == 5
    assert len(statements) <= 8

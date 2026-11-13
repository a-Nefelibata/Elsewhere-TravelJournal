from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import text


def trip(client, name='测试旅程'):
    response = client.post('/api/trips', json={'name': name, 'start_date': '2026-01-01', 'end_date': '2026-01-05', 'memory': '沿路慢慢走'})
    assert response.status_code == 201
    return response.json()


def city(client, name='同名城市', region='测试地区'):
    # Fixed directory entries for test only, inside the rollback transaction.
    from app.routes import get_session
    sessions = client.app.dependency_overrides[get_session]()
    session = next(sessions)
    try:
        session.execute(text("INSERT INTO countries(code,name,continent) VALUES ('ZZ','测试国家','AS') ON CONFLICT DO NOTHING"))
        session.commit()
    finally:
        sessions.close()
    response = client.post('/api/cities', json={'name': name, 'country_code': 'ZZ', 'region': region, 'latitude': 35, 'longitude': 135})
    assert response.status_code == 201
    return response.json()


def test_stay_colors_default_persist_and_validate(client):
    journey = trip(client)
    place = city(client)
    endpoint = f"/api/trips/{journey['id']}/stays"
    values = {'city_id': place['id'], 'start_date': '2026-01-01', 'end_date': '2026-01-02', 'status': 'visited'}
    created = client.post(endpoint, json=values).json()
    assert created['color'] == 'pink'
    url = f"/api/stays/{created['id']}"
    for color in ('pink', 'purple', 'blue', 'yellow', 'green', 'orange'):
        response = client.put(url, json=values | {'color': color})
        assert response.status_code == 200
        assert response.json()['color'] == color
        assert client.get(endpoint).json()['items'][0]['color'] == color
    # Older clients may save dates without knowing about the color field.
    assert client.put(url, json=values).json()['color'] == 'orange'
    assert client.get(f"/api/footprints/cities/{place['id']}").json()['visits'][0]['color'] == 'orange'
    for invalid in ('red', '', None):
        assert client.put(url, json=values | {'color': invalid}).status_code == 422
        assert client.post(endpoint, json=values | {'color': invalid}).status_code == 422
    assert client.get(endpoint).json()['items'][0]['color'] == 'orange'


def test_trip_crud_and_paginated_order(client):
    first = trip(client)
    assert first['city_names'] == []
    updated = client.put(f"/api/trips/{first['id']}", json={'name': '修改后的旅程', 'start_date': '2026-02-01', 'end_date': '2026-02-03', 'memory': ''})
    assert updated.status_code == 200
    trip(client, '较早旅程')
    listing = client.get('/api/trips?limit=1').json()
    assert listing['total'] == 2 and len(listing['items']) == 1
    assert listing['items'][0]['name'] == '修改后的旅程'
    assert client.get('/api/trips?offset=1&limit=1').json()['items'][0]['name'] == '较早旅程'
    assert client.delete(f"/api/trips/{first['id']}").status_code == 204
    assert client.get(f"/api/trips/{first['id']}").status_code == 404


def test_date_and_city_validation(client):
    assert client.post('/api/trips', json={'name': '   ', 'start_date': '2026-01-05', 'end_date': '2026-01-01'}).status_code == 422
    assert client.post('/api/trips', json={'name': '反向日期', 'start_date': '2026-01-05', 'end_date': '2026-01-01'}).status_code == 422
    assert client.post('/api/cities', json={'name': '错误坐标', 'country_code': 'ZZ', 'latitude': 91, 'longitude': 181}).status_code == 422
    assert client.post('/api/cities', json={'name': '无国家', 'country_code': 'ZZ', 'latitude': 1, 'longitude': 1}).status_code == 422


def test_same_name_city_search_and_repeat_visits(client):
    a = city(client, region='东区')
    b = city(client, region='西区')
    assert a['id'] != b['id']
    results = client.get('/api/cities?q=同名城市&country_code=ZZ&limit=1').json()
    assert results['total'] == 2
    assert results['items'][0]['country_name'] == '测试国家'
    assert client.get('/api/cities?q=%25&country_code=ZZ').json()['total'] == 0
    journey = trip(client)
    for _ in range(2):
        assert client.post(f"/api/trips/{journey['id']}/stays", json={'city_id': a['id'], 'start_date': '2026-01-02', 'end_date': '2026-01-03'}).status_code == 201
    stays = client.get(f"/api/trips/{journey['id']}/stays").json()
    assert stays['total'] == 2
    assert all(item['footprint_active'] for item in stays['items'])
    first, second = stays['items']
    changed = client.put(f"/api/stays/{first['id']}", json={'city_id': a['id'], 'start_date': '2026-01-02', 'end_date': '2026-01-03', 'status': 'visited', 'include_in_footprint': False})
    assert changed.status_code == 200
    assert client.get('/api/cities?footprint_only=true&country_code=ZZ').json()['total'] == 1
    assert client.delete(f"/api/stays/{second['id']}").status_code == 204
    assert client.get('/api/cities?footprint_only=true&country_code=ZZ').json()['total'] == 0
    assert client.get(f"/api/trips/{journey['id']}/stays").json()['total'] == 1


def test_pending_footprint_flags_and_cascade(client):
    location = city(client)
    journey = trip(client)
    future = (datetime.now(ZoneInfo('Asia/Shanghai')).date() + timedelta(days=20)).isoformat()
    endpoint = f"/api/trips/{journey['id']}/stays"
    pending = client.post(endpoint, json={'city_id': location['id'], 'start_date': future, 'end_date': future}).json()
    assert pending['status'] == 'pending' and not pending['footprint_active']
    visited = client.post(endpoint, json={'city_id': location['id'], 'start_date': '2026-01-01', 'end_date': '2026-01-01'}).json()
    assert visited['status'] == 'visited' and visited['include_in_footprint']
    changed = client.put(f"/api/stays/{pending['id']}", json={'city_id': location['id'], 'start_date': future, 'end_date': future, 'status': 'visited', 'include_in_footprint': False}).json()
    assert changed['status'] == 'visited' and not changed['footprint_active']
    assert client.get('/api/cities?footprint_only=true&country_code=ZZ').json()['total'] == 1
    assert client.delete(f"/api/stays/{pending['id']}").status_code == 204
    assert client.get('/api/cities?footprint_only=true&country_code=ZZ').json()['total'] == 1
    assert client.delete(f"/api/trips/{journey['id']}").status_code == 204
    assert client.get('/api/cities?footprint_only=true&country_code=ZZ').json()['total'] == 0
    assert client.get('/api/cities?q=同名城市&country_code=ZZ').json()['total'] == 1


def test_trip_cover_create_replace_remove_and_legacy_update(client):
    from io import BytesIO
    from PIL import Image

    def upload(color):
        stream = BytesIO()
        Image.new('RGB', (3, 2), color).save(stream, format='PNG')
        response = client.post('/api/media', files={'file': ('cover.png', stream.getvalue(), 'image/png')})
        assert response.status_code == 201
        return response.json()

    a, b = upload('pink'), upload('green')
    values = {'name': '封面旅程', 'start_date': '2026-01-01', 'end_date': '2026-01-05'}
    created = client.post('/api/trips', json=values | {'cover_media_id': a['id']})
    assert created.status_code == 201
    record = created.json()
    url = f"/api/trips/{record['id']}"
    assert record['cover_media_id'] == a['id'] and record['cover_url'] == a['url']
    assert client.get('/api/trips').json()['items'][0]['cover_url'] == a['url']
    # Previous clients omit the field: that must retain an existing cover.
    legacy_update = client.put(url, json=values | {'name': '只改标题'}).json()
    assert legacy_update['cover_media_id'] == a['id']
    replacement = client.put(url, json=values | {'cover_media_id': b['id']}).json()
    assert replacement['cover_media_id'] == b['id'] and replacement['cover_url'] == b['url']
    for invalid_id in (0, -1, 99999999):
        assert client.post('/api/trips', json=values | {'cover_media_id': invalid_id}).status_code == 422
        assert client.put(url, json=values | {'cover_media_id': invalid_id}).status_code == 422
    assert client.get(url).json()['cover_media_id'] == b['id']
    cleared = client.put(url, json=values | {'cover_media_id': None}).json()
    assert cleared['cover_media_id'] is None and cleared['cover_url'] is None
    assert client.get(a['url']).status_code == 200 and client.get(b['url']).status_code == 200
    without_cover = trip(client)
    assert without_cover['cover_media_id'] is None and without_cover['cover_url'] is None


def test_trip_city_names_follow_arrival_order_and_preserve_returns(client):
    journey = trip(client)
    a, b, same_name = city(client, 'Zulu'), city(client, 'Alpha'), city(client, 'Zulu', region='其他地区')
    url = f"/api/trips/{journey['id']}"
    # Insert out of chronology; two adjacent visits to the same ID collapse,
    # but returning after another city and distinct cities with equal names remain.
    for place, start, end in [(a, '2026-01-05', '2026-01-05'), (b, '2026-01-03', '2026-01-04'),
                              (a, '2026-01-01', '2026-01-01'), (a, '2026-01-02', '2026-01-02'),
                              (same_name, '2026-01-06', '2026-01-06')]:
        response = client.post(url + '/stays', json={'city_id': place['id'], 'start_date': start, 'end_date': end})
        assert response.status_code == 201
    expected = ['Zulu', 'Alpha', 'Zulu', 'Zulu']
    assert client.get(url).json()['city_names'] == expected
    assert client.get('/api/trips').json()['items'][0]['city_names'] == expected

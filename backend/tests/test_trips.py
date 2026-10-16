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

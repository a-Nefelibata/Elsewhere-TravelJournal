import pytest
from sqlalchemy import event, text

from test_footprints import stay
from test_trips import city, trip


def create(client, places=(), name=' 喜欢的城市 '):
    return client.post('/api/rankings', json={
        'name': name, 'items': [{'city_id': place['id'], 'reason': f'理由{index}'} for index, place in enumerate(places)],
    })


def visited(client, count=2):
    journey = trip(client)
    places = [city(client, f'城市{index}') for index in range(count)]
    visits = [stay(client, journey, place, '2026-01-01', '2026-01-02') for place in places]
    return journey, places, visits


def test_rankings_minimum_city_pagination_and_crud(client):
    assert client.get('/api/rankings').json() == {'items': [], 'total': 0, 'offset': 0, 'limit': 30}
    assert create(client).status_code == 422
    _, places, _ = visited(client, 1)
    first = create(client, places)
    assert first.status_code == 201
    first = first.json()
    assert first['name'] == '喜欢的城市' and len(first['items']) == 1 and first['updated_at']
    assert 'created_at' not in first
    second = create(client, places, name='新榜').json()
    page = client.get('/api/rankings?limit=1').json()
    assert page['total'] == 2 and page['items'][0]['id'] == second['id']
    assert page['items'][0]['item_count'] == 1 and len(page['items'][0]['preview']) == 1
    assert client.get('/api/rankings?offset=1&limit=1').json()['items'][0]['id'] == first['id']
    assert client.get('/api/rankings?offset=2').json()['items'] == []
    for query in ('limit=0', 'limit=101', 'offset=-1'):
        assert client.get(f'/api/rankings?{query}').status_code == 422
    for method in ('get', 'put', 'delete'):
        kwargs = {'json': {'name': '不存在', 'items': [{'city_id': places[0]['id']}]}} if method == 'put' else {}
        assert getattr(client, method)('/api/rankings/99999999', **kwargs).status_code == 404


def test_reorder_reason_city_output_and_top_three(client):
    _, places, _ = visited(client, 6)
    result = create(client, places)
    assert result.status_code == 201
    ranking = result.json()
    assert [item['position'] for item in ranking['items']] == list(range(1, 7))
    assert all(item['eligible'] and item['city'] == place for item, place in zip(ranking['items'], places))
    payload = {'name': '  已排序  ', 'items': [{'city_id': place['id'], 'reason': ' 新理由\n'} for place in reversed(places)]}
    response = client.put(f"/api/rankings/{ranking['id']}", json=payload)
    assert response.status_code == 200
    updated = client.get(f"/api/rankings/{ranking['id']}").json()
    assert updated['name'] == '已排序'
    assert [item['city_id'] for item in updated['items']] == [place['id'] for place in reversed(places)]
    assert [item['position'] for item in updated['items']] == list(range(1, 7))
    assert all(item['reason'] == ' 新理由\n' for item in updated['items'])
    summary = client.get('/api/rankings').json()['items'][0]
    assert summary['item_count'] == 6 and summary['preview'] == updated['items'][:3]


def test_eligibility_duplicate_and_atomic_validation(client):
    journey, places, _ = visited(client)
    invalid = city(client, '无到访')
    pending = city(client, '待到访')
    excluded = city(client, '不计入')
    stay(client, journey, pending, '2026-01-01', '2026-01-02', status='pending')
    stay(client, journey, excluded, '2026-01-01', '2026-01-02', include_in_footprint=False)
    for place in (invalid, pending, excluded, {'id': 99999999}):
        assert create(client, [place]).status_code == 422
    assert create(client, [places[0], places[0]]).status_code == 422
    original = create(client, places).json()
    path = f"/api/rankings/{original['id']}"
    for items in ([{'city_id': invalid['id'], 'reason': '无效'}],
                  [{'city_id': places[0]['id']}, {'city_id': places[0]['id']}]):
        assert client.put(path, json={'name': '不应保存', 'items': items}).status_code == 422
        assert client.get(path).json() == original
    assert client.get('/api/rankings').json()['total'] == 1
    assert create(client, places).status_code == 201  # Same city may appear in another ranking.


def test_invalid_existing_items_survive_reorder_but_readdition_is_rejected(client):
    _, places, visits = visited(client)
    original = create(client, places).json()
    path = f"/api/rankings/{original['id']}"
    assert client.delete(f"/api/stays/{visits[0]['id']}").status_code == 204
    detail = client.get(path).json()
    assert detail['items'][0]['eligible'] is False and detail['items'][0]['reason'] == '理由0'
    assert create(client, [places[0]]).status_code == 422
    payload = {'name': '失效仍保留', 'items': [{'city_id': place['id'], 'reason': '保留的理由'} for place in reversed(places)]}
    assert client.put(path, json=payload).status_code == 200
    result = client.get(path).json()['items']
    assert result[1]['city_id'] == places[0]['id'] and result[1]['eligible'] is False
    assert result[1]['reason'] == '保留的理由' and result[1]['position'] == 2
    assert client.put(path, json={'name': '移除', 'items': [{'city_id': places[1]['id']}]}).status_code == 200
    assert client.put(path, json=payload).status_code == 422
    assert len(client.get(path).json()['items']) == 1


@pytest.mark.parametrize('payload', [
    {'name': '   ', 'items': []}, {'name': 'x' * 201, 'items': []},
    {'name': '名称', 'items': [{'city_id': 1, 'reason': 'x' * 2001}]},
    {'name': '名称', 'items': [{'city_id': i + 1} for i in range(501)]},
    {'name': '名称', 'items': [{'city_id': 0}]}, {'name': '名称', 'items': []},
])
def test_input_bounds(client, payload):
    assert client.post('/api/rankings', json=payload).status_code == 422
    assert client.get('/api/rankings').json()['total'] == 0


def test_database_failure_rolls_back_entire_replacement(client):
    _, places, _ = visited(client)
    original = create(client, places).json()
    path = f"/api/rankings/{original['id']}"
    from app.routes import get_session
    sessions = client.app.dependency_overrides[get_session]()
    session = next(sessions)
    connection = session.connection()

    def fail_insert(conn, cursor, statement, parameters, context, executemany):
        if statement.startswith('INSERT INTO ranking_items'):
            conn.exec_driver_sql('SELECT 1 / 0')

    event.listen(connection, 'before_cursor_execute', fail_insert)
    try:
        response = client.put(path, json={'name': '不应保存', 'items': [{'city_id': places[1]['id'], 'reason': '新理由'}]})
        assert response.status_code == 503
    finally:
        event.remove(connection, 'before_cursor_execute', fail_insert)
        sessions.close()
    assert client.get(path).json() == original


def test_delete_only_cascades_ranking_items(client):
    journey, places, visits = visited(client)
    first, second = create(client, places).json(), create(client, places).json()
    assert client.delete(f"/api/rankings/{first['id']}").status_code == 204
    assert client.get(f"/api/rankings/{first['id']}").status_code == 404
    assert client.get(f"/api/rankings/{second['id']}").json() == second
    assert client.get(f"/api/trips/{journey['id']}").status_code == 200
    assert client.get(f"/api/trips/{journey['id']}/stays").json()['total'] == len(visits)
    assert client.get('/api/cities').json()['total'] == len(places)
    from app.routes import get_session
    sessions = client.app.dependency_overrides[get_session]()
    session = next(sessions)
    try:
        assert session.scalar(text('SELECT count(*) FROM ranking_items WHERE ranking_id=:id'), {'id': first['id']}) == 0
    finally:
        sessions.close()


def test_item_only_update_refreshes_timestamp(client):
    from datetime import datetime
    from app.routes import get_session
    _, places, _ = visited(client, 1)
    ranking = create(client, places).json()
    sessions = client.app.dependency_overrides[get_session]()
    session = next(sessions)
    try:
        session.execute(text("UPDATE rankings SET updated_at='2000-01-01' WHERE id=:id"), {'id': ranking['id']})
        session.commit()
    finally:
        sessions.close()
    updated = client.put(f"/api/rankings/{ranking['id']}", json={'name': ranking['name'], 'items': [{'city_id': places[0]['id'], 'reason': '新理由'}]}).json()
    assert datetime.fromisoformat(updated['updated_at']).year > 2000
    assert 'created_at' not in updated


def test_rankings_sort_by_latest_update_then_id(client):
    from app.routes import get_session
    _, places, _ = visited(client, 1)
    first, second = create(client, places).json(), create(client, places).json()
    sessions = client.app.dependency_overrides[get_session]()
    session = next(sessions)
    try:
        session.execute(text("UPDATE rankings SET updated_at='2000-01-01'"))
        session.commit()
    finally:
        sessions.close()
    assert [r['id'] for r in client.get('/api/rankings').json()['items']] == [second['id'], first['id']]
    response = client.put(f"/api/rankings/{first['id']}", json={'name': first['name'], 'items': [{'city_id': places[0]['id'], 'reason': '最近更新'}]})
    assert response.status_code == 200
    page = client.get('/api/rankings?limit=1').json()
    assert page['items'][0]['id'] == first['id']
    assert page['items'][0]['updated_at']
    assert client.get('/api/rankings?offset=1&limit=1').json()['items'][0]['id'] == second['id']

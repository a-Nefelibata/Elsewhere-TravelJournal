from io import BytesIO
import pytest

from test_trips import trip, city


def payload(**changes):
    return {'title': '', 'start_date': '2026-01-02', 'end_date': '2026-01-03',
            'body': {'type': 'doc', 'content': [{'type': 'paragraph'}]},
            'stay_ids': [], 'starred': False} | changes


def endpoint(client):
    return f"/api/trips/{trip(client)['id']}/diaries"


def test_empty_route_diary_crud_and_order(client):
    url = endpoint(client)
    first = client.post(url, json=payload()).json()
    assert first['title'] == '' and not first['has_content'] and first['word_count'] == 0
    later = client.post(url, json=payload(start_date='2026-02-01', end_date='2026-02-01', starred=True))
    assert later.status_code == 201
    listing = client.get(url + '?limit=1').json()
    assert listing['total'] == 2 and listing['items'][0]['id'] == later.json()['id']
    assert client.get(url + '?starred=true').json()['total'] == 1
    document = {'type': 'doc', 'content': [{'type': 'heading', 'attrs': {'level': 2}, 'content': [
        {'type': 'text', 'text': '你好 hello 123！🙂', 'marks': [{'type': 'bold'}]}]}]}
    updated = client.put(f"{url}/{first['id']}", json=payload(title='回忆', body=document)).json()
    assert updated['word_count'] == 10 and updated['has_content']
    assert updated['body'] == document and 'hello' in updated['summary']
    assert client.get(f"{url}/{first['id']}").json()['title'] == '回忆'
    assert client.delete(f"{url}/{first['id']}").status_code == 204
    assert client.get(f"{url}/{first['id']}").status_code == 404


def test_diary_dates_stay_ownership_and_cascades(client):
    a, b = trip(client), trip(client)
    place = city(client)
    stay = client.post(f"/api/trips/{a['id']}/stays", json={
        'city_id': place['id'], 'start_date': '2026-01-01', 'end_date': '2026-01-02'}).json()
    url = f"/api/trips/{a['id']}/diaries"
    assert client.post(url, json=payload(end_date='2026-01-01')).status_code == 422
    assert client.post(f"/api/trips/{b['id']}/diaries", json=payload(stay_ids=[stay['id']])).status_code == 422
    saved = client.post(url, json=payload(stay_ids=[stay['id']])).json()
    assert saved['stay_ids'] == [stay['id']]
    assert client.get(f"/api/trips/{b['id']}/diaries/{saved['id']}").status_code == 404
    client.delete(f"/api/stays/{stay['id']}")
    assert client.get(f"{url}/{saved['id']}").json()['stay_ids'] == []
    client.delete(f"/api/trips/{a['id']}")
    assert client.get(f"{url}/{saved['id']}").status_code == 404


def test_body_validation(client):
    url = endpoint(client)
    bad_nodes = [
        {'type': 'script'}, {'type': 'heading', 'attrs': {'level': 3}},
        {'type': 'image', 'attrs': {'mediaId': 999, 'caption': ''}},
        {'type': 'placeCard', 'attrs': {'name': '地点', 'mapUrl': 'javascript:alert(1)'}},
        {'type': 'paragraph', 'content': [{'type': 'text', 'text': '链接', 'marks': [
            {'type': 'link', 'attrs': {'href': 'javascript:alert(1)'}}]}]},
    ]
    for node in bad_nodes:
        assert client.post(url, json=payload(body={'type': 'doc', 'content': [node]})).status_code == 422
    deep = {'type': 'paragraph'}
    for _ in range(40):
        deep = {'type': 'blockquote', 'content': [deep]}
    assert client.post(url, json=payload(body={'type': 'doc', 'content': [deep]})).status_code == 422
    assert client.post(url, json=payload(body={'type': 'doc', 'content': [{'type': 'text', 'text': 'bad nesting'}]})).status_code == 422


@pytest.mark.parametrize('invalid_type', [[], {}, None, 5, True])
def test_nonstring_node_and_mark_types_return_validation_error(client, invalid_type):
    url = endpoint(client)
    documents = [
        {'type': 'doc', 'content': [{'type': invalid_type}]},
        {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [{'type': invalid_type}]}]},
        {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [
            {'type': 'text', 'text': '正文', 'marks': [{'type': invalid_type}]}]}]},
    ]
    for body in documents:
        response = client.post(url, json=payload(body=body))
        assert response.status_code == 422
        assert response.json()['message']
    assert client.get(url).json()['total'] == 0


@pytest.mark.parametrize('link_title', [None, '地图说明'])
def test_tiptap_link_title_attribute_round_trips(client, link_title):
    url = endpoint(client)
    document = {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [
        {'type': 'text', 'text': '地图', 'marks': [{'type': 'link', 'attrs': {
            'href': 'https://example.com/', 'target': '_blank', 'rel': 'noopener noreferrer',
            'class': None, 'title': link_title,
        }}]},
    ]}]}
    response = client.post(url, json=payload(body=document))
    assert response.status_code == 201
    assert response.json()['body'] == document


def png():
    from PIL import Image
    stream = BytesIO()
    Image.new('RGB', (3, 2), 'pink').save(stream, format='PNG')
    return stream.getvalue()


def test_media_and_nontext_content(client):
    url = endpoint(client)
    data = png()
    upload = client.post('/api/media', files={'file': ('../../evil.jpg', data, 'image/jpeg')})
    assert upload.status_code == 201
    media = upload.json()
    assert media['url'] == f"/media/{media['id']}"
    response = client.get(media['url'])
    assert response.content == data and response.headers['content-type'] == 'image/png'
    document = {'type': 'doc', 'content': [
        {'type': 'image', 'attrs': {'mediaId': media['id'], 'caption': '说明不计字数'}},
        {'type': 'placeCard', 'attrs': {'name': '咖啡馆', 'address': '街角', 'mapUrl': 'https://example.com/map'}},
    ]}
    saved = client.post(url, json=payload(body=document)).json()
    assert saved['has_content'] and saved['word_count'] == 0 and saved['body'] == document
    photo = document['content'][0]['attrs']
    photo['width'] = 360
    detail_url = f"{url}/{saved['id']}"
    assert client.put(detail_url, json=payload(body=document)).status_code == 200
    assert client.get(detail_url).json()['body'] == document
    for invalid_width in (0, 961, '360', True):
        photo['width'] = invalid_width
        assert client.put(detail_url, json=payload(body=document)).status_code == 422
    assert client.get(detail_url).json()['body']['content'][0]['attrs']['width'] == 360
    client.delete(f"{url}/{saved['id']}")
    assert client.get(media['url']).status_code == 200
    assert client.post('/api/media', files={'file': ('fake.png', b'not an image', 'image/png')}).status_code == 422
    assert client.post('/api/media', files={'file': ('large.png', b'x' * (10 * 1024 * 1024 + 1), 'image/png')}).status_code == 413
    assert client.get('/media/99999999').status_code == 404


def test_list_cover_url_is_first_image_in_document_order(client):
    url = endpoint(client)
    first, second = (client.post('/api/media', files={'file': ('a.png', png(), 'image/png')}).json()['id'] for _ in range(2))
    document = {'type': 'doc', 'content': [
        {'type': 'paragraph', 'content': [{'type': 'text', 'text': '开头'}]},
        {'type': 'blockquote', 'content': [{'type': 'image', 'attrs': {'mediaId': second, 'caption': ''}}]},
        {'type': 'image', 'attrs': {'mediaId': first, 'caption': ''}},
    ]}
    pictured = client.post(url, json=payload(body=document, start_date='2026-03-01', end_date='2026-03-01')).json()
    assert pictured['cover_url'] == f'/media/{second}'
    plain = client.post(url, json=payload()).json()
    assert plain['cover_url'] is None
    covers = {item['id']: item['cover_url'] for item in client.get(url).json()['items']}
    assert covers == {pictured['id']: f'/media/{second}', plain['id']: None}


def test_supported_formats_and_rejected_gif(client):
    from PIL import Image
    for image_format, expected_type in [('JPEG', 'image/jpeg'), ('WEBP', 'image/webp'), ('GIF', None)]:
        stream = BytesIO()
        Image.new('RGB', (2, 2), 'green').save(stream, format=image_format)
        uploaded = client.post('/api/media', files={'file': ('image.bin', stream.getvalue(), 'application/octet-stream')})
        if expected_type:
            assert uploaded.status_code == 201
            assert client.get(uploaded.json()['url']).headers['content-type'] == expected_type
        else:
            assert uploaded.status_code == 422


def test_nested_formats_links_unicode_statistics_and_count_update(client):
    url = endpoint(client)
    doc = {'type': 'doc', 'content': [{'type': 'orderedList', 'attrs': {'start': 1, 'type': None}, 'content': [
        {'type': 'listItem', 'content': [{'type': 'paragraph', 'content': [
            {'type': 'text', 'text': 'é中٢ 123🙂！', 'marks': [{'type': 'link', 'attrs': {
                'href': 'https://example.com/', 'target': '_blank', 'rel': 'noopener noreferrer', 'class': None}}]},
        ]}]},
    ]}]}
    created = client.post(url, json=payload(body=doc)).json()
    assert created['word_count'] == 6 and created['has_content'] and created['body'] == doc
    saved = client.put(f"{url}/{created['id']}", json=payload()).json()
    assert saved['word_count'] == 0 and not saved['has_content']
    # Same start date uses creation time (then id) descending; no duplicate entity after PUT.
    second = client.post(url, json=payload()).json()
    listing = client.get(url).json()
    assert listing['total'] == 2 and [item['id'] for item in listing['items']] == [second['id'], created['id']]

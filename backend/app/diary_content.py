"""Validate the small persisted editor schema; derive statistics from that same JSON."""
import json
import unicodedata
from urllib.parse import urlsplit


def safe_link(value: str) -> bool:
    if not isinstance(value, str) or len(value) > 4096 or any(ord(c) < 33 for c in value):
        return False
    try:
        parsed = urlsplit(value)
        return parsed.scheme.lower() in ('http', 'https') and bool(parsed.hostname)
    except ValueError:
        return False


def validate_body(body: dict) -> dict:
    try:
        serialized = json.dumps(body, ensure_ascii=False)
    except (TypeError, ValueError, RecursionError):
        raise ValueError('正文格式不正确或嵌套过深') from None
    if len(serialized) > 2_000_000:
        raise ValueError('正文过长，请拆分为多篇日记')
    nodes = 0
    total_text = 0
    blocks = {'paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'image', 'placeCard'}
    allowed_children = {
        'doc': blocks, 'paragraph': {'text', 'hardBreak'}, 'heading': {'text', 'hardBreak'},
        'blockquote': blocks, 'bulletList': {'listItem'}, 'orderedList': {'listItem'},
        'listItem': blocks,
    }

    def fail():
        raise ValueError('正文格式不正确，请检查图片、地点卡片或链接')

    def visit(node, depth):
        nonlocal nodes, total_text
        nodes += 1
        if nodes > 20_000 or depth > 32:
            raise ValueError('正文结构过于复杂，请拆分为多篇日记')
        if not isinstance(node, dict) or set(node) - {'type', 'attrs', 'content', 'text', 'marks'}:
            fail()
        kind = node.get('type')
        if not isinstance(kind, str) or (kind not in allowed_children and kind not in {'text', 'image', 'placeCard', 'hardBreak'}):
            fail()
        attrs = node.get('attrs', {})
        if not isinstance(attrs, dict):
            fail()
        permitted = {'heading': {'level'}, 'orderedList': {'start', 'type'}, 'image': {'mediaId', 'caption', 'width'},
                     'placeCard': {'name', 'address', 'mapUrl'}}.get(kind, set())
        if set(attrs) - permitted:
            fail()
        if kind == 'heading' and (type(attrs.get('level')) is not int or attrs['level'] not in (1, 2)):
            fail()
        if kind == 'orderedList':
            if type(attrs.get('start', 1)) is not int or not 1 <= attrs.get('start', 1) <= 1_000_000:
                fail()
            if attrs.get('type') not in (None, '1', 'a', 'A', 'i', 'I'):
                fail()
        if kind == 'image':
            if type(attrs.get('mediaId')) is not int or attrs['mediaId'] <= 0:
                fail()
            if 'width' in attrs and (type(attrs['width']) is not int or not 160 <= attrs['width'] <= 960):
                fail()
            if not isinstance(attrs.get('caption', ''), str) or len(attrs.get('caption', '')) > 2000:
                fail()
        if kind == 'placeCard':
            if not isinstance(attrs.get('name'), str) or not attrs['name'].strip() or len(attrs['name']) > 200:
                fail()
            if not isinstance(attrs.get('address', ''), str) or len(attrs.get('address', '')) > 2000:
                fail()
            if attrs.get('mapUrl') not in (None, '') and not safe_link(attrs['mapUrl']):
                fail()
        if kind == 'text':
            value = node.get('text')
            if not isinstance(value, str) or not value:
                fail()
            total_text += len(value)
            if total_text > 500_000:
                raise ValueError('正文文字过长，请拆分为多篇日记')
            marks = node.get('marks', [])
            if not isinstance(marks, list) or len(marks) > 3:
                fail()
            for mark in marks:
                if (not isinstance(mark, dict) or set(mark) - {'type', 'attrs'}
                        or not isinstance(mark.get('type'), str) or mark['type'] not in {'bold', 'italic', 'link'}):
                    fail()
                mark_attrs = mark.get('attrs', {})
                if not isinstance(mark_attrs, dict):
                    fail()
                if mark['type'] == 'link':
                    if set(mark_attrs) - {'href', 'target', 'rel', 'class', 'title'} or not safe_link(mark_attrs.get('href')):
                        fail()
                    if any(value is not None and (not isinstance(value, str) or len(value) > 500) for key, value in mark_attrs.items() if key != 'href'):
                        fail()
                elif mark_attrs:
                    fail()
        elif 'text' in node or 'marks' in node:
            fail()
        content = node.get('content', [])
        if not isinstance(content, list) or (content and kind not in allowed_children):
            fail()
        if kind in {'bulletList', 'orderedList', 'listItem'} and not content:
            fail()
        if kind == 'listItem' and (not isinstance(content[0], dict) or content[0].get('type') != 'paragraph'):
            fail()
        for child in content:
            if (not isinstance(child, dict) or not isinstance(child.get('type'), str)
                    or child['type'] not in allowed_children[kind]):
                fail()
            visit(child, depth + 1)

    if not isinstance(body, dict) or body.get('type') != 'doc':
        raise ValueError('正文必须是有效文档')
    visit(body, 0)
    return body


def content_info(body: dict) -> dict:
    texts = []
    has_nontext = False
    media_ids = set()
    ordered_media = []

    def visit(node):
        nonlocal has_nontext
        kind = node['type']
        if kind == 'text':
            texts.append(node['text'])
        elif kind in {'image', 'placeCard'}:
            has_nontext = True
            if kind == 'image':
                media_ids.add(node['attrs']['mediaId'])
                ordered_media.append(node['attrs']['mediaId'])
        for child in node.get('content', []):
            visit(child)

    visit(body)
    plain = ' '.join(texts)
    return {'word_count': sum(unicodedata.category(char)[0] in ('L', 'N') for char in plain),
            'has_content': has_nontext or bool(plain.strip()),
            'summary': ' '.join(plain.split())[:160], 'media_ids': media_ids,
            'first_media_id': ordered_media[0] if ordered_media else None}

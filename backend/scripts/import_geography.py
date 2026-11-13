"""Offline, idempotent GeoNames import; never creates trips or deletes manual cities."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.config import Settings
from app.database import make_engine
from app.models import City, Country, Stay, Trip

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'data' / 'geography'
CHINESE_NAMES = {
    '1816670': '北京', '1796236': '上海', '1815286': '成都', '1808926': '杭州',
    '1809858': '广州', '1795565': '深圳', '1790630': '西安', '1791247': '武汉',
    '1792947': '天津', '1797929': '南京', '1793218': '苏州', '1814906': '重庆',
    '1850147': '东京', '1857910': '京都', '1853909': '大阪', '1848354': '横滨',
    '1835848': '首尔', '1880252': '新加坡', '1609350': '曼谷', '1819729': '香港',
    '1668341': '台北', '2988507': '巴黎', '2990440': '尼斯', '2643743': '伦敦',
    '3169070': '罗马', '3164603': '威尼斯', '3128760': '巴塞罗那', '3117735': '马德里',
    '2950159': '柏林', '2867714': '慕尼黑', '2759794': '阿姆斯特丹',
    '2147714': '悉尼', '2158177': '墨尔本', '2193733': '奥克兰',
    '5128581': '纽约', '5368361': '洛杉矶', '5391959': '旧金山',
}


def rows(path):
    return [line.split('\t') for line in path.read_text(encoding='utf-8').splitlines() if line and not line.startswith('#')]


def main():
    country_rows = [{'code': row[0], 'name': row[4], 'continent': row[8]} for row in rows(DATA / 'countryInfo.txt') if row[0] != 'TW']
    codes = {row['code'] for row in country_rows}
    region_path = DATA / 'admin1CodesASCII.txt'
    regions = {row[0]: row[1] for row in rows(region_path)}
    city_rows = []
    skipped = set()
    with zipfile.ZipFile(DATA / 'cities15000.zip') as archive:
        for line in archive.read('cities15000.txt').decode('utf-8').splitlines():
            row = line.split('\t')
            country_code = 'CN' if row[8] == 'TW' else row[8]
            if country_code not in codes:
                skipped.add(row[8])
                continue
            name = CHINESE_NAMES.get(row[0], row[1])
            city_rows.append({
                'name': name, 'source_id': f'geonames:{row[0]}',
                'aliases': list(dict.fromkeys(alias for alias in [row[1], row[2], *row[3].split(',')] if alias and alias != name)),
                'region': '台湾' if row[8] == 'TW' else regions.get(f'{row[8]}.{row[10]}', row[10] or None),
                'country_code': country_code, 'latitude': float(row[4]), 'longitude': float(row[5]),
            })

    engine = make_engine(Settings())
    try:
        with Session(engine) as session, session.begin():
            statement = insert(Country).values(country_rows)
            session.execute(statement.on_conflict_do_update(index_elements=['code'], set_={
                'name': statement.excluded.name, 'continent': statement.excluded.continent,
            }))
            for offset in range(0, len(city_rows), 500):
                statement = insert(City).values(city_rows[offset:offset + 500])
                session.execute(statement.on_conflict_do_update(index_elements=['source_id'], set_={
                    field: getattr(statement.excluded, field) for field in ('name', 'aliases', 'region', 'country_code', 'latitude', 'longitude')
                }))
        with Session(engine) as session:
            print({model.__tablename__: session.scalar(select(func.count()).select_from(model)) for model in (Country, City, Trip, Stay)})
        print(f'Skipped unknown country codes: {sorted(skipped)}')
    finally:
        engine.dispose()

    source = json.loads((DATA / 'ne_110m_admin_0_countries.geojson').read_text(encoding='utf-8'))
    for feature in source['features']:
        properties = feature['properties']
        country = properties.get('ISO_A2_EH') or properties.get('ISO_A2')
        if country == '-99':
            country = {'KOS': 'XK', 'SOL': 'SO', 'CYN': 'CY'}.get(properties.get('ADM0_A3'))
        if country == 'TW':
            country = 'CN'
        feature['properties'] = {'country_code': country, 'name': properties['ADMIN']}
    (ROOT / 'frontend/public/data/world.geojson').write_text(json.dumps(source, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    hashes = {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in sorted(DATA.iterdir()) if path.suffix in ('.txt', '.zip', '.geojson')}
    (DATA / 'sha256.json').write_text(json.dumps(hashes, indent=2) + '\n', encoding='utf-8')
    print('Local world map prepared; no runtime downloads required.')


if __name__ == '__main__':
    main()

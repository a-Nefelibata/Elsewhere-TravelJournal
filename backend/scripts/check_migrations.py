"""Migration round trip in a disposable schema on the dedicated test database."""
from pathlib import Path
import sys
from uuid import uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, text
from sqlalchemy.engine import make_url

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.config import BACKEND_DIR, Settings
from app.database import make_engine


def main():
    settings = Settings()
    url = make_url(settings.database_url.get_secret_value()).set(database='travel_journal_test')
    test_settings = Settings(database_url=url.render_as_string(hide_password=False))
    engine = make_engine(test_settings)
    try:
        with engine.connect() as connection:
            assert connection.execute(text('SELECT current_database()')).scalar_one() == 'travel_journal_test'
            connection.rollback()
            transaction = connection.begin()
            try:
                schema = f'migration_check_{uuid4().hex}'
                connection.execute(text(f'CREATE SCHEMA {schema}'))
                connection.execute(text(f'SET LOCAL search_path TO {schema}'))
                config = Config(str(BACKEND_DIR / 'alembic.ini'))
                config.attributes['connection'] = connection
                command.upgrade(config, '0002')
                existing_trip_id = connection.execute(text("""
                    INSERT INTO trips(name,start_date,end_date,memory)
                    VALUES ('迁移保留测试','2026-01-01','2026-01-02','已有旅程') RETURNING id
                """)).scalar_one()
                command.upgrade(config, 'head')
                existing_trip = connection.execute(text('SELECT name,memory,cover_media_id FROM trips WHERE id=:id'), {'id': existing_trip_id}).one()
                assert tuple(existing_trip) == ('迁移保留测试', '已有旅程', None)
                assert set(inspect(connection).get_table_names()) == {'countries', 'cities', 'trips', 'stays', 'diaries', 'diary_stays', 'media', 'rankings', 'ranking_items', 'alembic_version'}
                command.check(config)
                command.downgrade(config, '0002')
                assert connection.execute(text('SELECT memory FROM trips WHERE id=:id'), {'id': existing_trip_id}).scalar_one() == '已有旅程'
                command.upgrade(config, 'head')
                command.check(config)
                command.downgrade(config, 'base')
                assert set(inspect(connection).get_table_names()) == {'alembic_version'}
                command.upgrade(config, 'head')
                command.check(config)
            finally:
                transaction.rollback()
        print('Dedicated test database: migration round trip passed in a rolled-back schema; existing data preserved.')
    finally:
        engine.dispose()


if __name__ == '__main__':
    main()

"""Opt-in full Docker drill; creates/drops only fresh UUID-named restore databases."""
from io import BytesIO
import json
import os
from pathlib import Path
import sys
from uuid import uuid4

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from PIL import Image
import pytest
from sqlalchemy import text
from sqlalchemy.engine import make_url

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from backup import create_backup, docker, file_info, restore_backup, source_details, verify_backup
from app.config import BACKEND_DIR, Settings
from app.database import make_engine
from app.main import create_app


@pytest.mark.skipif(os.environ.get('TRAVEL_BACKUP_DRILL') != '1', reason='Opt-in isolated Docker restore drill')
def test_database_and_original_image_restore(tmp_path):
    token = uuid4().hex
    source = 'travel_journal_restore_src_' + token
    target = 'travel_journal_restore_dst_' + token
    base_settings = Settings()
    source_details(base_settings)  # Reject non-local/non-project credentials before any writes.
    base_url = make_url(base_settings.database_url.get_secret_value())
    created = []
    engines = []
    try:
        docker(['psql', '-X', '-q', '-U', 'tasksagent', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
                '-c', f'CREATE DATABASE {source} OWNER travel_journal TEMPLATE template0'])
        created.append(source)
        settings = Settings(database_url=base_url.set(database=source).render_as_string(hide_password=False), upload_dir=tmp_path / 'originals')
        settings.upload_dir.mkdir()
        image = BytesIO()
        Image.new('RGB', (4, 3), 'blue').save(image, format='PNG')
        key = uuid4().hex + '.png'
        (settings.upload_dir / key).write_bytes(image.getvalue())
        # Non-media runtime scripts/directories must not become part of a personal backup.
        (settings.upload_dir / 'runtime').mkdir()
        (settings.upload_dir / 'runtime' / 'secret.env').write_text('not an original')
        (settings.upload_dir / 'browser.py').write_text('not an original')
        engine = make_engine(settings)
        engines.append(engine)
        with engine.begin() as connection:
            config = Config(str(BACKEND_DIR / 'alembic.ini'))
            config.attributes['connection'] = connection
            command.upgrade(config, 'head')
            connection.execute(text("INSERT INTO media(id,storage_key,mime_type,byte_size) VALUES (1,:key,'image/png',:size)"), {'key': key, 'size': len(image.getvalue())})
            connection.execute(text("INSERT INTO trips(id,name,start_date,end_date,memory,cover_media_id) VALUES (1,'恢复演练','2026-01-01','2026-01-02','中文回忆',1)"))
            body = {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': '完整正文'}]}, {'type': 'image', 'attrs': {'mediaId': 1, 'caption': '原图'}}]}
            connection.execute(text("INSERT INTO diaries(trip_id,title,start_date,end_date,body,starred,word_count,has_content) VALUES (1,'图文恢复','2026-01-01','2026-01-01',CAST(:body AS jsonb),true,4,true)"), {'body': json.dumps(body)})
        backup = create_backup(settings, tmp_path / 'backups')
        assert sorted(path.name for path in (backup / 'uploads').iterdir()) == [key]
        restored_uploads = tmp_path / 'restored-originals'
        restore_backup(backup, target, restored_uploads)
        # Track only targets whose creation and restore succeeded; never clean up an existing/failed target.
        created.append(target)
        with pytest.raises(RuntimeError):
            restore_backup(backup, target, tmp_path / 'refuse-existing-db')
        restored_settings = Settings(database_url=base_url.set(database=target).render_as_string(hide_password=False), upload_dir=restored_uploads)
        restored_engine = make_engine(restored_settings)
        engines.append(restored_engine)
        with restored_engine.connect() as connection:
            assert connection.execute(text('SELECT version_num FROM alembic_version')).scalar_one() == verify_backup(backup)['alembic_revision']
            assert connection.execute(text('SELECT memory, cover_media_id FROM trips WHERE id=1')).one() == ('中文回忆', 1)
            assert connection.execute(text('SELECT body FROM diaries WHERE trip_id=1')).scalar_one() == body
            assert connection.execute(text('SELECT storage_key FROM media WHERE id=1')).scalar_one() == key
        assert file_info(restored_uploads / key) == file_info(settings.upload_dir / key)
        application = create_app(restored_settings)
        try:
            with TestClient(application) as client:
                response = client.get('/media/1')
                assert response.status_code == 200 and response.content == image.getvalue()
        finally:
            application.state.engine.dispose()
        # Missing media originals must fail before creating a backup directory.
        (settings.upload_dir / key).unlink()
        with pytest.raises(ValueError, match='missing original'):
            create_backup(settings, tmp_path / 'must-not-exist')
        assert not (tmp_path / 'must-not-exist').exists()
    finally:
        for engine in engines:
            engine.dispose()
        for database in reversed(created):
            assert database in (source, target) and database.endswith(token)
            docker(['psql', '-X', '-q', '-U', 'tasksagent', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
                    '-c', f'DROP DATABASE {database}'])

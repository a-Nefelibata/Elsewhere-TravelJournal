"""Paired PostgreSQL/original-image backup; restore only into a newly created database."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from sqlalchemy import text
from sqlalchemy.engine import make_url

from app.config import BACKEND_DIR, Settings
from app.database import make_engine

CONTAINER = 'tasksagent-postgres-1'
IMAGE_KEY = re.compile(r'[0-9a-f]{32}\.(jpg|png|webp)')


def docker(args, *, output=None, input_file=None):
    # Binary streams bypass PowerShell redirection; never put credentials in argv/output.
    result = subprocess.run(['docker', 'exec', '-i', CONTAINER, *args],
                            stdin=input_file, stdout=output or subprocess.PIPE,
                            stderr=subprocess.PIPE)
    if result.returncode:
        raise RuntimeError('PostgreSQL Docker command failed; check container, role and database access (details suppressed).')
    return result.stdout


def file_info(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    return {'bytes': path.stat().st_size, 'sha256': digest.hexdigest()}


def validate_restore_name(name):
    if not re.fullmatch(r'travel_journal_restore_[a-z0-9_]{1,40}', name):
        raise ValueError('Target must be a new travel_journal_restore_<lowercase suffix> database (max 63 characters).')


def source_details(settings):
    url = make_url(settings.database_url.get_secret_value())
    if url.host not in ('127.0.0.1', 'localhost') or url.port not in (None, 5432) or url.username != 'travel_journal':
        raise ValueError('This local Docker tool requires localhost:5432 and the dedicated travel_journal role.')
    if url.database not in ('travel_journal', 'travel_journal_test'):
        validate_restore_name(url.database or '')
    return url.database


def create_backup(settings, output_root):
    database = source_details(settings)
    engine = make_engine(settings)
    try:
        with engine.connect() as connection:
            media = [dict(row) for row in connection.execute(text(
                'SELECT id, storage_key, byte_size FROM public.media ORDER BY id')).mappings()]
            revision = connection.execute(text('SELECT version_num FROM public.alembic_version')).scalar_one()
    finally:
        engine.dispose()
    uploads = settings.upload_dir
    for item in media:
        key = item['storage_key']
        if not IMAGE_KEY.fullmatch(key) or (uploads / key).is_symlink() or not (uploads / key).is_file():
            raise ValueError('A media record has an unsafe key or missing original; backup refused.')
        if (uploads / key).stat().st_size != item['byte_size']:
            raise ValueError('A media record size differs from its original; backup refused.')
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    destination = output_root.resolve() / stamp
    destination.mkdir(parents=True, exist_ok=False)
    (destination / 'uploads').mkdir()
    with (destination / 'database.dump').open('xb') as stream:
        docker(['pg_dump', '-U', 'travel_journal', '-d', database, '-Fc', '--no-owner', '--no-privileges'], output=stream)
    # The application writes flat UUID image keys. Keep orphan originals too, but not runtime/test scripts or subdirectories.
    if uploads.exists():
        for path in sorted(uploads.iterdir()):
            if IMAGE_KEY.fullmatch(path.name):
                if path.is_symlink() or not path.is_file():
                    raise ValueError('Original-image path must be a regular file.')
                shutil.copyfile(path, destination / 'uploads' / path.name)
    files = {path.relative_to(destination).as_posix(): file_info(path)
             for path in sorted(destination.rglob('*')) if path.is_file()}
    manifest = {'version': 1, 'created_at_utc': stamp, 'database': database,
                'alembic_revision': revision, 'files': files, 'media': media}
    (destination / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    verify_backup(destination)
    return destination


def verify_backup(directory):
    directory = directory.resolve()
    manifest = json.loads((directory / 'manifest.json').read_text(encoding='utf-8'))
    if manifest.get('version') != 1 or 'database.dump' not in manifest.get('files', {}):
        raise ValueError('Unknown or incomplete manifest.')
    for relative, expected in manifest['files'].items():
        if relative != 'database.dump' and not re.fullmatch(r'uploads/[0-9a-f]{32}\.(jpg|png|webp)', relative):
            raise ValueError('Unsafe manifest path.')
        path = directory / relative
        if path.is_symlink() or not path.resolve().is_relative_to(directory) or file_info(path) != expected:
            raise ValueError('Backup file missing, changed or unsafe.')
    for item in manifest['media']:
        entry = manifest['files'].get('uploads/' + item['storage_key'])
        if entry is None or entry['bytes'] != item['byte_size']:
            raise ValueError('A media reference has no matching original.')
    return manifest


def restore_backup(directory, target, upload_target):
    validate_restore_name(target)
    manifest = verify_backup(directory)
    # mkdir without exist_ok prevents mixing originals with another installation.
    upload_target = upload_target.resolve()
    upload_target.mkdir(parents=True, exist_ok=False)
    # CREATE DATABASE fails when the name already exists. There is deliberately no DROP, --clean or overwrite switch.
    sql = f'CREATE DATABASE {target} OWNER travel_journal TEMPLATE template0; REVOKE ALL ON DATABASE {target} FROM PUBLIC;'
    # CREATE DATABASE cannot run in a transaction containing multiple statements.
    for statement in sql.split(';'):
        if statement.strip():
            docker(['psql', '-X', '-q', '-U', 'tasksagent', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', statement])
    with (directory / 'database.dump').open('rb') as stream:
        docker(['pg_restore', '-U', 'travel_journal', '-d', target, '--no-owner', '--no-privileges', '--exit-on-error'], input_file=stream)
    for relative in manifest['files']:
        if relative.startswith('uploads/'):
            shutil.copyfile(directory / relative, upload_target / Path(relative).name)
    for relative, expected in manifest['files'].items():
        if relative.startswith('uploads/') and file_info(upload_target / Path(relative).name) != expected:
            raise ValueError('Restored image hash mismatch.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    create = commands.add_parser('create')
    create.add_argument('--writes-stopped', action='store_true', required=True,
                        help='Confirm all backend processes/writers remain stopped until completion.')
    create.add_argument('--output-root', type=Path, default=BACKEND_DIR.parent / 'backups')
    verify = commands.add_parser('verify')
    verify.add_argument('directory', type=Path)
    restore = commands.add_parser('restore')
    restore.add_argument('directory', type=Path)
    restore.add_argument('--new-database', required=True)
    restore.add_argument('--new-upload-dir', required=True, type=Path)
    args = parser.parse_args()
    try:
        if args.command == 'create':
            print('Backup verified:', create_backup(Settings(), args.output_root))
        elif args.command == 'verify':
            verify_backup(args.directory)
            print('Backup hashes and media references verified.')
        else:
            restore_backup(args.directory, args.new_database, args.new_upload_dir)
            print('Restored into new database and new upload directory; verify with a separate test app before switching.')
    except Exception:
        # Database/library exceptions may embed the URL. No traceback or raw stderr here.
        print('Operation failed. No overwrite was attempted. Check container/access, paths, manifest and missing originals. Partial output may remain; retry with new paths/names.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

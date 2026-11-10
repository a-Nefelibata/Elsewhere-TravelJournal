import hashlib
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from backup import verify_backup, validate_restore_name


def test_manifest_detects_corruption_and_unsafe_paths(tmp_path):
    (tmp_path / 'database.dump').write_bytes(b'PGDMP example')
    digest = hashlib.sha256(b'PGDMP example').hexdigest()
    manifest = {'version': 1, 'files': {'database.dump': {'sha256': digest, 'bytes': 13}}, 'media': []}
    path = tmp_path / 'manifest.json'
    path.write_text(json.dumps(manifest))
    assert verify_backup(tmp_path) == manifest
    (tmp_path / 'database.dump').write_bytes(b'corrupt')
    with pytest.raises(ValueError):
        verify_backup(tmp_path)
    (tmp_path / 'database.dump').write_bytes(b'PGDMP example')
    manifest['files']['../outside'] = {'sha256': digest, 'bytes': 13}
    path.write_text(json.dumps(manifest))
    with pytest.raises(ValueError, match='Unsafe manifest path'):
        verify_backup(tmp_path)


def test_restore_only_accepts_new_dedicated_names():
    validate_restore_name('travel_journal_restore_20261102_check')
    for name in ('travel_journal', 'travel_journal_test', 'tasksagent', 'travel_journal_restore_', 'travel_journal_restore_x;DROP'):
        with pytest.raises(ValueError):
            validate_restore_name(name)

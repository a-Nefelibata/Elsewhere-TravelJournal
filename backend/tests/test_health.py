from fastapi.testclient import TestClient
from sqlalchemy.engine import make_url

from app.config import Settings
from app.main import create_app


def test_health_checks_real_database():
    settings = Settings()
    test_url = make_url(settings.database_url.get_secret_value()).set(database='travel_journal_test')
    settings = Settings(database_url=test_url.render_as_string(hide_password=False))
    with TestClient(create_app(settings)) as client:
        response = client.get('/api/health')
    assert response.status_code == 200
    assert response.json() == {'status': 'ok', 'database': 'connected'}


def test_database_failure_returns_503_without_credentials():
    settings = Settings(
        database_url='postgresql+psycopg://unavailable:do-not-leak@127.0.0.1:1/travel_journal'
    )
    with TestClient(create_app(settings)) as client:
        response = client.get('/api/health')
    assert response.status_code == 503
    assert response.json()['database'] == 'unavailable'
    assert response.json()['status'] == 'error'
    assert 'do-not-leak' not in response.text
    assert 'unavailable:' not in response.text

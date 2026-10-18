import pytest
from uuid import uuid4
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.config import Settings
from app.main import create_app
from app.database import Base
from app import models  # register test schema tables


@pytest.fixture
def client(tmp_path):
    settings = Settings()
    url = make_url(settings.database_url.get_secret_value()).set(database='travel_journal_test')
    application = create_app(Settings(database_url=url.render_as_string(hide_password=False), upload_dir=tmp_path / 'uploads'))
    # Only a dedicated test database is used; every request joins one rollback transaction.
    with application.state.engine.connect() as connection:
        assert connection.engine.url.database == 'travel_journal_test'
        transaction = connection.begin()
        schema = f'test_{uuid4().hex}'
        connection.execute(text(f'CREATE SCHEMA {schema}'))
        connection.execute(text(f'SET LOCAL search_path TO {schema}'))
        Base.metadata.create_all(connection)
        from app.routes import get_session

        def session_override():
            with Session(bind=connection, join_transaction_mode='create_savepoint') as session:
                yield session

        application.dependency_overrides[get_session] = session_override
        try:
            with TestClient(application) as test_client:
                yield test_client
        finally:
            transaction.rollback()

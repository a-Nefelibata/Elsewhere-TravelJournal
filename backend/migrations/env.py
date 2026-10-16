from logging.config import fileConfig

from alembic import context

from app.config import Settings
from app.database import Base, make_engine
from app import models  # noqa: F401: register models for autogeneration

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name)
settings = Settings()


def migrate(connection):
    context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()

if context.is_offline_mode():
    context.configure(
        url=settings.database_url.get_secret_value(), target_metadata=Base.metadata,
        literal_binds=True, dialect_opts={'paramstyle': 'named'},
    )
    with context.begin_transaction():
        context.run_migrations()
elif config.attributes.get('connection') is not None:
    migrate(config.attributes['connection'])
else:
    engine = make_engine(settings)
    try:
        with engine.connect() as connection:
            migrate(connection)
    finally:
        engine.dispose()

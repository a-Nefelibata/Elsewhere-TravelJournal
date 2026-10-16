from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / '.env',
        env_file_encoding='utf-8',
        extra='ignore',
        hide_input_in_errors=True,
    )

    database_url: SecretStr
    upload_dir: Path = Path('uploads')
    app_timezone: str = 'Asia/Shanghai'
    allowed_origins: list[str] = ['http://localhost:5173', 'http://127.0.0.1:5173']

    @field_validator('database_url')
    @classmethod
    def require_postgresql(cls, value: SecretStr) -> SecretStr:
        try:
            url = make_url(value.get_secret_value())
        except Exception:
            raise ValueError('DATABASE_URL 必须是有效的 PostgreSQL 连接地址') from None
        if url.drivername != 'postgresql+psycopg':
            raise ValueError('DATABASE_URL 必须使用 postgresql+psycopg')
        return value

    @field_validator('upload_dir')
    @classmethod
    def resolve_upload_dir(cls, value: Path) -> Path:
        return value if value.is_absolute() else BACKEND_DIR / value

    @field_validator('app_timezone')
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError:
            raise ValueError('APP_TIMEZONE 必须是有效的 IANA 时区') from None
        return value

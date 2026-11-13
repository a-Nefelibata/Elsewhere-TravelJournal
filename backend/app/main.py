from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.config import Settings
from app.database import make_engine
from app.routes import router
from app.diaries import router as diaries_router
from app.media import router as media_router
from app.footprints import router as footprints_router
from app.statistics import router as statistics_router
from app.rankings import router as rankings_router

logger = logging.getLogger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    engine = make_engine(settings)

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        yield
        engine.dispose()

    application = FastAPI(
        title='旅行日志 API', version='0.1.0', lifespan=lifespan,
        docs_url='/api/docs', openapi_url='/api/openapi.json', redoc_url=None,
    )
    application.state.settings = settings
    application.state.engine = engine
    application.include_router(router)
    application.include_router(diaries_router)
    application.include_router(media_router)
    application.include_router(footprints_router)
    application.include_router(statistics_router)
    application.include_router(rankings_router)

    @application.exception_handler(HTTPException)
    async def http_error(request: Request, error: HTTPException):
        return JSONResponse(status_code=error.status_code, content={'message': str(error.detail)})

    @application.exception_handler(RequestValidationError)
    async def invalid_input(request: Request, error: RequestValidationError):
        labels = {'name': '名称', 'start_date': '开始日期', 'end_date': '结束日期', 'latitude': '纬度', 'longitude': '经度', 'country_code': '国家', 'city_id': '城市', 'memory': '一句话回忆', 'status': '到访状态', 'color': '停留颜色', 'limit': '每页数量', 'offset': '页码'}
        descriptions = []
        for item in error.errors():
            field = labels.get(str(item['loc'][-1]), '表单')
            message = item['msg'].removeprefix('Value error, ') if item['type'] == 'value_error' else f'{field}格式或范围不正确'
            descriptions.append(message)
        return JSONResponse(status_code=422, content={'message': '；'.join(dict.fromkeys(descriptions))})

    @application.exception_handler(SQLAlchemyError)
    async def database_error(request: Request, error: SQLAlchemyError):
        logger.warning('Database operation failed: path=%s error=%s', request.url.path, type(error).__name__)
        conflict = isinstance(error, IntegrityError)
        return JSONResponse(status_code=409 if conflict else 503, content={
            'message': '数据冲突，请刷新后重试。' if conflict else '数据库暂时不可用，请检查连接后重试。',
        })
    application.add_middleware(
        CORSMiddleware, allow_origins=settings.allowed_origins,
        allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
        allow_headers=['Content-Type'],
    )

    @application.get('/api/health', tags=['health'])
    def health():
        try:
            with engine.connect() as connection:
                connection.execute(text('SELECT 1')).scalar_one()
        except SQLAlchemyError as error:
            logger.warning('Database health check failed: host=%s database=%s error=%s',
                           engine.url.host, engine.url.database, type(error).__name__)
            return JSONResponse(status_code=503, content={
                'status': 'error', 'database': 'unavailable',
                'message': '数据库连接失败，请检查 PostgreSQL 与连接配置。',
            })
        return {'status': 'ok', 'database': 'connected'}

    return application


app = create_app()

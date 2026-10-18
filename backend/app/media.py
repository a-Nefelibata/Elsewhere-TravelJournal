from io import BytesIO
import warnings
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.models import Media
from app.routes import get_session, required

router = APIRouter(tags=['media'])
MAX_BYTES = 10 * 1024 * 1024
FORMATS = {'JPEG': ('jpg', 'image/jpeg'), 'PNG': ('png', 'image/png'), 'WEBP': ('webp', 'image/webp')}


@router.post('/api/media', status_code=201)
def upload_media(request: Request, file: UploadFile, session: Session = Depends(get_session)):
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, '单张图片不能超过 10 MiB')
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(BytesIO(data)) as image:
                image_format = image.format
                if image_format not in FORMATS:
                    raise HTTPException(422, '仅支持 JPEG、PNG 和 WebP 图片')
                image.verify()
            # verify() validates the file structure; load() also checks the pixel stream.
            with Image.open(BytesIO(data)) as image:
                image.load()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombWarning, Image.DecompressionBombError):
        raise HTTPException(422, '图片无效或尺寸过大，请选择有效的 JPEG、PNG 或 WebP') from None
    extension, mime_type = FORMATS[image_format]
    storage_key = f'{uuid4().hex}.{extension}'
    directory = request.app.state.settings.upload_dir
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / storage_key
    try:
        path.write_bytes(data)
        record = Media(storage_key=storage_key, mime_type=mime_type, byte_size=len(data))
        session.add(record)
        session.commit()
        session.refresh(record)
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return {'id': record.id, 'url': f'/media/{record.id}'}


@router.get('/media/{media_id}')
def get_media(media_id: int, request: Request, session: Session = Depends(get_session)):
    record = required(session, Media, media_id)
    path = request.app.state.settings.upload_dir / record.storage_key
    if not path.is_file():
        raise HTTPException(404, '图片文件不存在')
    return FileResponse(path, media_type=record.mime_type, headers={'X-Content-Type-Options': 'nosniff'})

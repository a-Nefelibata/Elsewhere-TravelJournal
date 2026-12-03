from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import Field, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.diary_content import content_info, validate_body
from app.models import Diary, DiaryStay, Media, Stay, Trip
from app.routes import get_session, page, required
from app.schemas import DateRange

router = APIRouter(prefix='/api/trips/{trip_id}/diaries', tags=['diaries'])


class DiaryInput(DateRange):
    title: str = Field(default='', max_length=200)
    body: dict
    starred: bool = False
    stay_ids: list[int] = Field(default_factory=list, max_length=1000)

    @field_validator('body')
    @classmethod
    def valid_body(cls, value):
        return validate_body(value)

    @field_validator('stay_ids')
    @classmethod
    def valid_ids(cls, value):
        if any(identifier <= 0 for identifier in value):
            raise ValueError('关联停留编号不正确')
        return sorted(set(value))


def diary_output(record: Diary, session: Session):
    info = content_info(record.body)
    return {field: getattr(record, field) for field in (
        'id', 'trip_id', 'title', 'start_date', 'end_date', 'body', 'starred', 'word_count', 'has_content', 'created_at', 'updated_at',
    )} | {'summary': info['summary']} | {
        'cover_url': f"/media/{info['first_media_id']}" if info['first_media_id'] is not None else None,
        'stay_ids': list(session.scalars(select(DiaryStay.stay_id).where(DiaryStay.diary_id == record.id).order_by(DiaryStay.stay_id))),
    }


def required_diary(session: Session, trip_id: int, diary_id: int):
    record = required(session, Diary, diary_id)
    if record.trip_id != trip_id:
        raise HTTPException(404, '日记不存在或已删除')
    return record


def save_diary(record: Diary, payload: DiaryInput, session: Session):
    if payload.stay_ids:
        found = set(session.scalars(select(Stay.id).where(Stay.trip_id == record.trip_id, Stay.id.in_(payload.stay_ids))))
        if found != set(payload.stay_ids):
            raise HTTPException(422, '只能关联当前旅程中仍存在的停留记录')
    info = content_info(payload.body)
    media_ids = info['media_ids']
    if media_ids and set(session.scalars(select(Media.id).where(Media.id.in_(media_ids)))) != media_ids:
        raise HTTPException(422, '正文图片不存在，请重新上传后保存')
    for field, value in payload.model_dump(exclude={'stay_ids'}).items():
        setattr(record, field, value)
    record.word_count = info['word_count']
    record.has_content = info['has_content']
    record.updated_at = func.now()
    session.add(record)
    session.flush()
    session.execute(delete(DiaryStay).where(DiaryStay.diary_id == record.id))
    session.add_all(DiaryStay(diary_id=record.id, stay_id=identifier) for identifier in payload.stay_ids)
    session.commit()
    session.refresh(record)
    return diary_output(record, session)


@router.get('')
def list_diaries(trip_id: int, starred: bool | None = None, offset: int = Query(0, ge=0),
                 limit: int = Query(20, ge=1, le=100), session: Session = Depends(get_session)):
    required(session, Trip, trip_id)
    conditions = [Diary.trip_id == trip_id]
    if starred is not None:
        conditions.append(Diary.starred.is_(starred))
    total = session.scalar(select(func.count()).select_from(Diary).where(*conditions))
    records = session.scalars(select(Diary).where(*conditions).order_by(
        Diary.start_date.desc(), Diary.created_at.desc(), Diary.id.desc()).offset(offset).limit(limit))
    return page([diary_output(record, session) for record in records], total, offset, limit)


@router.post('', status_code=201)
def create_diary(trip_id: int, payload: DiaryInput, session: Session = Depends(get_session)):
    required(session, Trip, trip_id)
    return save_diary(Diary(trip_id=trip_id), payload, session)


@router.get('/{diary_id}')
def get_diary(trip_id: int, diary_id: int, session: Session = Depends(get_session)):
    return diary_output(required_diary(session, trip_id, diary_id), session)


@router.put('/{diary_id}')
def update_diary(trip_id: int, diary_id: int, payload: DiaryInput, session: Session = Depends(get_session)):
    return save_diary(required_diary(session, trip_id, diary_id), payload, session)


@router.delete('/{diary_id}', status_code=204)
def delete_diary(trip_id: int, diary_id: int, session: Session = Depends(get_session)):
    session.delete(required_diary(session, trip_id, diary_id))
    session.commit()
    return Response(status_code=204)

"""User ordered city rankings; historical entries retain their reasons."""
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import ConfigDict, Field, model_validator
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import City, Country, Ranking, RankingItem, Stay
from app.routes import city_output, get_session, page, required, valid_footprint
from app.schemas import Input

router = APIRouter(prefix='/api/rankings', tags=['rankings'])


class RankingItemInput(Input):
    model_config = ConfigDict(str_strip_whitespace=False)

    city_id: int = Field(gt=0)
    reason: str = Field(default='', max_length=2000)


class RankingInput(Input):
    name: str = Field(min_length=1, max_length=200)
    items: list[RankingItemInput] = Field(min_length=1, max_length=500)

    @model_validator(mode='after')
    def unique_cities(self):
        if len({item.city_id for item in self.items}) != len(self.items):
            raise ValueError('同一榜单不能重复添加城市')
        return self


def eligible_city():
    return select(Stay.id).where(Stay.city_id == City.id, valid_footprint()).exists()


def ranking_outputs(session: Session, records):
    """Fetch cities and live eligibility once for all listed rankings."""
    items = defaultdict(list)
    if records:
        rows = session.execute(select(RankingItem, City, Country, eligible_city()).select_from(RankingItem)
                               .join(City, RankingItem.city_id == City.id).join(Country)
                               .where(RankingItem.ranking_id.in_([record.id for record in records]))
                               .order_by(RankingItem.ranking_id, RankingItem.position))
        for item, city, country, eligible in rows:
            items[item.ranking_id].append({
                'city_id': item.city_id, 'reason': item.reason, 'position': item.position,
                'eligible': eligible, 'city': city_output(city, country),
            })
    return [{field: getattr(record, field) for field in ('id', 'name', 'updated_at')} | {
        'items': items[record.id],
    } for record in records]


def save_items(session: Session, ranking: Ranking, payload: RankingInput):
    previous_ids = set(session.scalars(select(RankingItem.city_id).where(RankingItem.ranking_id == ranking.id)))
    new_ids = {item.city_id for item in payload.items} - previous_ids
    if new_ids:
        eligible_ids = set(session.scalars(select(City.id).where(City.id.in_(new_ids), eligible_city())))
        if eligible_ids != new_ids:
            raise HTTPException(422, '只能新增当前计入足迹的已到访城市')
    ranking.name = payload.name
    ranking.updated_at = func.now()
    # Delete before inserting to avoid unique-position conflicts during swaps.
    # Both operations and the name change commit in the same transaction.
    session.execute(delete(RankingItem).where(RankingItem.ranking_id == ranking.id))
    session.add_all([RankingItem(ranking_id=ranking.id, city_id=item.city_id, reason=item.reason, position=position)
                     for position, item in enumerate(payload.items, 1)])
    session.commit()
    return ranking_outputs(session, [ranking])[0]


@router.get('')
def rankings(offset: int = Query(0, ge=0), limit: int = Query(30, ge=1, le=100),
             session: Session = Depends(get_session)):
    total = session.scalar(select(func.count()).select_from(Ranking))
    records = session.scalars(select(Ranking).order_by(Ranking.updated_at.desc(), Ranking.id.desc())
                              .offset(offset).limit(limit)).all()
    outputs = ranking_outputs(session, records)
    return page([record | {'item_count': len(record['items']), 'preview': record['items'][:3]}
                 for record in outputs], total, offset, limit)


@router.get('/{ranking_id}')
def get_ranking(ranking_id: int, session: Session = Depends(get_session)):
    return ranking_outputs(session, [required(session, Ranking, ranking_id)])[0]


@router.post('', status_code=201)
def create_ranking(payload: RankingInput, session: Session = Depends(get_session)):
    ranking = Ranking(name=payload.name)
    session.add(ranking)
    session.flush()
    return save_items(session, ranking, payload)


@router.put('/{ranking_id}')
def update_ranking(ranking_id: int, payload: RankingInput, session: Session = Depends(get_session)):
    ranking = session.scalar(select(Ranking).where(Ranking.id == ranking_id).with_for_update())
    if ranking is None:
        raise HTTPException(404, '记录不存在或已删除')
    return save_items(session, ranking, payload)


@router.delete('/{ranking_id}', status_code=204)
def delete_ranking(ranking_id: int, session: Session = Depends(get_session)):
    session.delete(required(session, Ranking, ranking_id))
    session.commit()
    return Response(status_code=204)

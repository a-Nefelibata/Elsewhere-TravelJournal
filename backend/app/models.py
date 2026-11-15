from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, Float, ForeignKey, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Country(Base):
    __tablename__ = 'countries'
    __table_args__ = (CheckConstraint("continent IN ('AF','AN','AS','EU','NA','OC','SA')", name='continent'),)

    code: Mapped[str] = mapped_column(String(2), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    continent: Mapped[str] = mapped_column(String(2))


class City(Base):
    __tablename__ = 'cities'
    __table_args__ = (
        CheckConstraint('latitude BETWEEN -90 AND 90', name='latitude'),
        CheckConstraint('longitude BETWEEN -180 AND 180', name='longitude'),
        CheckConstraint("length(btrim(name)) > 0", name='name'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(160))
    aliases: Mapped[list[str]] = mapped_column(JSONB, server_default='[]')
    region: Mapped[str | None] = mapped_column(String(160))
    country_code: Mapped[str] = mapped_column(ForeignKey('countries.code'), index=True)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    source_id: Mapped[str | None] = mapped_column(String(100), unique=True)


class Trip(Base):
    __tablename__ = 'trips'
    __table_args__ = (
        CheckConstraint('end_date >= start_date', name='dates'),
        CheckConstraint("length(btrim(name)) > 0", name='name'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    memory: Mapped[str | None] = mapped_column(Text)
    cover_media_id: Mapped[int | None] = mapped_column(ForeignKey('media.id', ondelete='SET NULL'))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Stay(Base):
    __tablename__ = 'stays'
    __table_args__ = (
        CheckConstraint('end_date >= start_date', name='dates'),
        CheckConstraint("status IN ('pending','visited')", name='status'),
        CheckConstraint("color IN ('pink','purple','blue','yellow','green','orange')", name='color'),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_id: Mapped[int] = mapped_column(ForeignKey('trips.id', ondelete='CASCADE'), index=True)
    city_id: Mapped[int] = mapped_column(ForeignKey('cities.id'), index=True)
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(10))
    include_in_footprint: Mapped[bool] = mapped_column()
    color: Mapped[str] = mapped_column(String(10), default='pink', server_default='pink')


class Diary(Base):
    __tablename__ = 'diaries'
    __table_args__ = (CheckConstraint('end_date >= start_date', name='dates'),)

    id: Mapped[int] = mapped_column(primary_key=True)
    trip_id: Mapped[int] = mapped_column(ForeignKey('trips.id', ondelete='CASCADE'), index=True)
    title: Mapped[str] = mapped_column(String(200), default='')
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    body: Mapped[dict] = mapped_column(JSONB)
    starred: Mapped[bool] = mapped_column(default=False)
    word_count: Mapped[int] = mapped_column(default=0)
    has_content: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class DiaryStay(Base):
    __tablename__ = 'diary_stays'

    diary_id: Mapped[int] = mapped_column(ForeignKey('diaries.id', ondelete='CASCADE'), primary_key=True)
    stay_id: Mapped[int] = mapped_column(ForeignKey('stays.id', ondelete='CASCADE'), primary_key=True)


class Media(Base):
    __tablename__ = 'media'

    id: Mapped[int] = mapped_column(primary_key=True)
    storage_key: Mapped[str] = mapped_column(String(80), unique=True)
    mime_type: Mapped[str] = mapped_column(String(30))
    byte_size: Mapped[int] = mapped_column()
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Ranking(Base):
    __tablename__ = 'rankings'
    __table_args__ = (CheckConstraint("length(btrim(name)) > 0", name='name'),)

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class RankingItem(Base):
    __tablename__ = 'ranking_items'
    __table_args__ = (
        UniqueConstraint('ranking_id', 'position', name='uq_ranking_items_ranking_position'),
        CheckConstraint('position > 0', name='position'),
        CheckConstraint('length(reason) <= 2000', name='reason'),
    )

    ranking_id: Mapped[int] = mapped_column(ForeignKey('rankings.id', ondelete='CASCADE'), primary_key=True)
    city_id: Mapped[int] = mapped_column(ForeignKey('cities.id'), primary_key=True)
    reason: Mapped[str] = mapped_column(Text, default='')
    position: Mapped[int] = mapped_column()

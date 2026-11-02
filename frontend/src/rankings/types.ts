import type { FootprintCity } from '../footprints/types'

export type RankingCity = Pick<FootprintCity, 'id' | 'name' | 'country_code' | 'country_name' | 'region' | 'aliases'>
export type RankingItem = { city_id: number; reason: string; position: number; eligible: boolean; city: RankingCity }
export type Ranking = { id: number; name: string; created_at: string; items: RankingItem[] }
export type RankingDraft = { name: string; items: RankingItem[] }

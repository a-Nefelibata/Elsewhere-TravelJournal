import type { Stay, Trip } from '../trips/types'

export type FootprintCity = { id: number; name: string; aliases?: string[]; region: string | null; country_code: string; country_name: string; latitude: number; longitude: number; visit_count: number; stay_days: number; trip_count: number }
export type FootprintCountry = { code: string; name: string; continent: string; city_count: number; visit_count: number; stay_days: number; trip_count: number; cities: FootprintCity[] }
export type Footprints = { summary: { country_count: number; city_count: number; trip_count: number }; countries: FootprintCountry[]; cities: FootprintCity[] }
export type Selection = { kind: 'country' | 'city'; id: string }
export type FootprintDetail = { country?: FootprintCountry; city?: FootprintCity; cities?: FootprintCity[]; visits: (Stay & { trip: Trip })[]; trips: Trip[]; diaries: { id: number; trip_id: number; title: string; start_date: string; end_date: string; starred: boolean }[] }

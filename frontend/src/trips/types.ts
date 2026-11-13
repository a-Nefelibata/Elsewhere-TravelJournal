import type { StayColor } from './stayColors'

export type Country = { code: string; name: string; continent: string }
export type City = { id: number; name: string; aliases: string[]; region: string | null; country_code: string; country_name: string; continent: string; latitude: number; longitude: number }
export type Trip = { id: number; name: string; start_date: string; end_date: string; memory: string | null; city_names: string[]; cover_media_id: number | null; cover_url: string | null }
export type Stay = { id: number; trip_id: number; city_id: number; start_date: string; end_date: string; status: 'pending' | 'visited'; include_in_footprint: boolean; footprint_active: boolean; color?: StayColor; city: City }
export type Page<T> = { items: T[]; total: number; offset: number; limit: number }
export type TripInput = { name: string; start_date: string; end_date: string; memory: string; cover_media_id: number | null }
export type StayInput = { city_id: number; start_date: string; end_date: string; status: 'pending' | 'visited'; include_in_footprint: boolean; color?: StayColor }
export type CityInput = { name: string; country_code: string; region: string; latitude: string; longitude: string }

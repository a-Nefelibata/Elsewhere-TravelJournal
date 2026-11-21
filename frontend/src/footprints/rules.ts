import { countryName } from '../trips/rules.ts'
import type { Selection } from './types.ts'

export function selectionFromParams(params: URLSearchParams): Selection | null {
  const city = params.get('city')
  if (city !== null) return /^\d+$/.test(city) && Number.isSafeInteger(Number(city)) && Number(city) > 0 ? { kind: 'city', id: String(Number(city)) } : null
  const country = params.get('country')
  return country && /^[a-zA-Z]{2}$/.test(country) ? { kind: 'country', id: country.toUpperCase() } : null
}

export function selectedParams(selection: Selection): URLSearchParams {
  return new URLSearchParams([[selection.kind, selection.id]])
}

type SearchPlace = { name: string; code?: string; country_code?: string; country_name?: string; region?: string | null; aliases?: string[] }
export function filterPlaces<T extends SearchPlace>(places: T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase()
  return places.filter((place) => {
    const code = place.code || place.country_code
    return [place.name, ...(place.aliases || []), place.region, place.country_name, code, code ? countryName(code, place.country_name || place.name) : ''].join(' ').toLocaleLowerCase().includes(needle)
  })
}

// Keep the paper preview clear of the map edges, including on small screens.
export function paperLabelPosition(x: number, y: number, width: number, height: number) {
  return { x: Math.max(12, Math.min(x + 14, width - 252)), y: Math.max(12, Math.min(y + 14, height - 122)) }
}

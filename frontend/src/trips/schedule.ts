export function addDays(date: string, count: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + count)
  return value.toISOString().slice(0, 10)
}

export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((day + 6) % 7))
}

export function weekSegment(start: string, end: string, week: string) {
  const last = addDays(week, 6)
  if (end < week || start > last) return null
  const left = start < week ? week : start
  const right = end > last ? last : end
  const day = (value: string) => Math.round((Date.parse(value) - Date.parse(week)) / 86400000)
  return { start: day(left), span: day(right) - day(left) + 1, before: start < week, after: end > last }
}

export function sortStays<T extends { id: number; start_date: string; end_date: string }>(stays: T[]): T[] {
  return [...stays].sort((a, b) => a.start_date.localeCompare(b.start_date) || a.end_date.localeCompare(b.end_date) || a.id - b.id)
}

export const SWIPE_WIDTH = 152
export function swipeOffset(initial: number, dx: number, dy: number): number | null {
  if (Math.abs(dy) > Math.abs(dx)) return null
  return Math.max(-SWIPE_WIDTH, Math.min(0, initial + dx))
}

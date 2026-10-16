export function snapshot(value: unknown): string {
  return JSON.stringify(value)
}

export function initialStatus(start: string, today: string): 'pending' | 'visited' {
  return start > today ? 'pending' : 'visited'
}

export function daysBetween(start: string, end: string): string[] {
  const days: string[] = []
  const current = new Date(`${start}T00:00:00Z`)
  const last = new Date(`${end}T00:00:00Z`)
  while (current <= last) {
    days.push(current.toISOString().slice(0, 10))
    current.setUTCDate(current.getUTCDate() + 1)
  }
  return days
}

const countries = new Intl.DisplayNames(['zh-Hans'], { type: 'region' })
export function countryName(code: string, fallback: string): string {
  if (code === 'AN') return '荷属安的列斯（AN，历史代码）'
  if (code === 'CS') return '塞尔维亚和黑山（CS，历史代码）'
  return countries.of(code) || fallback
}

export function dateRange(start: string, end: string): string {
  return start === end ? start : `${start} — ${end}`
}

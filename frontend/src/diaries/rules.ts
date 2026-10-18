import type { DiaryInput, DocNode } from './types.ts'

export function emptyDiary(today: string): DiaryInput {
  return { title: '', start_date: today, end_date: today, stay_ids: [], starred: false, body: { type: 'doc', content: [{ type: 'paragraph' }] } }
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, canonical(item)]))
  return value
}

export function diarySnapshot(diary: DiaryInput): string {
  return JSON.stringify(canonical({ title: diary.title, start_date: diary.start_date, end_date: diary.end_date, stay_ids: [...new Set(diary.stay_ids)].sort((a, b) => a - b), starred: diary.starred, body: diary.body }))
}

export function safeUrl(value: string): boolean {
  try { return ['http:', 'https:'].includes(new URL(value).protocol) } catch { return false }
}

export function moveBlock(blocks: DocNode[], index: number, direction: number): DocNode[] {
  const target = index + direction
  if (index < 0 || target < 0 || target >= blocks.length) return blocks
  const next = [...blocks]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

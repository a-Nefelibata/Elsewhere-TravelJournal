type Input = { name: string; items: { city_id: number; reason: string }[] }

export function rankingPayload(input: Input) {
  const name = input.name.trim()
  if (!name) throw new Error('请填写榜单名称。')
  if (!input.items.length) throw new Error('请至少选择一座城市。')
  return { name, items: input.items.map(({ city_id, reason }) => ({ city_id, reason })) }
}

// Compare only editable fields; eligibility is refreshed from the server.
export function rankingSnapshot(input: Input): string {
  return JSON.stringify({ name: input.name.trim(), items: input.items.map(({ city_id, reason }) => ({ city_id, reason })) })
}

export function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items
  const result = [...items]
  ;[result[index], result[target]] = [result[target], result[index]]
  return result
}

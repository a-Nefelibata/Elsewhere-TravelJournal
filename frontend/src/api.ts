export async function checkHealth(signal: AbortSignal): Promise<void> {
  const unavailable = '暂时无法连接服务，请检查后端并重试。'
  let response: Response
  try {
    response = await fetch('/api/health', { signal })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error(unavailable)
  }
  const body = await response.json().catch(() => null)
  if (!body || typeof body !== 'object') throw new Error(unavailable)
  if (!response.ok) {
    throw new Error(typeof body.message === 'string' ? body.message : unavailable)
  }
  if (body.status !== 'ok' || body.database !== 'connected') {
    throw new Error('服务尚未就绪，请检查数据库连接。')
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers: { ...(typeof options.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
      signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new Error('无法连接服务，请检查网络与后端后重试。')
  }
  if (response.status === 204) return undefined as T
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof body?.message === 'string' ? body.message : '服务请求失败，请稍后重试。')
  if (body === null) throw new Error('服务返回异常，请稍后重试。')
  return body as T
}

export async function allPages<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const items: T[] = []
  let total = Infinity
  while (items.length < total) {
    const result = await api<{ items: T[]; total: number }>(`${path}${path.includes('?') ? '&' : '?'}offset=${items.length}&limit=100`, { signal })
    items.push(...result.items)
    total = result.total
    if (!result.items.length) break
  }
  return items
}

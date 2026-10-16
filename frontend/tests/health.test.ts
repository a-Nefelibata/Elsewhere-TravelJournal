import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import { checkHealth } from '../src/api.ts'

test('health handles real HTTP success, database failure and a non-JSON proxy error', async (t) => {
  let fixture = { status: 200, body: '{"status":"ok","database":"connected"}' }
  const server = createServer((request, response) => {
    assert.equal(request.url, '/api/health')
    response.writeHead(fixture.status)
    response.end(fixture.body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const browserFetch = globalThis.fetch
  globalThis.fetch = (input, options) => browserFetch(new URL(String(input), `http://127.0.0.1:${address.port}`), options)
  try {
    await t.test('connected database succeeds', async () => {
      await checkHealth(new AbortController().signal)
    })
    await t.test('503 keeps the backend explanation', async () => {
      fixture = { status: 503, body: '{"status":"error","database":"unavailable","message":"数据库连接失败"}' }
      await assert.rejects(checkHealth(new AbortController().signal), { message: '数据库连接失败' })
    })
    await t.test('non-JSON proxy error has a useful explanation', async () => {
      fixture = { status: 500, body: '' }
      await assert.rejects(checkHealth(new AbortController().signal), { message: '暂时无法连接服务，请检查后端并重试。' })
    })
  } finally {
    globalThis.fetch = browserFetch
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})

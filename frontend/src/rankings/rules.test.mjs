import assert from 'node:assert/strict'
import test from 'node:test'
import { rankingPayload, rankingSnapshot, moveItem } from './rules.ts'

test('empty rankings are allowed and payload preserves old ineligible items and reasons', () => {
  assert.deepEqual(rankingPayload({ name: '  回忆  ', items: [] }), { name: '回忆', items: [] })
  assert.throws(() => rankingPayload({ name: '  ', items: [] }), /名称/)
  const draft = { name: '城市', items: [{ city_id: 7, reason: '旧理由', eligible: false }] }
  assert.deepEqual(rankingPayload(draft), { name: '城市', items: [{ city_id: 7, reason: '旧理由' }] })
})

test('manual ordering and snapshots detect edits made while a request is pending', () => {
  const draft = { name: '城市', items: [{ city_id: 1, reason: '甲' }, { city_id: 2, reason: '乙' }] }
  const submitted = rankingSnapshot(draft)
  assert.deepEqual(moveItem(draft.items, 1, -1).map(item => item.city_id), [2, 1])
  assert.deepEqual(moveItem(draft.items, 0, -1), draft.items)
  assert.equal(rankingSnapshot({ ...draft, items: moveItem(moveItem(draft.items, 1, -1), 0, 1) }), submitted)
  assert.notEqual(rankingSnapshot({ ...draft, name: '新名称' }), submitted)
  assert.equal(draft.items[0].city_id, 1)
})

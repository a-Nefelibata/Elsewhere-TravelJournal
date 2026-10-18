import assert from 'node:assert/strict'
import test from 'node:test'
import { diarySnapshot, emptyDiary, safeUrl, moveBlock } from '../src/diaries/rules.ts'

test('snapshot ignores key order and association order but tracks actual saved fields', () => {
  const a = { ...emptyDiary('2026-10-16'), stay_ids: [3, 1] }
  const b = { ...a, body: { content: [{ type: 'paragraph' }], type: 'doc' }, stay_ids: [1, 3] }
  assert.equal(diarySnapshot(a), diarySnapshot(b))
  assert.notEqual(diarySnapshot({ ...a, starred: true }), diarySnapshot(a))
  assert.notEqual(diarySnapshot({ ...a, body: { type: 'doc', content: [{ type: 'image', attrs: { mediaId: 1, caption: '海边' } }] } }), diarySnapshot(a))
})

test('save acknowledges the submitted snapshot while edits made during saving remain dirty', () => {
  const submitted = { ...emptyDiary('2026-10-16'), title: '提交时' }
  const current = { ...submitted, title: '保存期间继续写' }
  const saved = diarySnapshot(submitted)
  assert.notEqual(diarySnapshot(current), saved)
  assert.equal(diarySnapshot({ ...current, title: '提交时' }), saved)
})

test('external links accept only http(s); block movement preserves all content and captions', () => {
  assert.equal(safeUrl('https://example.com/map'), true)
  assert.equal(safeUrl('javascript:alert(1)'), false)
  assert.equal(safeUrl('//example.com'), false)
  const blocks = [{ type: 'paragraph' }, { type: 'image', attrs: { mediaId: 5, caption: '保留说明' } }, { type: 'placeCard', attrs: { name: '海边' } }]
  assert.deepEqual(moveBlock(blocks, 1, -1), [blocks[1], blocks[0], blocks[2]])
  assert.deepEqual(moveBlock(blocks, 0, -1), blocks)
})

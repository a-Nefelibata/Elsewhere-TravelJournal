import assert from 'node:assert/strict'
import test from 'node:test'
import { countryName, daysBetween, initialStatus, snapshot } from '../src/trips/rules.ts'

test('future defaults pending and today stays visited', () => {
  assert.equal(initialStatus('2026-10-15', '2026-10-14'), 'pending')
  assert.equal(initialStatus('2026-10-14', '2026-10-14'), 'visited')
})
test('date timeline includes both ends across leap day', () => {
  assert.deepEqual(daysBetween('2024-02-28', '2024-03-01'), ['2024-02-28', '2024-02-29', '2024-03-01'])
})
test('snapshot returns clean after reverting edits', () => {
  const initial = snapshot({ name: '旅程', start_date: '2026-01-01' })
  assert.notEqual(snapshot({ name: '旅程改', start_date: '2026-01-01' }), initial)
  assert.equal(snapshot({ name: '旅程', start_date: '2026-01-01' }), initial)
})
test('historic directory codes keep their own identity', () => {
  assert.equal(countryName('AN', 'Netherlands Antilles'), '荷属安的列斯（AN，历史代码）')
  assert.equal(countryName('CS', 'Serbia and Montenegro'), '塞尔维亚和黑山（CS，历史代码）')
})

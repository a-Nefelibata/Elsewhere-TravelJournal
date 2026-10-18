import assert from 'node:assert/strict'
import test from 'node:test'
import { addDays, weekStart, weekSegment, sortStays, swipeOffset } from '../src/trips/schedule.ts'

test('calendar week starts Monday and crosses year/month/leap boundaries without UTC shifts', () => {
  assert.equal(weekStart('2026-01-01'), '2025-12-29')
  assert.equal(addDays('2024-02-28', 2), '2024-03-01')
  assert.equal(addDays('2025-12-31', 1), '2026-01-01')
})
test('a cross-week visit is one clipped inclusive segment per week', () => {
  assert.deepEqual(weekSegment('2026-09-27', '2026-10-07', '2026-09-28'), { start: 0, span: 7, before: true, after: true })
  assert.deepEqual(weekSegment('2026-09-27', '2026-10-07', '2026-10-05'), { start: 0, span: 3, before: true, after: false })
  assert.equal(weekSegment('2026-09-20', '2026-09-21', '2026-09-28'), null)
  assert.deepEqual(weekSegment('2026-09-29', '2026-09-29', '2026-09-28'), { start: 1, span: 1, before: false, after: false })
})
test('arrival order keeps repeated visits and stable same-day ties', () => {
  const stays = [
    { id: 1, start_date: '2026-10-04', end_date: '2026-10-05' },
    { id: 3, start_date: '2026-10-01', end_date: '2026-10-02' },
    { id: 2, start_date: '2026-10-01', end_date: '2026-10-02' },
  ]
  assert.deepEqual(sortStays(stays).map((s) => s.id), [2, 3, 1])
  assert.equal(stays[0].id, 1)
})
test('horizontal swipe clamps left reveal and ignores vertical scroll and tiny movements', () => {
  assert.equal(swipeOffset(0, -110, 10), -110)
  assert.equal(swipeOffset(0, -300, 0), -152)
  assert.equal(swipeOffset(0, 70, 0), 0)
  assert.equal(swipeOffset(0, -20, 70), null)
  assert.equal(swipeOffset(-152, 100, 0), -52)
})

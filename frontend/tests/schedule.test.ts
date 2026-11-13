import assert from 'node:assert/strict'
import test from 'node:test'
import { addDays, weekStart, weekSegment, sortStays, swipeOffset, calendarWeeks } from '../src/trips/schedule.ts'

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

test('trip calendar uses the minimum complete weeks even with no stays', () => {
  assert.deepEqual(calendarWeeks('2026-09-30', '2026-10-12', []).map((row) => row.week), ['2026-09-28', '2026-10-05', '2026-10-12'])
  assert.equal(calendarWeeks('2026-09-28', '2026-10-04', []).length, 1)
  assert.equal(calendarWeeks('2026-10-04', '2026-10-05', []).length, 2)
})

test('overlapping inclusive stays occupy distinct lanes and continue across weeks', () => {
  const stays = [
    { id: 1, start_date: '2026-09-30', end_date: '2026-10-07' },
    { id: 2, start_date: '2026-10-02', end_date: '2026-10-02' },
    { id: 3, start_date: '2026-10-02', end_date: '2026-10-06' },
    { id: 4, start_date: '2026-10-03', end_date: '2026-10-03' },
  ]
  const weeks = calendarWeeks('2026-09-30', '2026-10-07', stays)
  assert.equal(weeks[0].lanes, 3)
  assert.deepEqual(weeks[0].bars.map((bar) => [bar.stay.id, bar.lane]), [[1, 0], [2, 1], [3, 2], [4, 1]])
  assert.deepEqual(weeks[1].bars[0].segment, { start: 0, span: 3, before: true, after: false })
  assert.equal(weeks[0].bars[0].segment.after, true)
  for (const { bars } of weeks) {
    for (let i = 0; i < bars.length; i++) {
      for (const other of bars.slice(i + 1)) {
        const bar = bars[i]
        if (bar.lane === other.lane) assert.ok(bar.segment.start + bar.segment.span <= other.segment.start)
      }
    }
  }
})
test('horizontal swipe clamps left reveal and ignores vertical scroll and tiny movements', () => {
  assert.equal(swipeOffset(0, -110, 10), -110)
  assert.equal(swipeOffset(0, -300, 0), -152)
  assert.equal(swipeOffset(0, 70, 0), 0)
  assert.equal(swipeOffset(0, -20, 70), null)
  assert.equal(swipeOffset(-152, 100, 0), -52)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { paperLabelPosition } from '../src/footprints/rules.ts'

test('paper labels remain inside narrow maps and flip above markers near the bottom', () => {
  assert.deepEqual(paperLabelPosition(990, 490, 1000, 500), { x: 748, y: 378 })
  assert.deepEqual(paperLabelPosition(2, 2, 220, 260), { x: 12, y: 16 })
  assert.deepEqual(paperLabelPosition(300, 150, 1000, 500), { x: 314, y: 164 })
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { tumble } from './tumble.js'

test('beans stay inside the drum and each lap joins up with the next', () => {
  for (const heat of [0, 0.5, 1]) {
    for (let lap = 0; lap < 1; lap += 0.01) {
      const { x, y } = tumble(lap, 1, 1, heat, {})
      assert.ok(Math.hypot(x, y) <= 1.0001, `outside at lap ${lap}, heat ${heat}`)
    }
    const end = tumble(0.99999, 1, 1, heat, {}), start = tumble(0, 1, 1, heat, {})
    assert.ok(Math.hypot(end.x - start.x, end.y - start.y) < 0.01)
    assert.ok(Math.abs(Math.cos(end.roll) - Math.cos(start.roll)) < 0.01)
  }
})

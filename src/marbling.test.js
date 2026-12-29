import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_POINTS, area, createMarble, squeeze, unsqueeze } from './marbling.js'

const close = (a, b, slack) => assert.ok(Math.abs(a - b) < slack, `${a} is not close to ${b}`)

test('a new drop pushes older ones outwards and keeps the difference in area', () => {
  const marble = createMarble()
  marble.drop(0, 0, 0.2, 1)
  marble.drop(0, 0, 0.1, 0)
  const [old, fresh] = marble.drops
  close(Math.hypot(old.points[0], old.points[1]), Math.hypot(0.2, 0.1), 1e-5)
  close(area(old.points) - area(fresh.points), Math.PI * 0.04, 1e-3)
})

test('dragging moves what is under the spoon and leaves the far side alone', () => {
  const marble = createMarble()
  marble.drop(0, 0, 0.05, 1)
  marble.drop(0.8, 0, 0.05, 1)
  marble.drag(0, 0, 0, 0.2, 0.1)
  assert.ok(Math.max(...marble.drops[0].points) > 0.1)
  const far = marble.drops[1].points
  for (let i = 0; i < far.length; i += 2) close(Math.hypot(far[i] - 0.8, far[i + 1]), 0.05, 1e-3)
})

test('a very long drawing stays within its budget', () => {
  const marble = createMarble()
  for (let i = 0; i < 1500; i++) marble.drop(Math.cos(i / 9) * 0.6, Math.sin(i / 14) * 0.6, 0.05, i % 2)
  marble.drag(0, 0, 0.01, 0, 0.1)
  assert.ok(marble.size() <= MAX_POINTS, `${marble.size()} points`)
  assert.ok(marble.drops.every(({ points }) => points.every(Number.isFinite)))
})

test('squeezing against the cup wall can be undone', () => {
  for (const r of [0, 0.5, 0.7, 0.8, 0.9]) close(unsqueeze(squeeze(r)), r, 1e-9)
  assert.ok(squeeze(50) < 1)
})

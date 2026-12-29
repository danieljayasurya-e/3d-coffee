import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULTS, describe, emptyRecipe, finish } from './recipe.js'

test('an untouched recipe finishes as the default cup', () => {
  assert.deepEqual(finish(emptyRecipe()), { ...DEFAULTS })
})

test('zero is a real choice, not a skipped step', () => {
  assert.equal(finish({ ...emptyRecipe(), roast: 0 }).roast, 0)
  assert.equal(describe({ ...emptyRecipe(), roast: 0 })[0][1], 'Light')
})

test('labels cover both ends of each range', () => {
  assert.equal(describe({ roast: 1, water: 1, art: 'x' }).map((r) => r[1]).join(), 'Dark,Long and gentle,Your drawing')
  assert.equal(describe({ roast: 0.5, water: 0, art: null }).map((r) => r[1]).join(), 'Medium,Short and strong,Nothing drawn yet')
})

test('skipped steps say so', () => {
  assert.deepEqual(describe(emptyRecipe()).map((r) => r[1]), ['Not chosen yet', 'Not poured yet', 'Nothing drawn yet'])
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { bring } from './hold.js'

test('the near rim stays on the lips however far the cup tips', () => {
  const cup = new THREE.Group(), lips = new THREE.Vector3(0.1, 1.4, 1)
  cup.scale.setScalar(0.82)
  for (const tilt of [0, 0.34, 0.8]) {
    bring(cup, lips, 0.5, tilt, 0)
    cup.updateMatrixWorld(true)
    assert.ok(cup.localToWorld(new THREE.Vector3(0, 0.089, -0.064)).distanceTo(lips) < 1e-9)
  }
})

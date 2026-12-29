import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Actor } from './people.js'

const LAYOUT = [['hips', null, 0, 1], ['spine', 'hips', 0, 0.1], ['chest', 'spine', 0, 0.2], ['neck', 'chest', 0, 0.15], ['head', 'neck', 0, 0.08],
  ...[['left', -1], ['right', 1]].flatMap(([side, out]) => [
    [`${side}Shoulder`, 'chest', out * 0.03, 0.1], [`${side}UpperArm`, `${side}Shoulder`, out * 0.1, 0], [`${side}LowerArm`, `${side}UpperArm`, out * 0.22, 0.01], [`${side}Hand`, `${side}LowerArm`, out * 0.25, -0.02], [`${side}UpperLeg`, 'hips', out * 0.08, 0],
  ])]

/** A bare skeleton with the same rest pose as the real models. */
function stick() {
  const scene = new THREE.Group()
  const bones = {}
  for (const [name, parent, x, y] of LAYOUT) {
    bones[name] = new THREE.Object3D()
    bones[name].position.set(x, y, 0)
    ;(bones[parent] ?? scene).add(bones[name])
  }
  scene.rotation.y = Math.PI
  return new Actor({ scene, humanoid: { getNormalizedBoneNode: (n) => bones[n] ?? null }, lookAt: {}, expressionManager: { setValue() {} }, update() {} })
}
const wrist = (actor, side) => actor.bone(`${side}Hand`).getWorldPosition(new THREE.Vector3())

test('a hand lands exactly on what it touches, however the body leans and turns', () => {
  const actor = stick()
  actor.root.position.set(0.4, 0, -0.2)
  actor.root.rotation.y = 0.6
  actor.lean.set(0.2, 0.1, 0.05)
  const target = new THREE.Vector3(0.6, 1.25, 0.1)
  actor.touch('left', target, new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0))
  actor.update(1, 1 / 60)
  assert.ok(wrist(actor, 'left').distanceTo(target) < 1e-4)
})

test('something out of reach straightens the arm instead of stretching it', () => {
  const actor = stick()
  actor.touch('right', new THREE.Vector3(-3, 1.4, 2), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0))
  actor.update(1, 1 / 60)
  const reach = wrist(actor, 'right').distanceTo(actor.bone('rightUpperArm').getWorldPosition(new THREE.Vector3()))
  assert.ok(reach > 0.46 && reach < 0.47)
})

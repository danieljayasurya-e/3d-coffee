import * as THREE from 'three'
import { CUP_R, createCup, lathe, paint, solid, v } from '../props.js'
import { ramp } from '../maths.js'
import { createSteam } from './cafe-set.js'

const CUP = 12                    // a cup this many times too big
const STEP = 0.16                 // how high they stand inside it
const LEAP = 0.3                  // a move this big in one frame is a jump in the scroll, not sailing
const SETTLE = 60                 // steps that let hair fall into place before anyone sees it
export const BOAT = { draught: 0.34, radius: CUP_R * CUP }

function teaspoon() {
  const metal = new THREE.MeshPhysicalMaterial({ color: '#F6D7A8', roughness: 0.25, metalness: 0.6, clearcoat: 1 })
  const spoon = new THREE.Group()
  const path = new THREE.CatmullRomCurve3([v(0, -0.6, 0), v(0, 0, 0), v(0, 0.42, 0.03), v(0, 0.62, 0.02)])
  const handle = solid(new THREE.TubeGeometry(path, 30, 0.026, 10), metal)
  const end = solid(new THREE.SphereGeometry(0.075, 24, 16), metal, 0, 0.67, 0.02)
  end.scale.set(1, 1.5, 0.4)
  spoon.add(handle, end)
  return spoon
}

/** The big cup, its red stripe and the spoon they row with. */
function hull() {
  const cup = createCup(new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, emissive: '#FFF3EC', emissiveIntensity: 0.3, envMapIntensity: 0.7 }))
  cup.coffee.visible = false
  cup.scale.setScalar(CUP)
  cup.rotation.y = 0.95
  const boat = new THREE.Group()
  const stripe = lathe([[0.0620, 0.0565], [0.0637, 0.0575], [0.0652, 0.0660], [0.0664, 0.0745], [0.0650, 0.0755]].map(([r, h]) => [r * CUP, h * CUP]), paint('#B80F2E', 0.35), 0, 0, 0, 64)
  const spoon = teaspoon()
  spoon.position.set(-0.60, 0.95, 0.20)
  spoon.rotation.set(-0.1, 0.5, 0.82)
  boat.add(cup, stripe, spoon)
  return boat
}

/** The couple afloat. Everything here is in the boat's own metres; the sea scales and rocks the group. */
export function createBoat({ her, him }) {
  const group = hull()
  const drink = createCup(), steam = createSteam()
  drink.add(steam)
  group.add(drink)
  const middle = v(0, 0, 0), hand = v(0, 0, 0), look = v(0, 0, 0), shoulder = v(0, 0, 0), last = v(0, 0, 0)

  /** The café owns these two as well, so they come aboard again on every visit. */
  function board() {
    if (her.root.parent === group) return false
    group.add(her.root, him.root)
    return true
  }

  /** Hair and sleeves swing in world units, so the pose is worked out at life size and enlarged afterwards. */
  function pose(p, time, dt, sight) {
    const size = group.scale.x
    group.scale.setScalar(1)
    group.position.divideScalar(size)
    const arrived = board() || last.distanceTo(group.position) > LEAP
    last.copy(group.position)
    look.copy(sight).divideScalar(size)
    const cheer = ramp(p, 0.42, 0.62)
    her.stand(-0.21, 0.24, 0.16)
    him.stand(0.21, 0.16, -0.12)
    her.root.position.y = him.root.position.y = STEP
    drink.position.set(-0.13, 1.17 + 0.012 * Math.sin(time * 1.2), 0.58)
    drink.rotation.y = 0.9
    group.updateWorldMatrix(true, true)

    her.lean.set(0.02, 0.05, -0.09)
    him.lean.set(0.02, -0.05, 0.10)
    drink.getWorldPosition(middle)
    middle.y += 0.045
    her.cradle(middle, CUP_R)
    her.bone('leftUpperArm').getWorldPosition(shoulder)
    him.touch('right', shoulder.add(hand.set(0.03, 0.07, -0.02)), v(0.8, -0.1, -0.5), v(0.2, -0.9, -0.4))
    wave(him, cheer, time)
    // they set each other off laughing. Half a laugh looks like a grimace, so it switches quickly
    for (const [actor, turn] of [[her, 1.2], [him, 0.2]]) {
      const laugh = cheer * ramp(Math.sin(time * 0.6 + turn), 0, 0.14)
      actor.mood.happy = laugh
      actor.mood.relaxed = 1 - laugh
      actor.lookAt(look, arrived ? 10 : dt)
      actor.update(time, dt)
    }
    if (arrived) {
      for (const { vrm: { springBoneManager: hair } } of [her, him]) {
        hair.reset()
        for (let i = 0; i < SETTLE; i++) hair.update(1 / 60)
      }
    }
    steam.material.uniforms.time.value = time
    group.scale.setScalar(size)
    group.position.multiplyScalar(size)
  }

  /** His free arm: resting on the rim, then up and waving. */
  function wave(actor, up, time) {
    const side = actor.hands.left
    const swing = Math.sin(time * 5.2) * 0.075 * up
    const shoulderAt = actor.boneAt('leftUpperArm')
    side.at.copy(shoulderAt).add(hand.set(-0.20 - swing, -0.20 + 0.42 * up, -0.17 - 0.04 * up))
    side.fingers.set(-0.2 - swing * 4, -0.1 + 1.1 * up, -0.6 * (1 - up))
    side.palm.set(0.1, -1 + up, -up - 0.05)
    side.curl = 0.4 - 0.32 * up
  }
  return { group, pose }
}

import * as THREE from 'three'
import { mix, ramp } from '../maths.js'
import { createCup, v } from '../props.js'
import { cremaMap, createWisp } from './cup-dressing.js'
import { grip } from './hold.js'

const MEET = v(0.20, 1.19, 0.27)        // where the barista offers the cup
const CHEST = v(-0.095, 1.075, 0.345)   // where she brings it home to
const COUNTERTOP = v(0.335, 1.012, 0.10)
const SURFACE = 0.078                   // coffee, above the foot of the cup
const NOTICE = 1.6                      // seconds everyone watches a moving cursor
const HERS = 0.62

/** The café at the counter: a cup changes hands, then the camera dives into it. */
export function createHandover({ camera, canvas }, { her, him, barista }, pointer) {
  const cup = createCup(undefined, new THREE.MeshLambertMaterial({ map: cremaMap() }))
  const steam = createWisp()
  cup.add(steam)
  const mouse = pointer.clone()
  const path = new THREE.CubicBezierCurve3()
  const look = v(0, 0, 0), spot = v(0, 0, 0), eye = v(0, 0, 0)
  let noticed = 0, drift = 0

  function pose(p) {
    const given = ramp(p, 0.05, 0.27)
    her.stand(-0.26, 0.10, HERS)
    him.stand(-0.64, -0.14, 0.42)
    barista.stand(0.535, -0.014, -0.66, 0.95)
    cup.position.copy(MEET)
    barista.lean.set(0.22 - 0.16 * ramp(p, 0.16, 0.36), 0, 0)
    grip(barista, cup)
    barista.relax(ramp(p, 0.13, 0.36))
    settleOnCounter(ramp(p, 0.15, 0.36))
    cup.position.lerp(CHEST, given)
    cup.position.y -= Math.sin(given * Math.PI) * 0.018
    cup.rotation.set(0, mix(0.9, HERS + 0.35, given), 0)
    her.lean.set(0.05, 0, 0)
    grip(her, cup, { open: 1 - ramp(p, 0.10, 0.27) })
    him.lean.set(0.03, 0, -0.05 - 0.03 * given)
    him.rest('right')
    him.touch('left', v(-0.33, 1.20, -0.09), v(-0.8, 0.15, -0.55), v(0.3, 0, -1))
    Object.assign(her.mood, { happy: 0, relaxed: mix(0.55, 0.95, given), blink: 0 })
    Object.assign(him.mood, { happy: 0, relaxed: mix(0.55, 0.85, given), blink: 0 })
    Object.assign(barista.mood, { happy: 0, relaxed: mix(0.55, 1, given), blink: 0 })
  }

  /** The barista's near hand comes to rest on the counter instead of sinking through it. */
  function settleOnCounter(amount) {
    const hand = barista.hands.right
    const { at, fingers, palm } = { at: hand.at.clone(), fingers: hand.fingers.clone(), palm: hand.palm.clone() }
    barista.touch('right', COUNTERTOP, v(0.35, -0.12, -1), v(0, -1, 0.1))
    hand.at.lerpVectors(at, hand.at, amount)
    hand.at.y += Math.sin(amount * Math.PI) * 0.05
    hand.fingers.lerpVectors(fingers.normalize(), hand.fingers, amount)
    hand.palm.lerpVectors(palm.normalize(), hand.palm, amount)
  }

  /** Everyone cheats a little toward the audience, as actors do, until the cup arrives. */
  function sight(p, dt) {
    if (!mouse.equals(pointer)) noticed = NOTICE
    mouse.copy(pointer)
    noticed = Math.max(0, noticed - dt)
    const given = ramp(p, 0.08, 0.24)
    spot.set(pointer.x * 1.5 + 0.4, 1.4 + pointer.y * 0.8, 2.4)
    const views = [
      [her, v(0.75, 1.40, 1.5).lerp(v(0.18, 1.02, 0.95), given)],
      [him, v(0.42, 1.34, 1.6).lerp(v(0.02, 1.16, 0.62), given)],
      [barista, v(-0.15, 1.40, 1.5).lerp(v(-0.2, 1.36, 0.9), given)],
    ]
    for (const [actor, view] of views) actor.lookAt(noticed && p < 0.3 ? spot : view, dt)
  }

  function film(p, dt) {
    const wide = camera.aspect > 1.05
    const fall = ramp(p, 0.33, 0.93)
    const home = wide ? 0.02 : -0.03
    drift += (pointer.x * 0.08 - drift) * Math.min(1, dt * 3)
    const { x, y, z } = cup.position
    path.v0.set(home + drift, wide ? 1.42 : 1.6, wide ? 3.5 : 6.3)
    path.v1.set(home + drift + 0.25, wide ? 2.1 : 2.5, wide ? 2.6 : 4.2)
    path.v2.set(x + 0.02, y + 0.95, z + 0.10)
    path.v3.set(x, y + SURFACE + 0.066 - 0.010 * ramp(p, 0.93, 1), z + 0.002)
    camera.position.copy(path.getPoint(fall, eye))
    look.set(home, wide ? 1.20 : 1.72, 0).lerp(spot.set(x, y + SURFACE, z), ramp(p, 0.33, 0.58))
    camera.fov = wide ? 27 : 33
    const w = canvas.clientWidth, h = canvas.clientHeight
    camera.setViewOffset(w, h, wide ? -w * 0.195 * (1 - ramp(p, 0.44, 0.68)) : 0, 0, w, h)     // the left belongs to the headline
    camera.up.set(0, 1, 0)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
  }

  function update(p, time, dt) {
    pose(p)
    sight(p, dt)
    film(p, dt)
    steam.set(time, 1 - ramp(p, 0.42, 0.66))
    cup.coffee.rotation.z = p * 1.6 + time * 0.05
  }
  return { props: [cup], update }
}

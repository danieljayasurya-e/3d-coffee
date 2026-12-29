import * as THREE from 'three'
import { art } from '../art.js'
import { mix, ramp } from '../maths.js'
import { createCup, paint, v } from '../props.js'
import { finish, onChoice, recipe } from '../recipe.js'
import { createWisp } from './cup-dressing.js'
import { bring, grip, lips } from './hold.js'
import { createAir } from './petals.js'

const HEART = v(0.30, 1.38, 1.0)        // between their two faces
const SIZE = 0.82                       // daintier than the hero cup, so faces stay in view behind it
const HIS = { x: 0.505, z: 0.96, turn: -0.34, chest: 1.215, late: 0.035, beam: 0.12, wake: 1 }
const HERS = { x: 0.115, z: 1.02, turn: 0.36, chest: 1.115, late: 0, beam: 0.38, wake: 0 }

/** The couple, close up: they breathe it in, drink, and light up. */
export function createSip({ camera, canvas }, { her, him, barista }, pointer) {
  const latte = new THREE.CanvasTexture(art)
  art.addEventListener('paint', () => { latte.needsUpdate = true })
  latte.colorSpace = THREE.SRGBColorSpace
  latte.anisotropy = 8
  onChoice(() => { latte.needsUpdate = true })
  const surface = paint('#FFFFFF', 0.45, { map: latte })
  const pair = [[her, HERS], [him, HIS]].map(([actor, place]) => {
    const cup = createCup(undefined, surface), steam = createWisp()
    cup.scale.setScalar(SIZE)
    cup.add(steam)
    return { actor, place, cup, steam }
  })
  const air = createAir(camera, HEART)
  const drift = new THREE.Vector2()
  const look = v(0, 0, 0)

  function drink({ actor, place, cup, steam }, p, time) {
    const q = p - place.late
    const lift = ramp(q, 0.02, 0.30), sip = ramp(q, 0.32, 0.45), done = ramp(q, 0.62, 0.80)
    const near = lift * (1 - done), at = sip * (1 - done), joy = ramp(q, 0.66, 0.86)
    const side = Math.sign(place.x - HEART.x)
    const turn = place.turn * (1 + 0.4 * near)       // three quarter view while drinking, so the cup hides less of the face
    actor.stand(place.x, place.z, turn)
    actor.lean.set(0.04 + at * -0.05 + near * 0.05, 0, side * -mix(0.05, 0.17, joy))
    const ahead = v(Math.sin(turn), 0, Math.cos(turn))
    const mouth = lips(actor)
    const rest = v(place.x, place.chest, place.z).addScaledVector(ahead, 0.23)
    const breathe = mouth.clone().addScaledVector(ahead, 0.075).add(v(0, -0.085, 0))
    const rim = rest.lerp(breathe, near).lerp(mouth, at)
    bring(cup, rim, turn, at * 0.34 - (1 - near) * 0.18, -0.5 * side)
    grip(actor, cup, { pitch: near * 0.45 + at * 0.45 })
    steam.set(time, 1 - at * 0.75)
    const happy = joy * place.beam
    const shut = ramp(q, 0.30, 0.40) * (1 - place.wake * ramp(q, 0.74, 0.84))      // eyes close with the first taste
    if (shut > 0.5) actor.nextBlink = 1               // no stray blinks on closed eyes
    // the happy face closes the eyes too, and both at once would fold the lids
    Object.assign(actor.mood, { happy, relaxed: mix(0.7, 1, joy) - happy, blink: shut * (1 - happy) })
    return joy
  }

  function film(p, dt) {
    const wide = camera.aspect > 1.05
    drift.lerp(pointer, Math.min(1, dt * 3))
    const down = 1 - ramp(p, -0.5, 0.3)             // starts a little above, looking into the cups
    const w = canvas.clientWidth, h = canvas.clientHeight
    camera.fov = wide ? 27 : 33
    camera.position.set(HEART.x + drift.x * 0.07, 1.46 + down * 0.38 + drift.y * 0.03, HEART.z + (wide ? 1.76 : 2.3) + down * 0.12)
    look.set(HEART.x, wide ? 1.385 : 1.37, HEART.z)
    camera.setViewOffset(w, h, wide ? -w * 0.18 : 0, wide ? 0 : -h * 0.12, w, h)
    camera.up.set(0, 1, 0)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  function update(p, time, dt) {
    const [hers, his] = pair.map((one) => drink(one, p, time))
    barista.stand(1.16, -0.95, -0.42, 0.95)
    barista.lean.set(0.02, 0, 0.05)
    barista.rest('left')
    barista.rest('right')
    Object.assign(barista.mood, { happy: 0, relaxed: 1, blink: 0 })
    barista.lookAt(v(0.6, 1.4, 1.2), dt)
    her.lookAt(pair[0].cup.position.clone().lerp(v(0.46, 1.42, 1.9), hers), dt)
    him.lookAt(pair[1].cup.position.clone().lerp(v(0.02, 1.30, 1.6), his), dt)
    film(p, dt)
    air.update(finish(recipe).roast, 0.3 + 0.7 * ramp(p, 0.55, 0.85), ramp(p, -0.3, -0.05) * (1 - ramp(p, 0.95, 1.08)), time)
  }
  return { props: [...pair.map(({ cup }) => cup), ...air.meshes], update, refresh: () => { latte.needsUpdate = true } }
}

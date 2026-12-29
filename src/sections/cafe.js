import * as THREE from 'three'
import { finish, recipe } from '../recipe.js'
import { fuse, lights, room } from './cafe-set.js'
import { createHandover } from './handover.js'
import { createSip } from './sip.js'

const JUMP = 0.25            // further than this in one frame is a cut, not a scroll
const DAY = { key: '#FFF6EE', keyPower: 2.6, sky: '#FFFFFF', ground: '#F0A0A8', fill: 0.95, window: '#FFFFFF' }
/** Light for a light, a medium and a dark roast: late morning, golden hour, lamplight. */
const ROASTS = [
  { key: '#FFFDF4', keyPower: 2.9, sky: '#FFFFFF', ground: '#FFC4C4', fill: 1.15, window: '#FFFFFF' },
  { key: '#FFE6D2', keyPower: 2.7, sky: '#FFE9E6', ground: '#F0909C', fill: 0.95, window: '#FFD9CC' },
  { key: '#FFC58C', keyPower: 1.65, sky: '#FFD2AE', ground: '#8E2C34', fill: 0.6, window: '#FF9A52' },
]

export function createCafe(stage, people, pointer) {
  const scene = stage.addScene(0.38)
  scene.background = new THREE.Color('#B80F2E')
  const cast = [people.her, people.him, people.barista]
  const set = room()
  const sky = set.children.find((mesh) => mesh.material.map)
  const [key, aim, fill] = lights()
  scene.add(fuse(set), key, aim, fill, ...cast.map(({ root }) => root))
  const parts = { handover: createHandover(stage, people, pointer), sip: createSip(stage, people, pointer) }
  for (const { props } of Object.values(parts)) scene.add(...props)
  let now = null, last = 0

  const tint = new THREE.Color()
  function light(from, to, t) {
    key.color.set(from.key).lerp(tint.set(to.key), t)
    fill.color.set(from.sky).lerp(tint.set(to.sky), t)
    fill.groundColor.set(from.ground).lerp(tint.set(to.ground), t)
    sky.material.color.set(from.window).lerp(tint.set(to.window), t)
    key.intensity = THREE.MathUtils.lerp(from.keyPower, to.keyPower, t)
    fill.intensity = THREE.MathUtils.lerp(from.fill, to.fill, t)
  }

  function arrive(part) {
    for (const actor of cast) {
      if (actor.root.parent !== scene) scene.add(actor.root)
      actor.root.visible = true
    }
    for (const other of Object.values(parts)) for (const prop of other.props) prop.visible = other === part
    part.refresh?.()
  }
  function play(part, p, time, dt) {
    const cut = part !== now || Math.abs(p - last) > JUMP || cast.some(({ root }) => root.parent !== scene)
    if (cut) arrive(part)
    // a cut needs a few passes: cups follow lips, and lips follow the pose
    for (let i = cut ? 4 : 1; i > 0; i--) {
      part.update(p, time, cut ? 0.25 : dt)
      for (const actor of cast) actor.update(time, cut ? 0.001 : dt)
    }
    if (cut) settle()
    ;[now, last] = [part, p]
  }
  /** Lets hair fall into place before anyone sees it. */
  function settle() {
    for (const { vrm: { springBoneManager: hair } } of cast) {
      hair.reset()
      for (let i = 0; i < 60; i++) hair.update(1 / 60)
    }
  }

  function handover(p, time, dt) {
    light(DAY, DAY, 0)
    play(parts.handover, p, time, dt)
  }
  function sip(p, time, dt) {
    const roast = finish(recipe).roast * 2
    const step = Math.min(1, Math.floor(roast))
    light(ROASTS[step], ROASTS[step + 1], roast - step)
    play(parts.sip, p, time, dt)
  }
  handover(0, 0, 0.016)
  return { scene, handover, sip }
}

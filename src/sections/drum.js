import * as THREE from 'three'
import { mix, ramp } from '../maths.js'
import { lathe, solid, v } from '../props.js'
import { createFlames, createSparks } from './flames.js'

export const INSIDE = 1.2           // radius the beans turn in, before scaling
export const FLOOR = -2.2           // where the wheels stand
const WHEEL = 0.2

const gloss = (color, roughness = 0.3, extra) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.8, clearcoatRoughness: 0.12, ...extra })
const enamel = gloss('#C80D2C', 0.55, { envMapIntensity: 0.3, clearcoat: 0.35 }), cream = gloss('#F5E9D3', 0.35), copper = gloss('#D9793F', 0.28, { metalness: 0.45 }), iron = gloss('#3A2019', 0.5)
const capsule = (r, length, material, x, y, z) => solid(new THREE.CapsuleGeometry(r, length, 8, 20), material, x, y, z)

function createHousing() {
  const housing = new THREE.Group()
  // drawn standing up, then laid on its back so the open end faces us
  const shell = lathe([[0, -0.98], [0.9, -0.98], [1.2, -0.94], [1.36, -0.82], [1.42, -0.62], [1.42, -0.1], [1.4, 0.2], [1.36, 0.32]], enamel, 0, 0, 0, 80)
  shell.rotation.x = Math.PI / 2
  const lip = solid(new THREE.TorusGeometry(INSIDE + 0.15, 0.15, 24, 96), cream, 0, 0, 0.32)
  housing.add(shell, lip)
  for (const z of [-0.62, -0.12]) housing.add(solid(new THREE.TorusGeometry(1.425, 0.045, 12, 80), copper, 0, 0, z))
  const rivet = new THREE.SphereGeometry(0.052, 16, 10)
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    const head = solid(rivet, copper, Math.cos(a) * (INSIDE + 0.17), Math.sin(a) * (INSIDE + 0.17), 0.455)
    head.scale.z = 0.6
    housing.add(head)
  }
  return housing
}

/** What turns: a glowing wall, curved fins and a bolted hub. */
function createBarrel() {
  const barrel = new THREE.Group()
  const wall = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6, side: THREE.DoubleSide })
  const plate = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6 })
  const tube = solid(new THREE.CylinderGeometry(INSIDE + 0.02, INSIDE + 0.02, 1.15, 72, 1, true), wall, 0, 0, -0.28)
  tube.rotation.x = Math.PI / 2
  barrel.add(tube, solid(new THREE.CircleGeometry(INSIDE + 0.02, 72), plate, 0, 0, -0.84))
  for (const r of [0.98, 0.6]) barrel.add(solid(new THREE.TorusGeometry(r, 0.028, 10, 72), copper, 0, 0, -0.83))
  const blade = new THREE.Shape([[0, -0.06], [0.2, -0.035], [0.33, 0.05], [0.35, 0.1], [0.3, 0.11], [0.18, 0.05], [0, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)))
  const fin = new THREE.ExtrudeGeometry(blade, { depth: 1.0, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 8 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const mesh = solid(fin, copper, Math.cos(a) * INSIDE, Math.sin(a) * INSIDE, -0.8)
    mesh.rotation.z = a + Math.PI
    const spoke = capsule(0.05, 0.62, cream, Math.cos(a) * 0.45, Math.sin(a) * 0.45, -0.78)
    spoke.rotation.z = a + Math.PI / 2
    barrel.add(mesh)
    if (i % 2) barrel.add(spoke)
  }
  const hub = lathe([[0, 0.3], [0.09, 0.29], [0.13, 0.24], [0.14, 0.16], [0.24, 0.12], [0.27, 0.06], [0.27, 0]].reverse(), cream, 0, 0, -0.8)
  hub.rotation.x = Math.PI / 2
  barrel.add(hub)
  return Object.assign(barrel, { wall, plate })
}

function createWheel(x, z) {
  const wheel = new THREE.Group()
  wheel.add(solid(new THREE.TorusGeometry(WHEEL - 0.05, 0.06, 14, 36), iron), solid(new THREE.SphereGeometry(0.085, 18, 12), copper))
  for (let i = 0; i < 3; i++) {
    const spoke = capsule(0.024, 0.24, cream, 0, 0, 0)
    spoke.rotation.z = (i / 3) * Math.PI
    wheel.add(spoke)
  }
  wheel.position.set(x, FLOOR + WHEEL, z)
  return wheel
}

function createStand() {
  const stand = new THREE.Group()
  for (const side of [-1, 1]) for (const z of [-0.6, 0.1]) {
    const leg = capsule(0.085, 1.42, cream, side * 1.32, -1.2, z)
    leg.rotation.z = side * 0.14
    stand.add(leg)
  }
  for (const side of [-1, 1]) stand.add(solid(new THREE.SphereGeometry(0.15, 24, 16), copper, side * 1.41, -0.42, 0.16))
  const tray = solid(new THREE.CapsuleGeometry(0.1, 2.5, 8, 24), iron, 0, FLOOR + 0.24, -0.1)
  tray.rotation.z = Math.PI / 2
  tray.scale.z = 3.4
  stand.add(tray)
  for (let i = 0; i < 7; i++) stand.add(lathe([[0.075, 0], [0.085, 0.05], [0.055, 0.09], [0.03, 0.09]], copper, (i - 3) * 0.34, FLOOR + 0.32, 0.12, 20))
  stand.wheels = [[-1.42, 0.2], [1.42, 0.2], [-1.42, -0.7], [1.42, -0.7]].map(([x, z]) => createWheel(x, z))
  stand.add(...stand.wheels)
  return stand
}

/** A round thermometer on top, its needle following the visitor's heat. */
function createDial() {
  const dial = new THREE.Group()
  const size = 256
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const c = canvas.getContext('2d')
  c.fillStyle = '#FFFDF6'
  c.fillRect(0, 0, size, size)
  c.lineWidth = 30
  const from = Math.PI * 0.8, step = (Math.PI * 1.4) / 3
  for (const [i, tone] of ['#EDBE5B', '#C9672B', '#4A2012'].entries()) { c.strokeStyle = tone; c.beginPath(); c.arc(128, 128, 84, from + step * i, from + step * (i + 1)); c.stroke() }
  const face = new THREE.CanvasTexture(canvas)
  face.colorSpace = THREE.SRGBColorSpace
  const needle = new THREE.Group().add(capsule(0.017, 0.15, enamel, 0, 0.075, 0))
  needle.position.z = 0.075
  dial.add(
    capsule(0.07, 0.3, copper, 0, -0.3, -0.03),
    solid(new THREE.CircleGeometry(0.26, 48), new THREE.MeshStandardMaterial({ map: face, roughness: 0.4 }), 0, 0, 0.05),
    solid(new THREE.TorusGeometry(0.27, 0.05, 16, 48), cream),
    needle, solid(new THREE.SphereGeometry(0.04, 16, 10), copper, 0, 0, 0.075),
  )
  const back = solid(new THREE.CircleGeometry(0.27, 40), cream, 0, 0, -0.02)
  back.rotation.y = Math.PI
  dial.add(back)
  dial.position.set(0, 1.8, 0.05)
  return Object.assign(dial, { needle })
}

const COOL = new THREE.Color('#5B2A22'), WARM = new THREE.Color('#F3A047'), WHITE_HOT = new THREE.Color('#F0660A')

/** The roaster: rolls in on its cart, turns, burns, and rolls away again. */
export function createDrum() {
  const group = new THREE.Group()
  const body = new THREE.Group()
  const barrel = createBarrel(), stand = createStand(), dial = createDial(), sparks = createSparks()
  body.add(createHousing(), barrel, dial)
  const behind = createFlames(3.3, 2.1, 3.3), front = createFlames(2.5, 1.15, 0.7)
  behind.position.set(0, FLOOR + 0.34, -1.1)
  front.position.set(0, FLOOR + 0.38, 0.52)
  front.renderOrder = 2
  group.add(body, stand, behind, front, sparks.mesh)
  const glow = new THREE.Color()

  /** travel is how far along the floor it has rolled, turned the angle of the barrel, lit how high the fire is. */
  function update(time, heat, travel, turned, lit) {
    barrel.rotation.z = turned
    glow.copy(COOL).lerp(WARM, ramp(heat, 0.1, 0.42)).lerp(WHITE_HOT, ramp(heat, 0.55, 1))
    barrel.wall.color.copy(glow)
    barrel.plate.color.copy(glow)
    barrel.wall.emissive.copy(glow)
    barrel.plate.emissive.copy(glow)
    barrel.wall.emissiveIntensity = barrel.plate.emissiveIntensity = lit * mix(0.02, 0.3, ramp(heat, 0.1, 0.8))
    const shake = lit * (0.004 + heat * 0.008)
    body.position.set(Math.sin(time * 31) * shake, Math.abs(Math.sin(time * 23)) * shake, 0)
    dial.needle.rotation.z = mix(2.1, -2.1, heat) + Math.sin(time * 9) * 0.04 * heat
    dial.rotation.z = Math.sin(time * 27) * shake * 3
    for (const wheel of stand.wheels) wheel.rotation.z = -travel / WHEEL
    for (const fire of [behind, front]) {
      fire.visible = lit > 0.01
      fire.scale.y = lit
      fire.burn(time, heat)
    }
    sparks.update(time, heat * lit)
  }
  return { group, update }
}

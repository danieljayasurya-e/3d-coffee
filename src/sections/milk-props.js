import * as THREE from 'three'
import { lathe, paint, solid, v } from '../props.js'

export const SURFACE = 1.5          // radius of the coffee when the cup is full
export const DEPTH = 0.74           // from the full surface down to the bottom of the cup
export const TABLE = -0.98
const HERE = Math.PI * 2

const gloss = (color, roughness = 0.3, clearcoat = 0.8) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.18, side: THREE.DoubleSide })
const spline = (profile, detail = 60) => new THREE.SplineCurve(profile.map((p) => new THREE.Vector2(...p))).getPoints(detail).map(({ x, y }) => [Math.max(0, x), y])

/** Inside radius of the cup at height y, where 0 is a full cup. */
export const inside = (y) => 0.72 + (SURFACE - 0.72) * Math.sqrt(Math.max(0, Math.min(1, (y + DEPTH) / DEPTH)))

/** A soft round shadow to lay on a surface; nothing in this scene casts real ones. */
export function blob(radius, colour, strength, core = 0.5) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 })
  const g = canvas.getContext('2d')
  const fade = g.createRadialGradient(64, 64, 64 * core, 64, 64, 64)
  fade.addColorStop(0, '#fff')
  fade.addColorStop(1, '#000')
  g.fillStyle = fade
  g.fillRect(0, 0, 128, 128)
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ color: colour, alphaMap: new THREE.CanvasTexture(canvas), transparent: true, opacity: strength, depthWrite: false }))
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

function createHandle(material) {
  const ear = new THREE.CatmullRomCurve3([v(1.6, -0.15, 0), v(1.9, 0.0, 0), v(2.2, -0.12, 0), v(2.16, -0.4, 0), v(1.78, -0.58, 0), v(1.2, -0.56, 0)])
  const tube = new THREE.TubeGeometry(ear, 40, 0.135, 20)
  tube.scale(1, 1, 1.25)
  return solid(tube, material)
}

export function createBigCup() {
  const cup = new THREE.Group()
  const china = gloss('#FFFDFB', 0.24)
  const inner = Array.from({ length: 16 }, (_, i) => { const y = -DEPTH + (i / 15) * (DEPTH + 0.07); return [inside(y), y] })
  cup.add(lathe(spline([[0.78, -0.96], [0.86, -0.95], [0.9, -0.88], [1.2, -0.72], [1.5, -0.38], [1.63, 0], [1.66, 0.12], [1.61, 0.185], [1.545, 0.15], [1.52, 0.07]]), china, 0, 0, 0, 96))
  cup.add(lathe([[0, -DEPTH], ...inner], china, 0, 0, 0, 96))
  cup.add(createHandle(china))
  return cup
}

export function createSaucer() {
  const saucer = new THREE.Group()
  const red = gloss('#C4122F', 0.28)
  saucer.add(lathe(spline([[0, -0.02], [0.9, -0.02], [1.35, 0.02], [1.95, 0.16], [2.2, 0.235], [2.26, 0.215], [2.2, 0.15], [1.5, -0.06], [0.9, -0.1], [0, -0.1]], 80), red, 0, TABLE + 0.06, 0, 110))
  const line = solid(new THREE.TorusGeometry(2.06, 0.022, 8, 120), paint('#F7B6C2', 0.4), 0, TABLE + 0.265, 0)
  line.rotation.x = Math.PI / 2
  line.scale.z = 0.4
  const shade = blob(2.02, '#4E0214', 0.6, 0.72)
  shade.position.set(0.12, TABLE + 0.2, 0.16)
  shade.renderOrder = 1
  saucer.add(line, shade)
  return saucer
}

/** Paper lace under the saucer: it lifts white china off a white page. */
export function createDoily() {
  const POINTS = 22, R = 2.44
  const shape = new THREE.Shape()
  for (let i = 0; i <= POINTS * 12; i++) {
    const a = (i / (POINTS * 12)) * HERE, r = R + 0.15 * Math.abs(Math.sin((a * POINTS) / 2))
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r)
  }
  for (let i = 0; i < POINTS; i++) {
    const a = ((i + 0.5) / POINTS) * HERE
    shape.holes.push(new THREE.Path().absarc(Math.cos(a) * 2.41, Math.sin(a) * 2.41, 0.062, 0, HERE, true))
  }
  const sheet = solid(new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 14 }), paint('#F7A9B8', 0.8), 0, TABLE - 0.08, 0)
  sheet.rotation.x = -Math.PI / 2
  const doily = new THREE.Group()
  const shade = blob(2.42, '#A31533', 0.55, 0.8)
  shade.position.set(0.1, TABLE - 0.035, 0.12)
  const ground = blob(2.95, '#D98C9B', 0.42, 0.7)
  ground.position.set(0.14, TABLE - 0.12, 0.2)
  doily.add(ground, sheet, shade)
  return doily
}

const STEEL = { color: '#E9EDEF', metalness: 0.72, roughness: 0.24, side: THREE.DoubleSide }

export function createSpoon() {
  const spoon = new THREE.Group()
  const steel = new THREE.MeshStandardMaterial({ ...STEEL, color: '#F3C77E' })
  const bowl = solid(new THREE.SphereGeometry(0.2, 32, 16, 0, HERE, Math.PI * 0.42, Math.PI * 0.58), steel)
  bowl.scale.set(1.45, 0.42, 1)
  const stem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v(0.26, 0.0, 0), v(0.5, 0.05, 0), v(0.95, 0.07, 0), v(1.42, 0.03, 0)]), 40, 0.034, 12)
  const p = stem.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 + 1.5 * Math.max(0, (p.getX(i) - 0.9) / 0.5) ** 2))
  stem.computeVertexNormals()
  const tip = solid(new THREE.SphereGeometry(0.085, 20, 12), steel, 1.42, 0.03, 0)
  tip.scale.set(0.7, 0.4, 1)
  spoon.add(bowl, solid(stem, steel), tip)
  return spoon
}

/** Heart-shaped shortbread, one side dipped in cherry icing. */
export function createBiscuit() {
  const shape = new THREE.Shape()
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * HERE
    shape[i ? 'lineTo' : 'moveTo'](0.0205 * 16 * Math.sin(a) ** 3, 0.0205 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)))
  }
  const cut = (depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 4 })
  const biscuit = new THREE.Group()
  const icing = solid(cut(0.02, 0.03), gloss('#F0869A', 0.25), 0, 0, 0.12)
  icing.scale.set(0.8, 0.8, 1)
  biscuit.add(solid(cut(0.07, 0.05), paint('#E9B26C', 0.72)), icing)
  const crumb = paint('#FFF6E8', 0.5)
  for (const [x, y, turn] of [[-0.13, 0.08, 0.4], [0.12, 0.1, 1.9], [0, -0.05, 2.6], [-0.03, 0.13, 1.2], [0.08, -0.1, 0.2], [-0.09, -0.06, 1.5]]) {
    const bit = solid(new THREE.CapsuleGeometry(0.012, 0.045, 4, 8), crumb, x, y, 0.178)
    bit.rotation.z = turn
    biscuit.add(bit)
  }
  return biscuit
}

/** A steel milk jug whose origin is the tip of its spout, so it can tip without the stream moving. */
export function createJug() {
  const HEIGHT = 1.02
  const wall = lathe(spline([[0, 0], [0.4, 0], [0.47, 0.05], [0.5, 0.24], [0.45, 0.52], [0.37, 0.78], [0.4, 0.95], [0.425, HEIGHT], [0.405, HEIGHT], [0.37, 0.93], [0.34, 0.78], [0.42, 0.5], [0.46, 0.24], [0.4, 0.06], [0, 0.05]], 70), new THREE.MeshStandardMaterial(STEEL), 0, 0, 0, 64)
  const p = wall.geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const lip = Math.max(0, (y - 0.68) / 0.34) ** 1.6 * Math.max(0, -Math.cos(Math.atan2(z, x))) ** 7
    p.setXYZ(i, x - lip * 0.2, y + lip * 0.05, z * (1 - lip * 0.35))
  }
  wall.geometry.computeVertexNormals()
  const grip = new THREE.CatmullRomCurve3([v(0.36, 0.86, 0), v(0.62, 0.9, 0), v(0.78, 0.68, 0), v(0.7, 0.36, 0), v(0.47, 0.2, 0)])
  const ear = solid(new THREE.TubeGeometry(grip, 36, 0.052, 14), wall.material)
  const milk = solid(new THREE.CircleGeometry(0.375, 40), paint('#FFFAF0', 0.35), 0, 0.88, 0)
  milk.rotation.x = -Math.PI / 2
  const body = new THREE.Group()
  body.add(wall, ear, milk)
  body.position.set(0.625, -HEIGHT - 0.04, 0)
  const jug = new THREE.Group()
  jug.add(body)
  jug.standing = HEIGHT + 0.04        // height of the spout when the jug stands on the table
  return jug
}

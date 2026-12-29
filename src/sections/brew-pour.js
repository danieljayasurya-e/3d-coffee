import * as THREE from 'three'
import { dice, mix, ramp } from '../maths.js'
import { paint, solid } from '../props.js'
import { coneRadius } from './brew-props.js'

const HERE = Math.PI * 2
const RINGS = 18, AROUND = 64
const seat = new THREE.Object3D()

/** A liquid falling from one point to another, thinning on the way and never quite still. */
export function createStream(material, radius) {
  const LENGTH = 26, ROUND = 14
  const mesh = solid(new THREE.CylinderGeometry(1, 1, 1, ROUND, LENGTH, false), material)
  const rest = mesh.geometry.attributes.position.clone(), p = mesh.geometry.attributes.position
  mesh.frustumCulled = false
  /** flow 0..1 sets the thickness; it falls out of the spout from start to end (both 0..1 along the way). */
  mesh.place = (from, to, flow, time, end = 1, start = 0) => {
    mesh.visible = flow > 0.02 && end > start
    if (!mesh.visible) return
    for (let i = 0; i < p.count; i++) {
      const t = mix(start, end, 0.5 - rest.getY(i)), hang = 1 - (1 - t) ** 1.8
      const sway = Math.sin(t * 9 - time * 13) * 0.012 * t, bulge = 1 + 0.13 * Math.sin(t * 24 - time * 21)
      const r = radius * flow * mix(1.15, 0.62, t) * bulge
      p.setXYZ(i, mix(from.x, to.x, hang) + rest.getX(i) * r + sway, mix(from.y - 0.02, to.y, t), mix(from.z, to.z, hang) + rest.getZ(i) * r)
    }
    p.needsUpdate = true
    mesh.geometry.computeVertexNormals()
  }
  return mesh
}

const lumps = (x, z) => {
  const u = x + 0.12 * Math.sin(z * 9 + 1), w = z + 0.12 * Math.sin(x * 11 + 4)
  return 0.5 + 0.2 * Math.sin(u * 15 + w * 6 + Math.sin(w * 13) * 2.2) + 0.18 * Math.sin(w * 19 - u * 8 + Math.sin(u * 17) * 2) + 0.12 * Math.sin(u * 41 + w * 37)
}

/** A disc cut into rings and spokes, so its surface can rise and fall. */
function createDisc() {
  const g = new THREE.BufferGeometry(), faces = []
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < AROUND; j++) {
    const a = i * AROUND + j, b = i * AROUND + ((j + 1) % AROUND)
    faces.push(a, b, a + AROUND, b, b + AROUND, a + AROUND)
  }
  for (const name of ['position', 'color']) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array((RINGS + 1) * AROUND * 3), 3))
  g.setIndex(faces)
  return g
}

/** Many small copies scattered over the bed. */
function scatter(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length)
  mesh.frustumCulled = false
  mesh.lay = (shape) => {
    items.forEach((item, i) => {
      shape(item, i)
      seat.updateMatrix()
      mesh.setMatrixAt(i, seat.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  return mesh
}

const colour = new THREE.Color(), shade = new THREE.Color()

/** The ground coffee: dark and rough when dry, a pale swelling dome full of bubbles once water lands. */
export function createBed() {
  const bed = new THREE.Group(), roll = dice(5)
  const top = solid(createDisc(), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, clearcoatRoughness: 0.25, side: THREE.DoubleSide }))
  top.frustumCulled = false
  const crumbs = scatter(new THREE.DodecahedronGeometry(1), paint('#FFFFFF', 0.8), Array.from({ length: 260 }, () => ({ r: Math.sqrt(roll()) * 0.96, a: roll() * HERE, size: 0.014 + roll() * 0.024, turn: roll() * 6, dark: 0.65 + roll() * 1.4 })))
  const bubbles = scatter(new THREE.SphereGeometry(1, 18, 12), new THREE.MeshPhysicalMaterial({ roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.6 }), Array.from({ length: 60 }, () => ({ r: Math.sqrt(roll()) * 0.86, a: roll() * HERE, size: 0.012 + roll() ** 3 * 0.05, rate: 0.35 + roll() * 0.6, from: roll() })))
  bed.add(top, crumbs, bubbles)

  function paintTop(height, reach, { foam, tones, time }) {
    const { position: p, color: c } = top.geometry.attributes
    for (let i = 0; i < p.count; i++) {
      const r = Math.floor(i / AROUND) / RINGS, a = ((i % AROUND) / AROUND) * HERE
      const n = lumps(Math.cos(a) * r, Math.sin(a) * r)
      p.setXYZ(i, Math.cos(a) * r * reach, height(r, a), Math.sin(a) * r * reach)
      const pale = foam * (0.3 + 0.7 * ramp(n + 0.12 * Math.sin(r * 11 - time * 1.4), 0.3, 0.62)) * ramp(1.03 - r, 0, 0.22)
      colour.copy(tones.ground).multiplyScalar(0.65 + 0.7 * n).lerp(shade.copy(tones.foam).multiplyScalar(0.82 + 0.3 * n), pale)
      c.setXYZ(i, colour.r, colour.g, colour.b)
    }
    p.needsUpdate = c.needsUpdate = true
    top.geometry.computeVertexNormals()
    top.material.clearcoat = foam * 0.8
  }

  /** grow: how full the cone is. foam: how far it has bloomed. tones: { ground, foam } colours. */
  bed.set = ({ grow, foam, tones, time }) => {
    bed.visible = grow > 0.01
    if (!bed.visible) return
    const y = mix(-0.1, 0.62, grow), reach = coneRadius(y) - 0.09
    const height = (r, a) => {
      const dry = (lumps(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6) - 0.5) * 0.05 + 0.05 * (1 - r * r)
      return y + mix(dry, 0.24 * (1 - r ** 2.6) + 0.012 * Math.sin(r * 14 - time * 5) * (1 - r), foam)
    }
    const place = (r, a, sink = 0) => seat.position.set(Math.cos(a) * r * reach, height(r, a) - sink, Math.sin(a) * r * reach)
    paintTop(height, reach, { foam, tones, time })
    crumbs.lay(({ r, a, size, turn, dark }, i) => {
      place(r, a, foam * 0.02)
      seat.rotation.set(turn, turn * 2, 0)
      seat.scale.setScalar(size * (1 - foam * 0.75))
      crumbs.setColorAt(i, colour.copy(tones.ground).multiplyScalar(dark))
    })
    bubbles.visible = foam > 0.05
    bubbles.material.color.copy(tones.foam).multiplyScalar(1.7)
    bubbles.lay(({ r, a, size, rate, from }) => {
      const life = (time * rate + from) % 1
      const swell = life < 0.86 ? Math.sqrt(life / 0.86) : 1.25 * Math.max(0, 1 - (life - 0.86) / 0.05)       // grows, then pops
      place(r, a)
      seat.rotation.set(0, 0, 0)
      seat.scale.set(1, 0.72, 1).multiplyScalar(Math.max(1e-4, size * swell * foam))
    })
  }
  return bed
}

/** Coffee dripping out of the cone, one round drop after another. */
export function createDrips(material) {
  const DROPS = 5
  const drips = scatter(new THREE.SphereGeometry(1, 14, 12), material, Array.from({ length: DROPS }, (_, i) => i / DROPS))
  drips.set = (from, to, wet, time) => {
    drips.visible = wet > 0.03
    drips.lay((offset) => {
      const t = (time * 1.1 + offset) % 1, fall = Math.max(0, (t - 0.3) / 0.7) ** 2      // hangs for a moment first
      const size = 0.05 * wet * Math.min(1, t / 0.3)
      seat.position.set(0, mix(from, to, fall), 0)
      seat.rotation.set(0, 0, 0)
      seat.scale.set(size, size * (1 + 0.9 * Math.sin(fall * Math.PI)), size)
    })
  }
  return drips
}

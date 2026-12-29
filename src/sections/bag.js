import * as THREE from 'three'
import { paint, solid } from '../props.js'
import { ramp } from '../maths.js'
import { SHEET, printBag } from './bag-art.js'

const FOLD = 2.9, CURL = 0.055, FLAP = 0.36            // height of the fold, its radius, and the part hanging down in front
const LENGTH = FOLD + Math.PI * CURL + FLAP
const PER_UNIT = SHEET.height / LENGTH                 // canvas pixels to one unit of paper
const ROWS = 110, FRONT = 44, SIDE = 18, CORNER = 5
const VALVE = 2.3
export const BAG = { width: 2.06, height: FOLD + CURL, depth: 1.06 }

/** The outline of a cross-section, from mid-back round the front to mid-back: where each point sits (sx, sz) and which way it faces (nx, nz). */
function outline() {
  const half = FRONT / 2
  const edge = (count, steps, from, to, nx, nz) => Array.from({ length: count }, (_, i) => ({ sx: from[0] + (to[0] - from[0]) * (i / steps), sz: from[1] + (to[1] - from[1]) * (i / steps), nx, nz }))
  const corner = (sx, sz, start) => Array.from({ length: CORNER }, (_, i) => { const a = start - (i / CORNER) * Math.PI / 2; return { sx, sz, nx: Math.cos(a), nz: Math.sin(a) } })
  return [
    ...edge(half, half, [0, -1], [-1, -1], 0, -1), ...corner(-1, -1, Math.PI * 1.5),
    ...edge(SIDE, SIDE, [-1, -1], [-1, 1], -1, 0), ...corner(-1, 1, Math.PI),
    ...edge(FRONT, FRONT, [-1, 1], [1, 1], 0, 1), ...corner(1, 1, Math.PI / 2),
    ...edge(SIDE, SIDE, [1, 1], [1, -1], 1, 0), ...corner(1, -1, 0),
    ...edge(half + 1, half, [1, -1], [0, -1], 0, -1),
  ]
}

/** Centre line of the paper: straight up, over the fold and down the front. */
function spine(s) {
  if (s < FOLD) return { y: s, z: 0, ny: 0, nz: 1 }
  const a = Math.min(Math.PI, (s - FOLD) / CURL)
  const down = Math.max(0, s - FOLD - Math.PI * CURL)
  return { y: FOLD + Math.sin(a) * CURL - down, z: CURL * (1 - Math.cos(a)) + down * 0.10, ny: -Math.sin(a), nz: Math.cos(a) }
}

/** Half width, half depth and corner radius at height h. */
function girth(h) {
  const base = ramp(h, -0.02, 0.16), pinch = ramp(h, 1.35, FOLD - 0.12)
  return { w: 0.93 + 0.07 * base + 0.03 * pinch, d: (0.44 + 0.09 * Math.sin(Math.min(1, h / 1.7) * Math.PI)) * (1 - pinch) + 0.026 * pinch, puff: 0.24 * base * (1 - pinch), pinch }
}

function wrinkle(x, h, seed) {
  const high = ramp(h, 1.5, 2.6) * ramp(h, FOLD + 0.05, 2.7), low = ramp(h, 0.55, 0.05)
  const creases = Math.sin(x * 9 + h * 5 + seed) * Math.sin(h * 7 - x * 3 + seed * 2)
  return creases * (0.034 * high + 0.02 * low) + 0.02 * high * Math.sin(x * 23 + h * 11 + seed * 3)
}

function pouch(seed) {
  const ring = outline(), n = ring.length
  const position = [], uv = [], shade = [], index = []
  const spread = perimeter(ring)
  for (let row = 0; row <= ROWS; row++) {
    const s = (row / ROWS) * LENGTH, { w, d, puff, pinch } = girth(Math.min(s, FOLD)), at = spine(s)
    const r = Math.min(0.045, d * 0.95)
    ring.forEach((p, i) => {
      const flat = Math.max(0, 1 - p.sx * p.sx), side = p.nz === 0 ? 1 - Math.abs(p.sz) : 0
      const gusset = side * (0.05 + 0.30 * pinch) * ramp(s, 0.2, 1.4)
      const x = p.sx * (w - r) + p.nx * (r - gusset + side * 0.05 * (1 - pinch))
      const bulge = puff * Math.sqrt(flat) + (p.nx === 0 ? wrinkle(p.sx, s, seed + p.sz) * Math.sqrt(flat) : 0)
      const z = p.sz * (d - r) + p.nz * r + Math.sign(p.sz) * (p.nx === 0 ? bulge : 0)
      position.push(x, at.y + z * at.ny, at.z + z * at.nz)
      uv.push(0.5 + (spread[i] * PER_UNIT) / SHEET.width, s / LENGTH)
      const tone = 1 - 0.5 * side * ramp(s, 0.1, 0.8) - 0.3 * ramp(s, 0.22, 0) - 0.42 * ramp(s, FOLD - 0.75, FOLD - 0.38) * (s < FOLD ? 1 : 0)
      shade.push(tone, tone, tone)
      if (row < ROWS && i < n - 1) index.push(row * n + i, row * n + i + 1, (row + 1) * n + i, row * n + i + 1, (row + 1) * n + i + 1, (row + 1) * n + i)
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Distance round the bag from the middle of the front, measured at the belly. */
function perimeter(ring) {
  const { w, d } = girth(1)
  const at = ring.map((p) => [p.sx * (w - 0.07) + p.nx * 0.07, p.sz * (d - 0.07) + p.nz * 0.07])
  const sum = [0]
  for (let i = 1; i < at.length; i++) sum.push(sum[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]))
  const middle = sum[(at.length - 1) / 2]
  return sum.map((x) => x - middle)
}

/** A flat metal strip across the flap, its two ends bent round behind. */
function tinTie(material) {
  const half = BAG.width / 2 + 0.07, thick = 0.035, back = 0.2
  const shape = new THREE.Shape()
  shape.moveTo(-half + 0.02, -back).lineTo(-half - thick, -back).lineTo(-half - thick, -0.03).quadraticCurveTo(-half - thick, thick, -half + 0.05, thick)
  shape.lineTo(half - 0.05, thick).quadraticCurveTo(half + thick, thick, half + thick, -0.03).lineTo(half + thick, -back).lineTo(half - 0.02, -back).lineTo(half - 0.02, -0.02).lineTo(-half + 0.02, -0.02)
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 10 })
  return solid(g.rotateX(Math.PI / 2), material)
}

function valve(material, hole) {
  const g = new THREE.Group()
  const ring = solid(new THREE.LatheGeometry([[0.102, 0], [0.098, 0.022], [0.08, 0.034], [0.062, 0.03], [0.055, 0.012], [0, 0.012]].map(([r, h]) => new THREE.Vector2(r, h)), 36), material)
  ring.rotation.x = Math.PI / 2
  g.add(ring)
  for (let i = 0; i < 5; i++) {
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.009, 12), hole)
    dot.position.set(i ? Math.cos(i * 1.571) * 0.03 : 0, i ? Math.sin(i * 1.571) * 0.03 : 0, 0.016)
    g.add(dot)
  }
  return g
}

export function createBag(id, seed, metal) {
  const bag = new THREE.Group()
  const paper = paint('#FFFFFF', 0.58, { map: printBag(id), vertexColors: true, side: THREE.DoubleSide })
  bag.add(solid(pouch(seed), paper))
  const tie = tinTie(metal)
  tie.position.set(0, FOLD - 0.13, 0.17)
  const plug = valve(metal, paint('#2A1510'))
  const { d, puff } = girth(VALVE)
  plug.position.set(0, VALVE, d + puff + 0.03)
  plug.rotation.x = -0.34
  bag.add(tie, plug)
  bag.paper = paper
  return bag
}

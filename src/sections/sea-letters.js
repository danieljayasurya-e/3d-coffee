import * as THREE from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import outlines from '../letters.json'

const CELL = 0.0125, PAD = 4               // grid spacing in em, and empty cells round each letter
const HALF = 0.165, ROUND = 0.125          // half thickness, and how far the edges roll over

/** Signed distance to a letter's outline on a flat grid: negative inside. Slightly blurred, so the thin places have no ridge. */
function flatField(d, width) {
  const paths = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths[0].subPaths
  const loops = paths.map((path) => path.getPoints(10).map((p) => [p.x / 1000 - width / 2000, p.y / 1000]))
  const segments = loops.flatMap((loop) => loop.map((a, i) => [a, loop[(i + 1) % loop.length]]))
  const ys = loops.flat().map((p) => p[1])
  const x0 = -width / 2000 - PAD * CELL, y0 = Math.min(...ys) - PAD * CELL
  const nx = Math.ceil(width / 1000 / CELL) + PAD * 2 + 1, ny = Math.ceil((Math.max(...ys) - Math.min(...ys)) / CELL) + PAD * 2 + 1
  let values = Float32Array.from({ length: nx * ny }, (_, i) => distance(segments, x0 + (i % nx) * CELL, y0 + Math.floor(i / nx) * CELL))
  for (let pass = 0; pass < 2; pass++) values = blur(values, nx, ny)
  const at = (x, y) => {
    const u = Math.min(nx - 1.001, Math.max(0, (x - x0) / CELL)), w = Math.min(ny - 1.001, Math.max(0, (y - y0) / CELL))
    const i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * nx + i
    return (values[k] * (1 - a) + values[k + 1] * a) * (1 - b) + (values[k + nx] * (1 - a) + values[k + nx + 1] * a) * b
  }
  return { at, x0, y0, nx, ny }
}

function distance(segments, x, y) {
  let best = Infinity, inside = false
  for (const [[ax, ay], [bx, by]] of segments) {
    const dx = bx - ax, dy = by - ay
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2)
    if (ay > y !== by > y && x < ax + ((y - ay) * dx) / dy) inside = !inside
  }
  return Math.sqrt(best) * (inside ? -1 : 1)
}

function blur(from, nx, ny) {
  const pick = (i, j) => from[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))]
  return from.map((_, k) => {
    const i = k % nx, j = Math.floor(k / nx)
    return pick(i, j) * 0.4 + (pick(i - 1, j) + pick(i + 1, j) + pick(i, j - 1) + pick(i, j + 1)) * 0.15
  })
}

/** Swells the flat shape into a cushion: distance to a slab whose edges are rolled over. */
const cushion = (field) => (x, y, z) => {
  const a = field.at(x, y) + ROUND, b = Math.abs(z) - HALF + ROUND
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - ROUND
}

const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]

/** Surface nets: one point in every cell the skin passes through, joined to its neighbours. Rounder than extruding, and it fuses thin joints. */
function skinOver(solid, { x0, y0, nx, ny }) {
  const nz = Math.ceil((HALF * 2) / CELL) + 5, z0 = (-(nz - 1) / 2) * CELL
  const value = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1)
  const key = (i, j, k) => (k * ny + j) * nx + i
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) value[key(i, j, k)] = solid(x0 + i * CELL, y0 + j * CELL, z0 + k * CELL)
  const position = [], index = []
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, c >> 2])
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corners.map(([a, b, c]) => value[key(i + a, j + b, k + c)])
    let n = 0, x = 0, y = 0, z = 0
    for (const [a, b] of EDGES) {
      if (v[a] < 0 === v[b] < 0) continue
      const t = v[a] / (v[a] - v[b]), p = corners[a], q = corners[b]
      x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t; n++
    }
    if (!n) continue
    id[key(i, j, k)] = position.length / 3
    position.push(x0 + (i + x / n) * CELL, y0 + (j + y / n) * CELL, z0 + (k + z / n) * CELL)
  }
  const quad = (a, b, c, d, flip) => index.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = value[key(i, j, k)] < 0
    if (here !== value[key(i + 1, j, k)] < 0) quad(id[key(i, j - 1, k - 1)], id[key(i, j, k - 1)], id[key(i, j - 1, k)], id[key(i, j, k)], !here)
    if (here !== value[key(i, j + 1, k)] < 0) quad(id[key(i - 1, j, k - 1)], id[key(i, j, k - 1)], id[key(i - 1, j, k)], id[key(i, j, k)], here)
    if (here !== value[key(i, j, k + 1)] < 0) quad(id[key(i - 1, j - 1, k)], id[key(i, j - 1, k)], id[key(i - 1, j, k)], id[key(i, j, k)], !here)
  }
  return { position, index }
}

/** One fat inflated letter, middle at x = 0, baseline at y = 0, one em = 1 unit. */
function letterGeometry({ d, width }) {
  const field = flatField(d, width), solid = cushion(field)
  const { position, index } = skinOver(solid, field)
  const normal = [], e = CELL * 1.4
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = position.slice(i, i + 3)
    const n = new THREE.Vector3(solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e)).normalize()
    normal.push(n.x, n.y, n.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setIndex(index)
  return g
}

// where each letter cuts the water, in em from its middle: [centre, half width]
const FEET = { r: [[-0.116, 0.1]], i: [[0, 0.094]], p: [[-0.165, 0.1], [0.10, 0.09]], e: [[0.02, 0.2]] }

/** r, i, p, e: each with its place along the word, in em from the word's middle. */
export function createLetters(material) {
  const gap = 0.012, clear = 0.045          // the r's arm would run into the i and read as an n
  const word = [...'ripe']
  const total = word.reduce((sum, c) => sum + outlines[c].width / 1000 + gap, clear - gap)
  let x = -total / 2
  const letters = word.map((c) => {
    const w = outlines[c].width / 1000
    const mesh = new THREE.Mesh(letterGeometry(outlines[c]), material)
    const letter = { mesh, x: x + w / 2, width: w, feet: FEET[c] }
    x += w + gap + (c === 'r' ? clear : 0)
    return letter
  })
  return { letters, total }
}

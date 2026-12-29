import * as THREE from 'three'
import { dice, mix } from '../maths.js'
import { beanGeometry, solid, v } from '../props.js'

const wet = (color, roughness, extra) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 1, clearcoatRoughness: 0.06, ...extra })

// from the crown at the bottom, up the outside, to the dimple the stem grows from
const PROFILE = [[0, -0.95], [0.1, -0.965], [0.125, -1.04], [0.18, -1.05], [0.215, -0.985], [0.34, -0.945], [0.56, -0.83], [0.78, -0.57], [0.91, -0.2], [0.93, 0.12], [0.86, 0.47], [0.69, 0.77], [0.46, 0.95], [0.26, 1.0], [0.11, 0.97], [0, 0.94]]
const outline = new THREE.CatmullRomCurve3(PROFILE.map(([r, h]) => v(r, h, 0))).getSpacedPoints(110)
export const TOP = 0.94
const SEED = { x: 0.475, y: 0.65 }             // half size of the hollow each bean lies in

// how far from skin (1) to hollow (0), then depth and colour
const LAYERS = [
  [1, 0, '#8E0A22'], [0.97, 0.018, '#B80F2E'], [0.89, 0.018, '#C2132F'], [0.87, 0.008, '#E8414F'], [0.79, -0.008, '#F4766F'],
  [0.62, -0.028, '#F99A80'], [0.42, -0.03, '#FFB88E'], [0.24, -0.012, '#FFCB8E'], [0.17, 0.004, '#F6AE3C'], [0, -0.05, '#D27A12'], [-0.3, -0.28, '#A85512'], [-1, -0.36, '#8A3F0E'],
]

function skinTexture() {
  const size = 1024, rnd = dice(11)
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const c = canvas.getContext('2d')
  const base = c.createLinearGradient(0, 0, 0, size)
  for (const [at, tone] of [[0, '#C9452F'], [0.13, '#DB2338'], [0.45, '#BE0F2F'], [0.8, '#9A0A28'], [0.93, '#7C0820'], [1, '#4A1512']]) base.addColorStop(at, tone)
  c.fillStyle = base
  c.fillRect(0, 0, size, size)
  // drawn three times over so both halves of the fruit meet without a seam
  const wrapped = (x, draw) => { for (const shift of [-size, 0, size]) draw(x + shift) }
  for (let i = 0; i < 46; i++) {
    const y = rnd() * size, r = 50 + rnd() * 130, tone = rnd() > 0.5 ? '240,58,66' : '104,4,26'
    wrapped(rnd() * size, (x) => {
      const blot = c.createRadialGradient(x, y, 0, x, y, r)
      blot.addColorStop(0, `rgba(${tone},.26)`)
      blot.addColorStop(1, `rgba(${tone},0)`)
      c.fillStyle = blot
      c.fillRect(x - r, y - r, r * 2, r * 2)
    })
  }
  c.fillStyle = 'rgba(255,170,150,.5)'
  for (let i = 0; i < 420; i++) {
    const y = size * (0.12 + rnd() * 0.74), r = 0.8 + rnd() * 1.7
    wrapped(rnd() * size, (x) => { c.beginPath(); c.ellipse(x, y, r, r * 1.25, 0, 0, 7); c.fill() })
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** The flat side of a half: skin, pulp, honey and an empty hollow, all in one surface facing +z. */
function cutGeometry() {
  const edge = [...outline, ...outline.slice(1, -1).reverse().map((p) => v(-p.x, p.y, 0))]
  const rings = LAYERS.flatMap(([t, z, tone], i) => {
    const next = LAYERS[i + 1]
    if (!next) return [{ t, z, tone: new THREE.Color(tone) }]
    return [0, 0.33, 0.67].map((k) => ({ t: t + (next[0] - t) * k, z: z + (next[1] - z) * k, tone: new THREE.Color(tone).lerp(new THREE.Color(next[2]), k) }))
  })
  const position = [], colour = [], index = []
  const shade = new THREE.Color(), pale = new THREE.Color('#FFF1DC')
  rings.forEach(({ t, z, tone }, r) => edge.forEach((p, i) => {
    const a = Math.atan2(p.y, p.x)
    const hollow = 1 / Math.hypot(Math.cos(a) / SEED.x, Math.sin(a) / SEED.y)
    const inside = 1 + Math.min(t, 0)                     // below 0 the rings close in on the middle of the hollow
    position.push(mix(Math.cos(a) * hollow * inside, p.x, Math.max(t, 0)), mix(Math.sin(a) * hollow * inside, p.y, Math.max(t, 0)), z)
    const fibre = Math.max(0, Math.sin(a * 41 + Math.sin(a * 7) * 3)) ** 3 * Math.max(0, 1 - Math.abs(t - 0.5) / 0.38)
    shade.copy(tone).lerp(pale, fibre * 0.6)
    colour.push(shade.r, shade.g, shade.b)
    if (r === rings.length - 1) return
    const j = (i + 1) % edge.length, here = r * edge.length, inner = here + edge.length
    index.push(here + i, here + j, inner + i, here + j, inner + j, inner + i)
  }))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** The sticky honey that seals the bean in: an uneven ring round the hollow. */
function honeyGeometry() {
  const loop = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2, wobble = 1.02 + 0.014 * Math.sin(a * 3) + 0.009 * Math.sin(a * 7 + 1)
    return v(Math.cos(a) * SEED.x * wobble, Math.sin(a) * SEED.y * wobble, 0)
  })
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 160, 0.062, 14, true)
}

/** The shared bean, with a warm olive crease instead of a grey one. */
function seedGeometry() {
  const g = beanGeometry(96, 64)
  const c = g.attributes.color, deep = new THREE.Color('#6B6A2A'), tone = new THREE.Color()
  for (let i = 0; i < c.count; i++) {
    tone.set('#FFFFFF').lerp(deep, ((1 - c.getX(i)) / 0.6) ** 2.2)
    c.setXYZ(i, tone.r, tone.g, tone.b)
  }
  return g
}

/** Two identical halves. Each looks along +z, its round back behind it. */
export function createHalves() {
  const skin = new THREE.LatheGeometry(outline.map((p) => new THREE.Vector2(p.x, p.y)), 72, Math.PI / 2, Math.PI)
  const skinPaint = wet('#FFFFFF', 0.32, { map: skinTexture(), envMapIntensity: 0.8 })
  const cut = cutGeometry(), cutPaint = wet('#FFFFFF', 0.4, { vertexColors: true, clearcoat: 0.6, clearcoatRoughness: 0.2 })
  const honey = honeyGeometry(), honeyPaint = wet('#F29A0C', 0.12, { emissive: '#C96A08', emissiveIntensity: 0.3 })
  const seed = seedGeometry(), seedPaint = wet('#B4BE7C', 0.42, { vertexColors: true, clearcoat: 0.55, clearcoatRoughness: 0.18 })
  return [0, 1].map(() => {
    const half = new THREE.Group()
    const ring = solid(honey, honeyPaint, 0, 0, -0.03)
    ring.scale.z = 1.15
    half.bean = solid(seed, seedPaint)                  // hung beside the half, not in it, so it can leave on its own
    half.add(solid(skin, skinPaint), solid(cut, cutPaint), ring)
    return half
  })
}

/** Scatter points on the skin of a half: where a water drop sits and which way is out. */
export function skinSpots(count, seed) {
  const rnd = dice(seed)
  return Array.from({ length: count }, () => {
    const i = 22 + Math.floor(rnd() * 76), a = Math.PI * (0.55 + rnd() * 0.9)
    const slope = outline[i + 1].clone().sub(outline[i - 1]).normalize()
    const turn = (r, h) => v(Math.sin(a) * r, h, Math.cos(a) * r)
    return { at: turn(outline[i].x, outline[i].y), out: turn(slope.y, -slope.x), size: 0.018 + 0.05 * rnd() ** 2.4 }
  })
}

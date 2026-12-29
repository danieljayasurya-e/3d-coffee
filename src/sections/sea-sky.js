import * as THREE from 'three'
import { dice, mix } from '../maths.js'

const flat = (extra) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...extra })

const TONES = [['#F9A9B9', 0, 0, 1], ['#FFDCDD', -12, -14, 0.93], ['#FFF6F0', -28, -30, 0.78]]

function heap(puffs, tones) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 512 })
  const g = canvas.getContext('2d')
  g.fillStyle = tones.length > 1 ? tones[0][0] : '#000000'
  g.fillRect(0, 0, 1024, 512)
  g.beginPath()
  g.rect(0, 0, 1024, 432)
  g.clip()
  for (const [colour, dx, dy, shrink] of tones) {
    g.fillStyle = colour
    for (const { x, y, r } of puffs) {
      g.beginPath()
      g.arc(x + dx, y + dy, r * shrink, 0, 7)
      g.fill()
    }
    if (shrink === 1) g.fillRect(200, 380, 624, 60)
  }
  return new THREE.CanvasTexture(canvas)
}

/** One flat-bottomed heap of cloud in three tones, like a painted anime backdrop. Its outline is a separate map, so the edge never picks up grey. */
function cloudPaint(seed) {
  const rnd = dice(seed)
  const puffs = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14 - 0.5, tall = Math.cos(t * Math.PI) ** 0.8
    return { x: 512 + t * 780, y: 430 - tall * (60 + rnd() * 150), r: 52 + tall * (50 + rnd() * 62) }
  })
  const map = heap(puffs, TONES)
  map.colorSpace = THREE.SRGBColorSpace
  return flat({ map, alphaMap: heap(puffs, [['#FFFFFF', 0, 0, 1]]) })
}

const AIR = [[-1, '#2A1510'], [-0.5, '#4A2212'], [-0.3, '#7B4322'], [-0.2, '#F0909F'], [0.4, '#F7B6C2'], [1, '#FFE9DC']]
// windows of light: direction round, height, half width, half height, brightness
const LAMPS = [[-2.15, 0.62, 0.34, 0.2, 13], [-1.35, 0.50, 0.12, 0.17, 10], [2.5, 0.4, 0.4, 0.16, 5], [0.4, 0.75, 0.5, 0.12, 4]]

/** What glossy things reflect out here: pink air, a few bright windows and dark coffee below. */
export function paintSurroundings() {
  const w = 256, h = 128, data = new Uint16Array(w * h * 4)
  const tones = AIR.map(([at, hex]) => [at, new THREE.Color(hex)]), c = new THREE.Color()
  for (let i = 0; i < w * h; i++) {
    const round = (((i % w) + 0.5) / w - 0.5) * Math.PI * 2, up = Math.sin(((Math.floor(i / w) + 0.5) / h - 0.5) * Math.PI)
    const k = Math.max(1, tones.findIndex(([at]) => up <= at))
    const [a, from] = tones[k - 1], [b, to] = tones[k]
    c.copy(from).lerp(to, (up - a) / (b - a))
    const glow = LAMPS.reduce((sum, [x, y, dx, dy, power]) => sum + power / (1 + Math.max(Math.abs(round - x) / dx, Math.abs(up - y) / dy) ** 14), 0)
    data.set([c.r + glow, c.g + glow, c.b + glow, 1].map(THREE.DataUtils.toHalfFloat), i * 4)
  }
  const map = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping, undefined, undefined, THREE.LinearFilter, THREE.LinearFilter)
  map.needsUpdate = true
  return map
}

// across (share of the screen's width), height of its base above the horizon and size (both shares of the screen's height), drift
const WIDE = [[-0.05, 0.035, 0.2, 0.012], [0.47, 0.05, 0.26, 0.008], [0.10, 0.27, 0.12, -0.010], [-0.44, -0.01, 0.17, 0.006]]
const TALL = [[-0.30, 0.02, 0.1, 0.012], [0.42, 0.035, 0.12, 0.008], [0.10, 0.10, 0.045, -0.01], [-0.02, -0.012, 0.09, 0.006]]

/** A pale sun and clouds. place(across, up) turns shares of the screen into a point far away, and unit is the screen's height out there. */
export function createSky() {
  const group = new THREE.Group()
  const sun = new THREE.Mesh(new THREE.CircleGeometry(1, 72), flat({ color: '#FFE9DC' }))
  const halo = new THREE.Mesh(new THREE.CircleGeometry(1, 72), flat({ color: '#FBCBD0' }))
  halo.renderOrder = -12
  sun.renderOrder = -11
  const clouds = [3, 17, 29, 41].map((seed, i) => {
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), cloudPaint(seed))
    cloud.renderOrder = -10 + i
    return cloud
  })
  group.add(halo, sun, ...clouds)
  function update({ wide, place, unit }, rise, time) {
    const size = (wide ? 0.27 : 0.155) * unit
    sun.position.copy(place(wide ? 0.17 : 0, mix(-0.35, wide ? 0.13 : 0.02, rise)))
    halo.position.copy(sun.position)
    sun.scale.setScalar(size)
    halo.scale.setScalar(size * (1.2 + 0.015 * Math.sin(time * 0.8)))
    clouds.forEach((cloud, i) => {
      const [across, up, tall, drift] = (wide ? WIDE : TALL)[i]
      cloud.position.copy(place(across + Math.sin(time * 0.05 + i) * drift * 3 + (1 - rise) * (i % 2 ? 0.35 : -0.35), up + tall * 0.34))
      cloud.scale.setScalar(tall * unit)
    })
  }
  return { group, update }
}


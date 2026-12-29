import * as THREE from 'three'
import { mix, ramp } from '../maths.js'
import { v } from '../props.js'

const ACROSS = 56, DOWN = 26
const OVERLAP = { wide: 0.98, tall: 1.12 }      // bean size against the room each one has: high enough to hide the ground
const SNOW = new THREE.Color('#EBDFBC')

// x as a share of the width; top, depth z and radius in world units, for wide screens and for phones. ask: how the view shifts when that postcard opens
const PEAKS = [
  { farm: 'jilotepeque', phase: 1.1, low: '#3F7350', high: '#93B083', wide: [-0.315, -1.02, 0.35, 2.75], tall: [-0.34, -1.12, 0.3, 1.2], ask: { wide: [0.3, 0.3], tall: [0.3, 0.7] } },
  { farm: 'zege', phase: 0.2, low: '#467B52', high: '#AFC296', wide: [0.085, 1.5, -1.5, 3.5], tall: [0.02, -0.12, -0.8, 1.7], ask: { wide: [-0.25, -0.12], tall: [0, 0.05] } },
  { farm: 'huila', phase: 2.7, low: '#5E8540', high: '#BCC27F', wide: [0.375, -0.12, -0.2, 2.6], tall: [0.36, -0.78, 0, 1.15], ask: { wide: [-0.2, -0.72], tall: [-0.3, 0.4] } },
]

/** Point on a peak: a turns round it (0 faces us), out runs from summit (0) to foot (1). */
function slope({ x, z, foot, rise, radius, phase, sweep }, a, out, target) {
  const ridge = Math.sin(a * 5 + phase + out * 2.4) * 0.055 * Math.sin(Math.PI * Math.min(1, out * 1.15))
  const r = radius * out * (1 + ridge)
  return target.set(x + Math.sin(a) * r, foot + rise * ((1 - out) ** sweep + ridge * 0.8), z + Math.cos(a) * r * 0.5)
}

function cloudShape(puffs) {
  const shape = new THREE.Shape()
  const start = puffs[0][0] - puffs[0][1]
  shape.moveTo(start, 0)
  for (const [x, r] of puffs) shape.absellipse(x, 0, r, r * 0.92, Math.PI, 0, true)
  const [x, r] = puffs.at(-1)
  shape.absarc(x + r * 0.7, -0.09, 0.09, Math.PI / 2, -Math.PI / 2, true)
  shape.absarc(start + 0.05, -0.09, 0.09, -Math.PI / 2, Math.PI / 2, true)
  return new THREE.ShapeGeometry(shape, 24)
}

const flat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, opacity, transparent: opacity < 1, toneMapped: false })

function createSky() {
  const sky = new THREE.Group()
  const disc = new THREE.CircleGeometry(1, 72)
  const halo = [[1.62, '#175A3F'], [1.3, '#22694A'], [1, '#F7B6C2']].map(([r, tone], i) => {
    const mesh = new THREE.Mesh(disc, flat(tone))
    mesh.scale.setScalar(r)
    mesh.position.z = i * 0.01
    return mesh
  })
  const sun = new THREE.Group().add(...halo)
  const bank = [[-0.62, 0.2], [-0.3, 0.33], [0.06, 0.24], [0.36, 0.3], [0.66, 0.16]], wisp = [[-0.5, 0.13], [-0.22, 0.22], [0.12, 0.17], [0.4, 0.1]]
  // place as a share of the width, height and depth, then size, drift and tone
  const clouds = [
    [-0.1, -0.1, -2.6, 1.3, 0.5, '#2E7A56', bank], [0.44, 0.27, -2.8, 1.1, -0.4, '#2E7A56', wisp],
    [0.235, -0.2, 0.25, 0.8, -0.4, '#EAF3E6', bank], [-0.15, -0.255, 1.05, 1.05, 0.7, '#EAF3E6', wisp], [0.5, -0.27, 1.6, 0.9, 0.5, '#CFE3CF', bank],
  ].map(([x, y, z, size, drift, tone, puffs]) => {
    const mesh = new THREE.Mesh(cloudShape(puffs), flat(tone))
    return Object.assign(mesh, { place: { x, y, z, size, drift } })
  })
  sky.add(sun, ...clouds)
  function update(p, time, shown, { wide, width, height }) {
    const small = wide ? 1 : 0.55
    sun.position.set(width * (wide ? 0.285 : 0.27), mix(-height * 0.5, height * (wide ? 0.215 : 0.03), shown) + p * 0.18, -3.4)
    sun.scale.setScalar((wide ? 1.12 : 0.56) * shown + 0.001)
    clouds.forEach((cloud, i) => {
      const { x, y, z, size, drift } = cloud.place
      const side = x > 0.1 ? 1 : -1
      cloud.position.set(width * (x + side * (1 - shown) * 0.9) + drift * (Math.sin(time * 0.12 + i * 2) * 0.35 + (p - 0.5) * 0.5) * small, height * (wide ? y : y * 0.8 - 0.13), z)
      cloud.scale.setScalar(size * small * (1 + 0.02 * Math.sin(time * 0.9 + i)))
    })
  }
  return { sky, update }
}

/** Three peaks: dark solid cores, plus a resting place on the slopes for every bean. */
export function createMountains(count) {
  const group = new THREE.Group()
  const { sky, update: updateSky } = createSky()
  const core = new THREE.MeshLambertMaterial({ color: '#0C3B29', side: THREE.DoubleSide })
  const cores = PEAKS.map(() => new THREE.Mesh(new THREE.PlaneGeometry(1, 1, ACROSS, DOWN), core))
  for (const mesh of cores) mesh.frustumCulled = false
  const land = new THREE.Group().add(...cores)
  group.add(sky, land)
  const homes = Array.from({ length: count }, () => ({ at: v(0, 0, 0), up: v(0, 0, 1), colour: new THREE.Color(), out: 0, peak: 0 }))
  let peaks = [], bean = 0.1, laidFor = 0

  function shapeCore(mesh, peak) {
    const p = mesh.geometry.attributes.position, at = v(0, 0, 0)
    for (let i = 0; i < p.count; i++) {
      slope(peak, ((i % (ACROSS + 1)) / ACROSS - 0.5) * 4.2, Math.floor(i / (ACROSS + 1)) / DOWN, at)
      p.setXYZ(i, peak.x + (at.x - peak.x) * 0.96, at.y - bean * (0.6 + 1.6 * (1 - Math.floor(i / (ACROSS + 1)) / DOWN) ** 6), at.z - bean * 0.6)
    }
    p.needsUpdate = true
    mesh.geometry.computeVertexNormals()
  }
  function settle(home, peak, i, a, out) {
    const { at, up } = home, right = v(0, 0, 0), down = v(0, 0, 0)
    slope(peak, a, out, at)
    slope(peak, a + 0.03, out, right).sub(at)
    slope(peak, a, out + 0.02, down).sub(at)
    up.crossVectors(down, right).normalize()
    at.addScaledVector(up, ((i * 0.618) % 1) * bean * 0.5)
    const level = (at.y - peak.foot) / peak.rise + 0.05 * Math.sin(a * 6 + peak.phase) + 0.05 * Math.sin(i * 12.9)
    home.colour.set(peak.low).lerp(new THREE.Color(peak.high), ramp(level, 0.12, peak.snow)).lerp(SNOW, ramp(level, peak.snow, peak.snow + 0.1)).multiplyScalar(0.9 + 0.2 * ((i * 0.381) % 1))
    home.out = out
  }
  /** Works everything out again, only when the window has changed shape. */
  function layout({ wide, width, height }) {
    if (laidFor === width) return
    laidFor = width
    peaks = PEAKS.map((peak) => {
      const [x, top, z, radius] = wide ? peak.wide : peak.tall
      const reach = wide ? width / 9.5 : width / 2.48, foot = -height * (wide ? 0.56 : 0.68) * (10 - z) / 10
      return { ...peak, x: x * width, z, foot, rise: top - foot, radius: radius * reach, sweep: wide ? 1.32 : 1.08, snow: wide ? 0.62 : 0.74 }
    })
    const areas = peaks.map((peak) => peak.radius * peak.rise), total = areas.reduce((a, b) => a + b)
    bean = (wide ? OVERLAP.wide : OVERLAP.tall) * Math.sqrt(total / count)
    peaks.forEach((peak, k) => shapeCore(cores[k], peak))
    let k = 0, used = 0, share = (areas[0] / total) * count
    homes.forEach((home, i) => {
      if (i >= used + share && k < 2) { used += share; k++; share = (areas[k] / total) * count }
      home.peak = k
      // evenly spread, never clumped, so the slopes have no bald spots
      settle(home, peaks[k], i, Math.asin(((i * 0.7548777) % 1) * 1.98 - 0.99) * 1.08, 0.008 + 0.9 * ((i * 0.5698403) % 1) ** 0.6)
    })
  }
  function update(p, leaving, time, rig) {
    group.visible = leaving < 1
    if (!group.visible) return
    const shown = ramp(p, -0.34, -0.02) * (1 - ramp(leaving, 0, 0.6))
    land.position.y = (ramp(p, -0.46, -0.08) - 1 - leaving) * rig.height
    updateSky(p, time, shown, rig)
  }
  const summit = (k, target) => target.set(peaks[k].x, peaks[k].foot + peaks[k].rise + bean * 0.6, peaks[k].z)
  return { group, homes, layout, update, summit, peaks: PEAKS, beanSize: () => bean }
}

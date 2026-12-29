import * as THREE from 'three'
import { solid, v } from '../props.js'

const LENGTH = 1.5, VEINS = 8
const halfWidth = (u) => 0.92 * u ** 0.62 * (1 - u) ** 0.78           // full in the middle, drawn out to a drip tip

function leafTexture() {
  const w = 1024, h = 512
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const c = canvas.getContext('2d')
  const base = c.createLinearGradient(0, 0, w, 0)
  base.addColorStop(0, '#4C9A3E')
  base.addColorStop(0.3, '#1F7A42')
  base.addColorStop(1, '#0F5A38')
  c.fillStyle = base
  c.fillRect(0, 0, w, h)
  c.lineCap = 'round'
  const stroke = (style, width, draw) => { c.strokeStyle = style; c.lineWidth = width; c.beginPath(); draw(); c.stroke() }
  for (let i = 0; i < VEINS; i++) {
    const x = w * (0.05 + (i / VEINS) * 0.82)
    for (const side of [-1, 1]) {
      const vein = (dx) => () => { c.moveTo(x + dx, h / 2); c.quadraticCurveTo(x + 70 + dx, h / 2 + side * h * 0.25, x + 170 + dx, h / 2 + side * h * 0.5) }
      stroke('rgba(6,52,32,.45)', 26, vein(20))
      stroke('#8CC66A', 7, vein(0))
    }
  }
  stroke('#B4DB84', 17, () => { c.moveTo(0, h / 2); c.lineTo(w, h / 2) })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** A coffee leaf growing along +x: glossy, quilted between the veins, ruffled at the edge. */
function leafGeometry() {
  const g = new THREE.PlaneGeometry(1, 2, 72, 28)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, side = p.getY(i), far = Math.abs(side)
    const quilt = Math.abs(Math.sin((u * VEINS * 1.2 - far * 0.95) * Math.PI)) * 0.035 * Math.sin(far * Math.PI)
    const ruffle = 0.05 * far ** 3 * Math.sin(u * 26 + side) * Math.sin(u * Math.PI)
    p.setXYZ(i, u * LENGTH, 0.34 * Math.sin(u * 2.5) - 0.3 * u * u + far * halfWidth(u) * 0.22 + quilt + ruffle, -side * halfWidth(u) * (1 + 0.04 * Math.sin(u * 30)))
  }
  g.computeVertexNormals()
  return g
}

export function createLeaves() {
  const paint = new THREE.MeshPhysicalMaterial({ map: leafTexture(), roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.22, side: THREE.DoubleSide })
  const geometry = leafGeometry()
  return [0, 1].map(() => solid(geometry, paint))
}

/** Tapers from a knobbly cut end down to the fruit. */
export function createStem() {
  const path = new THREE.CatmullRomCurve3([v(0, -0.08, 0), v(0.01, 0.16, 0), v(0.07, 0.42, 0.02), v(0.22, 0.7, 0.03)])
  const g = new THREE.TubeGeometry(path, 40, 1, 18)
  const p = g.attributes.position, middle = v(0, 0, 0)
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 19) / 40
    path.getPointAt(t, middle)
    const r = 0.062 + 0.05 * Math.exp(-t * 14) + 0.045 * Math.exp((t - 1) * 13)
    p.setXYZ(i, middle.x + (p.getX(i) - middle.x) * r, middle.y + (p.getY(i) - middle.y) * r, middle.z + (p.getZ(i) - middle.z) * r)
  }
  g.computeVertexNormals()
  const stem = new THREE.Group()
  const bark = new THREE.MeshPhysicalMaterial({ color: '#4F8A35', roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.2 })
  const end = solid(new THREE.SphereGeometry(0.108, 20, 12), new THREE.MeshStandardMaterial({ color: '#B9C97A', roughness: 0.6 }), 0.22, 0.7, 0.03)
  end.scale.set(1, 0.34, 1)
  end.rotation.z = -0.5
  stem.add(solid(g, bark), end)
  return stem
}

import * as THREE from 'three'
import { dice, mix, ramp } from '../maths.js'

const COUNT = 220
const BOX = { y: 2.5, z: 2.6 }              // the air they drift through
const PALE = new THREE.Color('#FFFFFF'), PINK = new THREE.Color('#FF8FA6')

/** One cupped petal, its foot at the origin, reaching along +y. */
function petal(length, width) {
  const g = new THREE.PlaneGeometry(1, 1, 4, 6).translate(0, 0.5, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i)
    const half = Math.sin(Math.PI * t ** 0.7) * 0.5 + (t < 0.05 ? 0.08 : 0)
    const x = p.getX(i) * 2 * half
    p.setXYZ(i, x * width, t * length, (x * x * 0.9 + t * t * 0.35) * width)
  }
  g.computeVertexNormals()
  return g
}

function blossom() {
  const parts = Array.from({ length: 5 }, (_, i) => petal(0.042, 0.034).rotateX(0.35).rotateZ((i / 5) * Math.PI * 2))
  const heart = new THREE.SphereGeometry(0.009, 12, 8).translate(0, 0, 0.003)
  return join([...parts, heart], (part) => (part === heart ? '#FFC24A' : '#FFFFFF'))
}

function join(parts, colourOf) {
  const position = [], normal = [], color = [], index = []
  for (const part of parts) {
    const first = position.length / 3, c = new THREE.Color(colourOf(part))
    position.push(...part.attributes.position.array)
    normal.push(...part.attributes.normal.array)
    for (let i = 0; i < part.attributes.position.count; i++) color.push(c.r, c.g, c.b)
    index.push(...Array.from(part.index.array, (n) => n + first))
  }
  const g = new THREE.BufferGeometry()
  for (const [name, data] of [['position', position], ['normal', normal], ['color', color]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, 3))
  return g.setIndex(index)
}

/** Soft round glow for the embers. */
function glow() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 })
  const g = canvas.getContext('2d')
  const light = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [at, colour] of [[0, '#FFF6DC'], [0.14, '#FFE09A'], [0.24, '#FFAE3DCC'], [0.5, '#FF8A2A44'], [1, '#FF7A2000']]) light.addColorStop(at, colour)
  g.fillStyle = light
  g.fillRect(0, 0, 64, 64)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

/** What the roast puts in the air: white coffee blossom, warm pink petals, or slow embers. */
export function createAir(camera, centre) {
  const soft = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true, emissiveIntensity: 0.38 })
  const plain = soft.clone()
  plain.vertexColors = false
  const spark = new THREE.MeshBasicMaterial({ map: glow(), transparent: true, depthWrite: false, toneMapped: false })
  const kinds = [[blossom(), soft, 0.4], [petal(0.050, 0.036), plain, 0.7], [new THREE.PlaneGeometry(0.075, 0.075), spark, 1]].map(([geometry, material, share]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.round(COUNT * share))
    mesh.frustumCulled = false
    return mesh
  })
  const roll = dice(23)
  const bits = Array.from({ length: COUNT }, () => ({ x: roll(), y: roll(), z: roll(), speed: 0.03 + roll() * 0.03, spin: roll() * 7, size: 0.7 + roll() * 0.7 }))
  const dummy = new THREE.Object3D()
  const tone = new THREE.Color(), seen = new THREE.Vector3()

  /** amount is how much of it is falling, hush how strictly it keeps off the words; both 0 to 1. */
  function update(roast, amount, hush, time) {
    const dark = roast > 0.67
    tone.copy(PALE).lerp(PINK, ramp(roast, 0.2, 0.5))
    for (const [k, mesh] of kinds.entries()) {
      mesh.visible = dark === (k === 2)
      if (!mesh.visible) continue
      if (k < 2) mesh.material.emissive.copy(mesh.material.color.copy(tone))
      for (let i = 0; i < mesh.count; i++) {
        place(bits[(i * 7 + k * 31) % COUNT], dark, k === 0, time, ramp(amount * mesh.count - i, 0, 6), hush)
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  /** 1 over the menu, and over the copy while hush is 1: bottom left on wide screens, near the top on tall ones. */
  function overWords(position, wide, hush) {
    const { x, y } = seen.copy(position).project(camera)
    const copy = wide ? (1 - ramp(x, -0.32, -0.12)) * (1 - ramp(y, -0.02, 0.14)) : ramp(y, 0.30, 0.42)
    return Math.max(hush * copy, ramp(y, 0.70, 0.82))
  }
  function place(bit, rises, whole, time, size, hush) {
    const wide = camera.aspect > 1.05
    const travel = (bit.y + time * bit.speed * (rises ? 0.7 : 1)) % 1
    const sway = time * (0.5 + bit.speed * 6) + bit.spin
    const edge = ramp(travel, 0, 0.08) * (1 - ramp(travel, 0.92, 1))
    const near = bit.z > 0.82                       // the rest stay behind the couple, and none drift through them
    const x = (bit.x - 0.5) * (wide ? 3.4 : 1.7), aside = near ? Math.sign(x) * 0.4 : 0
    dummy.position.set(centre.x + x + aside + Math.sin(sway) * 0.09, centre.y + (rises ? travel - 0.5 : 0.5 - travel) * BOX.y, centre.z + (near ? 0.75 : mix(-BOX.z, -0.4, bit.z / 0.82)) + Math.cos(sway * 0.8) * 0.05)
    if (rises) dummy.rotation.set(0, 0, 0)
    else if (whole) dummy.rotation.set(Math.sin(sway) * 0.6, Math.cos(sway * 0.7) * 0.7, sway * 0.6)      // flowers keep their faces to us
    else dummy.rotation.set(sway * 0.7, bit.spin + sway * 0.4, sway * 0.9)
    dummy.scale.setScalar(Math.max(1e-4, size * edge * bit.size * (1 - overWords(dummy.position, wide, hush)) * (rises ? 0.6 + 0.3 * Math.sin(sway * 3) : 1)))
    dummy.updateMatrix()
  }
  return { meshes: kinds, update }
}

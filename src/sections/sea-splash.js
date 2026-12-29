import * as THREE from 'three'
import { clamp01, dice } from '../maths.js'

const EACH = 18

/** Drops thrown up where something breaks the surface. sources: middle and half width of each. */
export function createSplash(sources) {
  const rnd = dice(91)
  const coffee = new THREE.MeshPhysicalMaterial({ color: '#8A4B26', roughness: 0.2, clearcoat: 1 })
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), coffee, sources.length * EACH)
  mesh.frustumCulled = false
  const drops = sources.flatMap(({ x, half }, source) => Array.from({ length: EACH }, () => {
    const side = rnd() * 2 - 1
    return { source, x: x + side * half, vx: side * (0.35 + rnd() * 0.5), vy: 1.5 + rnd() * 1.6, z: 0.1 + rnd() * 0.3, vz: 0.1 + rnd() * 0.5, size: 0.016 + 0.04 * rnd() ** 2, late: rnd() * 0.12 }
  }))
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3()

  /** progress(source) runs 0 to 1 through that splash. */
  function update(progress, level) {
    drops.forEach((d, i) => {
      const t = clamp01(progress(d.source) - 0.1 - d.late) * 1.15
      const y = d.vy * t - 2.9 * t * t
      const vy = d.vy - 5.8 * t
      at.set(d.x + d.vx * t, level + y, d.z + d.vz * t)
      const alive = t > 0 && y > -0.05
      turn.setFromUnitVectors(up, way.set(d.vx, vy, d.vz).normalize())
      const long = 1 + Math.abs(vy) * 0.28
      size.set(d.size, d.size * long, d.size).multiplyScalar(alive ? 1 : 0)
      mesh.setMatrixAt(i, m.compose(at, turn, size))
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update }
}

import * as THREE from 'three'
import { createBeans } from './sections/beans.js'
import { createBrew } from './sections/brew.js'
import { createFruit } from './sections/fruit.js'
import { createMilk } from './sections/milk.js'
import { createShop } from './sections/shop.js'

const FOV = 30
const DISTANCE = 10

/** Everything between the café scenes: one empty space that each section's props pass through. */
export function createWorld(stage, pointer) {
  const scene = stage.addScene(0.55)
  scene.background = new THREE.Color()
  const key = new THREE.DirectionalLight('#FFF6EE', 2.6)
  key.position.set(-4, 7, 8)
  scene.add(key, new THREE.HemisphereLight('#FFFFFF', '#E8B0A8', 1.1))

  const height = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  // where a section's main prop stands: right of the words on wide screens, under them on tall ones
  const rig = { wide: true, x: 0, y: 0, s: 1, width: 1, height }
  const ctx = { scene, camera: stage.camera, canvas: stage.canvas, pointer, rig, p: {} }
  function measure() {
    rig.width = height * stage.camera.aspect
    rig.wide = stage.camera.aspect > 1.05
    Object.assign(rig, rig.wide ? { x: rig.width * 0.22, y: 0, s: Math.min(1, rig.width / 9.5) } : { x: 0, y: -0.95, s: Math.min(0.72, rig.width / 4.1) })
  }
  measure()
  addEventListener('resize', measure)

  const parts = [createFruit(ctx), createBeans(ctx), createBrew(ctx), createMilk(ctx), createShop(ctx)]
  for (const part of parts) scene.add(part.group)

  function update(p, colour, time, dt) {
    const { camera } = stage
    ctx.p = p
    scene.background.copy(colour)
    camera.clearViewOffset()
    camera.fov = FOV
    camera.position.set(pointer.x * 0.22, pointer.y * 0.14, DISTANCE)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const part of parts) part.update(time, dt)
  }
  return { scene, update }
}

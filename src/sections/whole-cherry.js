import * as THREE from 'three'
import { createHalves } from './cherry.js'

let first = null
/** The fruit from the opening, uncut. Copies share one skin. */
export function createCherry() {
  if (!first) {
    const [front, back] = createHalves()
    for (const half of [front, back]) half.remove(...half.children.slice(1))      // only the skin shows on a whole one
    back.rotation.y = Math.PI
    first = new THREE.Group().add(front, back)
  }
  return first.clone()
}

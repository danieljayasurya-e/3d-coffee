import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { dice, ramp } from '../maths.js'
import { beanGeometry, paint, solid } from '../props.js'
import { createLeaves } from './leaf.js'
import { createCherry } from './whole-cherry.js'

// what, across the screen, down the screen, size as a share of the screen's height
const WIDE = [['bean', -0.47, 0.60, 0.022], ['bean', -0.05, 0.60, 0.02], ['bean', -0.29, 0.70, 0.026], ['cherry', -0.41, 0.665, 0.026], ['bean', 0.455, 0.66, 0.026], ['cherry', -0.335, 0.63, 0.022], ['bean', -0.13, 0.655, 0.02], ['sugar', 0.452, 0.545, 0.06]]
const TALL = [['bean', -0.40, 0.745, 0.014], ['bean', 0.41, 0.755, 0.014], ['cherry', -0.36, 0.665, 0.013], ['bean', 0.36, 0.64, 0.01], ['bean', -0.12, 0.768, 0.013], ['cherry', 0.27, 0.768, 0.014], ['bean', -0.28, 0.60, 0.007], ['sugar', 0.38, 0.575, 0.034]]

/** A desert island for two: sugar lumps, with a coffee seedling for a palm. */
function sugarIsland() {
  const island = new THREE.Group()
  const lump = new RoundedBoxGeometry(1, 0.78, 1, 5, 0.13), sugar = paint('#FFF8F1', 0.6)
  for (const [x, y, z, turn] of [[-0.62, 0.05, 0, 0.3], [0.5, 0.0, 0.15, -0.25], [-0.05, 0.02, -0.7, 0.1], [-0.08, 0.76, -0.1, 0.55]]) {
    const cube = solid(lump, sugar, x, y, z)
    cube.rotation.set(0.04 * x, turn, -0.06 * x)
    island.add(cube)
  }
  const trunk = solid(new THREE.CylinderGeometry(0.035, 0.06, 1, 10), paint('#7B4322', 0.6), -0.05, 1.55, -0.1)
  trunk.rotation.z = -0.12
  island.add(trunk)
  const [leaf] = createLeaves()
  for (let i = 0; i < 7; i++) {
    const frond = leaf.clone()
    frond.position.set(0.01, 2.02, -0.1)
    frond.rotation.set(0, (i / 7) * Math.PI * 2 + 0.3, i % 2 ? 0.55 : 0.05, 'YXZ')
    frond.scale.setScalar(0.62)
    island.add(frond)
  }
  return island
}

/** Small things bobbing about between the letters and the boat. */
export function createFlotsam() {
  const group = new THREE.Group(), rnd = dice(23)
  const bean = beanGeometry(28, 20), roast = new THREE.MeshPhysicalMaterial({ color: '#9A5228', roughness: 0.32, vertexColors: true, clearcoat: 0.7 })
  const make = { bean: () => solid(bean, roast), cherry: createCherry, sugar: sugarIsland }
  const things = WIDE.map(([what], i) => {
    const body = make[what]()
    group.add(body)
    return { what, body, phase: rnd() * 6.3, delay: i * 0.03 }
  })

  function update(p, view, water, time) {
    things.forEach(({ what, body, phase, delay }, i) => {
      const [, across, down, share] = (view.wide ? WIDE : TALL)[i]
      const away = view.awayAt(down), spot = view.place(across, 0, away)
      const size = share * away * view.span
      const x = spot.x + Math.sin(time * 0.17 + phase) * size * 0.8, z = spot.z
      const h = water.heightAt(x, z), slope = (water.heightAt(x + 0.08, z) - h) / 0.08
      const rise = ramp(p, -0.12 + delay, 0.16 + delay)
      body.scale.setScalar(size)
      body.position.set(x, water.uniforms.level.value + h + size * (what === 'sugar' ? 0.1 : 0.22) - (1 - rise) * size * 6, z)
      if (what === 'sugar') body.rotation.set(0, 0.5 + Math.sin(time * 0.2) * 0.1, Math.atan(slope) * 0.5)
      else body.rotation.set(-0.9 + 0.2 * Math.sin(time * 0.9 + phase), 0.3 * Math.sin(time * 0.4 + phase), phase + Math.atan(slope) + 0.15 * Math.sin(time * 0.7 + phase))
      body.visible = rise > 0
    })
  }
  return { group, update }
}

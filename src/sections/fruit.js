import * as THREE from 'three'
import { clamp01, dice, mix, ramp } from '../maths.js'
import { v } from '../props.js'
import { createHalves, skinSpots, TOP } from './cherry.js'
import { createDrops } from './drops.js'
import { createLeaves, createStem } from './leaf.js'

const HINGE = 0.93, BURST = 0.17
const BUBBLES = 90, JUICE = 64
const back = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2        // overshoots, then settles
const pose = new THREE.Object3D()

function wetHalf(half, seed) {
  const spots = skinSpots(34, seed)
  const drops = createDrops(spots.length, '#FFC2C8', 0.16)
  spots.forEach(({ at, out, size }, i) => {
    pose.position.copy(at)
    pose.quaternion.setFromUnitVectors(v(0, 0, 1), out)
    pose.scale.set(size, size * 1.15, size * 0.6)
    pose.updateMatrix()
    drops.setMatrixAt(i, pose.matrix)
  })
  half.add(drops)
}

function createBubbles() {
  const rnd = dice(5)
  const mesh = createDrops(BUBBLES, '#FFE1D2', 0.1, 24)
  const each = Array.from({ length: BUBBLES }, () => ({ x: rnd() - 0.5, z: -2 + rnd() * 4, size: 0.05 + 0.26 * rnd() ** 3, start: rnd(), speed: 0.75 + rnd() * 0.8, sway: rnd() * 7 }))
  function update(p, time, { width, height }) {
    mesh.visible = p < 0.1
    if (!mesh.visible) return
    each.forEach((b, i) => {
      const rise = (p + 0.95) * 1.5 * b.speed - b.start * 0.62 + 0.02 * Math.sin(time * 1.3 + b.sway)
      pose.position.set(b.x * width * 1.15 + 0.12 * Math.sin(time * 1.6 + rise * 9 + b.sway), mix(-height * 0.68, height * 0.75, rise), b.z)
      pose.rotation.set(0, 0, 0)
      const wobble = 0.06 * Math.sin(time * 5 + b.sway)
      pose.scale.set(1 + wobble, 1 - wobble, 1).multiplyScalar(b.size * Math.min(1, width / 6 + 0.3))
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update }
}

/** Juice thrown from the seam as it tears: each drop's arc depends only on how far we have scrolled. */
function createJuice() {
  const rnd = dice(23)
  const mesh = createDrops(JUICE, '#F0405A', 0.78)
  const each = Array.from({ length: JUICE }, () => {
    const a = rnd() * Math.PI * 2, push = 0.7 + rnd() * 1.6
    return { from: v(0, Math.sin(a) * 0.9, 0.35 + rnd() * 0.5), go: v((rnd() - 0.5) * 3.6, 1.1 + Math.sin(a) * 0.9 + rnd() * 1.5, 0.4 + rnd() * 1.2).multiplyScalar(push), size: 0.022 + 0.075 * rnd() ** 2.5, late: rnd() * 0.05 }
  })
  const speed = v(0, 0, 0)
  function update(p) {
    mesh.visible = p > BURST && p < 0.78
    if (!mesh.visible) return
    each.forEach(({ from, go, size, late }, i) => {
      const t = Math.max(0, (p - BURST - late) * 3.4)
      pose.position.copy(from).addScaledVector(go, t)
      pose.position.y -= 2.6 * t * t
      speed.set(go.x, go.y - 5.2 * t, 0)
      pose.rotation.set(0, 0, Math.atan2(speed.y, speed.x))
      const stretch = Math.min(0.7, speed.length() * 0.11)
      pose.scale.set(1 + stretch, 1 - stretch * 0.4, 1).multiplyScalar(size * ramp(t, 0, 0.12) * (1 - ramp(p, 0.55, 0.78)))
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update }
}

/** The cherry: rises out of the coffee, splits like a book, and lets its two beans go. */
export function createFruit(ctx) {
  const group = new THREE.Group()
  const cherry = new THREE.Group()
  const halves = createHalves(), leaves = createLeaves(), stem = createStem()
  const bubbles = createBubbles(), juice = createJuice()
  halves.forEach((half, i) => wetHalf(half, 40 + i))
  cherry.add(...halves, ...halves.map((half) => half.bean), ...leaves, stem, juice.mesh)
  group.add(cherry, bubbles.mesh)
  const lean = new THREE.Vector2(), seat = v(0, 0, 0), meet = v(0, 0, 0)

  function openHalf(half, side, open, leave, time) {
    const turn = open * 1.4
    half.position.set(side * (Math.sin(turn) * HINGE + open * 0.05 + leave * 1.5), open * side * 0.06 - leave * leave * 7, (Math.cos(turn) - 1) * HINGE + open * HINGE)
    half.rotation.set(leave * 1.4, side * (turn - Math.PI / 2), -side * (open * 0.1 + leave * 1.1))
    flingBean(half.bean, side, open, leave, time)
  }
  /** Rests in its half, then leaps out to meet its twin; both vanish where the swarm bursts out. */
  function flingBean(bean, side, open, leave, time) {
    const turn = open * 1.4, pop = ramp(leave, 0, 0.3), nudge = open * 0.03 * (1 + Math.sin(time * 1.4 + side)) - 0.03
    seat.set(Math.sin(turn - Math.PI / 2) * side * nudge, 0, Math.cos(turn - Math.PI / 2) * nudge)
    bean.position.set(side * (Math.sin(turn) * HINGE + open * 0.05), open * side * 0.06, (Math.cos(turn) - 1) * HINGE + open * HINGE).add(seat)
    bean.position.lerp(meet.set(side * 0.3, 1.1, 1.6), pop)
    bean.rotation.set(pop * 6.3, side * (turn - Math.PI / 2 + pop * 3), -side * (open * 0.1 - pop * 0.6))
    bean.scale.setScalar(0.635 * (1 + 0.35 * ramp(leave, 0.22, 0.3)) * (1 - ramp(leave, 0.3, 0.37)))
  }
  function hangLeaf(leaf, half, side, open, time) {
    leaf.position.set(half.position.x, half.position.y + TOP * Math.cos(half.rotation.x), half.position.z - 0.02 - open * 0.12)
    const flutter = 0.05 * Math.sin(time * 1.7 + side) + half.rotation.x * 0.5
    leaf.rotation.set(0.95, side > 0 ? -0.12 : Math.PI, side > 0 ? 0.28 + flutter : (ctx.rig.wide ? -0.4 : -0.4 - open * 0.45) - flutter, 'ZYX')
    leaf.scale.setScalar(side > 0 ? 0.86 : 0.74)
  }

  function update(time, dt) {
    const p = ctx.p.fruit, { rig, pointer } = ctx
    group.visible = p > -0.9 && p < 1.85
    if (!group.visible) return
    lean.lerp(pointer, 1 - Math.exp(-5 * dt))
    const rise = clamp01((p + 0.72) / 0.6), up = back(rise)
    const squeeze = ramp(p, 0.06, BURST) * (1 - ramp(p, BURST, 0.24))
    const open = p < BURST ? 0 : back(ramp(p, BURST, 0.72)), leave = clamp01((p - 1) / 0.7)
    const size = rig.s * (rig.wide ? 1.16 : 1.02 - 0.07 * open)
    cherry.position.set(rig.x + (rig.wide ? -0.16 : 0.06) * open, rig.y - 0.2 * size + mix(-5.2, 0, up) + 0.04 * Math.sin(time * 1.1), 0)
    const shut = 1 - ramp(p, 0.02, 0.4)
    cherry.rotation.set(0.12 + lean.y * -0.14 + (1 - up) * 0.8, shut * (0.55 * Math.sin(time * 0.35) - 0.45) + (1 - rise) * -4 + lean.x * 0.22, (rig.wide ? 0.12 : 0.12 + open * 0.55) * (1 - open * (rig.wide ? 0.7 : 0)))
    cherry.scale.set(size * (1 + squeeze * 0.09), size * (1 - squeeze * 0.12), size * (1 + squeeze * 0.09))
    halves.forEach((half, i) => {
      openHalf(half, i ? 1 : -1, open, leave, time)
      hangLeaf(leaves[i], half, i ? 1 : -1, open, time)
    })
    stem.position.copy(leaves[1].position)
    stem.rotation.z = halves[1].rotation.z
    juice.update(p)
    bubbles.update(p, time, rig)
  }
  return { group, update }
}

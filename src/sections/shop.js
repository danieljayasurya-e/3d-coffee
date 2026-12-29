import * as THREE from 'three'
import { FARMS } from '../farms.js'
import { live } from '../live.js'
import { clamp01, dice, mix } from '../maths.js'
import { beanGeometry, paint, solid } from '../props.js'
import { BAG, createBag } from './bag.js'
import { createCherry } from './whole-cherry.js'

const { damp } = THREE.MathUtils
const IDS = Object.keys(FARMS)
const FALL = 0.24                        // how much scrolling one landing takes

const SPOTS = [[-1.6, 1.0], [-1.32, 1.55], [-1.05, 1.25], [-0.86, 1.8], [-0.98, 0.75, 1], [0.9, 1.7, 1], [0.84, 1.15], [1.12, 1.35], [1.4, 1.0], [1.62, 1.6]]      // left to right, nearness, 1 for a cherry

/** Soft dark spot under something that stands on the floor. */
function createShadow() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 })
  const g = canvas.getContext('2d')
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, alpha] of [[0, 1], [0.45, 0.72], [0.75, 0.22], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${alpha})`)
  g.fillStyle = fade
  g.fillRect(0, 0, 128, 128)
  const material = new THREE.MeshBasicMaterial({ color: '#33452F', map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, toneMapped: false })
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
  spot.rotation.x = -Math.PI / 2
  spot.renderOrder = -1
  return spot
}

/** Falls in, lands with a squash and settles. t runs 0 to 1. */
function landing(t) {
  const hit = 0.42
  if (t < hit) return { y: 5.6 * (1 - (t / hit) ** 2), stretch: 1 + 0.16 * Math.sin((t / hit) * Math.PI) }
  const after = (t - hit) / (1 - hit)
  return { y: 0.34 * Math.max(0, Math.sin(after * 9.4)) * (1 - after) ** 3, stretch: 1 - 0.26 * Math.exp(-after * 4) * Math.cos(after * 15) * (1 - after) }
}

/** Crouches, then hops up and away. */
function leaving(t) {
  const crouch = Math.sin(clamp01(t / 0.35) * Math.PI)
  const up = clamp01((t - 0.25) / 0.75)
  return { y: 7.5 * up * up, stretch: 1 - 0.2 * crouch + 0.2 * Math.sin(up * Math.PI) }
}

/** Beans and cherries lying about, dropped in with the bags. */
function createScatter() {
  const group = new THREE.Group()
  const rnd = dice(5)
  const bean = beanGeometry(24, 18), roast = paint('#5A2A14', 0.35, { vertexColors: true })
  const things = SPOTS.map(([across, z, what]) => {
    const mesh = what ? createCherry() : solid(bean, roast)
    const size = what ? 0.15 : 0.1 + rnd() * 0.035
    mesh.scale.setScalar(size)
    mesh.rotation.set(-1.2 + rnd() * 0.5, rnd() * 0.5, rnd() * 6.3)
    group.add(mesh)
    return { mesh, size, across, z, delay: rnd() * 0.14 }
  })
  function update(p, at) {
    for (const { mesh, size, across, z, delay } of things) {
      const { y } = p < 0.5 ? landing(clamp01((p + 0.36 - delay) / FALL)) : leaving(clamp01((p - 1 - delay) / 0.3))
      mesh.position.set(at.x + across * at.size * 1.7, at.y + y + size * 0.6, z)
    }
  }
  return { group, update }
}

/** Where the row stands for this screen. */
function layout({ wide, width, s }) {
  return wide
    ? { x: width * 0.22, y: -1.86, gap: width * (0.12 + 0.06 * s), size: 1.01 * s, z: 1.1, back: -0.6 }
    : { x: 0, y: -2.06, gap: width * 0.31, size: 1.07 * s, z: 1, back: -0.8 }
}

/** Lays see-through DOM buttons over the parts of the bags that show, so they can be clicked, tabbed to and read out. */
function createButtonMover(camera, canvas) {
  const pin = document.querySelector('#shop .pin')
  const corner = new THREE.Vector3()
  const { width, height, depth } = BAG

  function outline(bag) {
    let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity
    for (let i = 0; i < 8; i++) {
      corner.set((i & 1 ? 0.5 : -0.5) * width, i & 2 ? height : 0, (i & 4 ? 0.5 : -0.5) * depth).applyMatrix4(bag.matrixWorld).project(camera)
      left = Math.min(left, corner.x); right = Math.max(right, corner.x)
      bottom = Math.min(bottom, corner.y); top = Math.max(top, corner.y)
    }
    return { left, right, top, bottom }
  }

  return (bags) => {
    const boxes = bags.map(({ bag }) => outline(bag))
    const front = boxes[bags.findIndex(({ id }) => id === live.bag)]
    const w = canvas.clientWidth / 2, h = canvas.clientHeight / 2, shift = pin.getBoundingClientRect().top
    bags.forEach(({ button }, i) => {
      const box = boxes[i], { top, bottom } = box
      const before = box.left + box.right < front.left + front.right
      const left = box === front || before ? Math.max(box.left, -1) : Math.max(box.left, front.right)
      const right = box === front || !before ? Math.min(box.right, 1) : Math.min(box.right, front.left)
      button.style.transform = `translate(${(left + 1) * w}px, ${(1 - top) * h - shift}px)`
      button.style.width = `${Math.max(0, right - left) * w}px`
      button.style.height = `${(top - bottom) * h}px`
    })
  }
}

/** The chosen bag takes the middle; the other two stand either side: -1, 0 or 1. */
const slotOf = (i) => ((i - IDS.indexOf(live.bag) + 4) % 3) - 1

export function createShop(ctx) {
  const { rig, pointer } = ctx
  const group = new THREE.Group()
  group.rotation.x = 0.1                 // tips the floor so a little of it shows
  const metal = paint('#F1D9B4', 0.3, { metalness: 0.55 })
  const scatter = createScatter()
  group.add(scatter.group)
  const placeButtons = createButtonMover(ctx.camera, ctx.canvas)
  const bags = IDS.map((id, i) => {
    const bag = createBag(id, i * 2.1, metal)
    const shadow = createShadow()
    group.add(shadow, bag)
    return { i, id, bag, shadow, front: 0, slot: slotOf(i), button: document.querySelector(`.bags [data-bag="${id}"]`) }
  })

  function pose({ i, bag, shadow, front, slot }, p, at, time) {
    const { y, stretch } = p < 0.5 ? landing(clamp01((p + 0.44 - i * 0.1) / FALL)) : leaving(clamp01((p - 0.98 - i * 0.07) / 0.34))
    const hop = Math.sin(front * Math.PI) * 0.3
    const size = at.size * mix(0.8, 1, front)
    bag.position.set(at.x + slot * at.gap, at.y + y + hop, mix(at.back, at.z, front))
    bag.scale.set(size / Math.sqrt(stretch), size * stretch, size / Math.sqrt(stretch))
    const sway = Math.sin(time * 0.9 + i) * 0.05
    bag.rotation.set(0, mix(-slot * 0.3, sway * 1.6 + pointer.x * 0.35, front), sway * 0.3 * front)
    bag.paper.color.setScalar(mix(0.8, 1, front))
    const lift = clamp01((y + hop) / 4)
    shadow.position.set(bag.position.x, at.y, bag.position.z)
    shadow.scale.set(size * mix(3, 1.6, lift), size * mix(1.9, 1, lift), 1)
    shadow.material.opacity = 0.62 * (1 - lift) ** 2
  }

  function update(time, dt) {
    const p = ctx.p.shop
    group.visible = p > -0.5 && p < 1.6
    if (!group.visible) return
    const at = layout(rig)
    for (const it of bags) {
      const place = slotOf(it.i)
      it.front = damp(it.front, place === 0 ? 1 : 0, 6, dt)
      it.slot = damp(it.slot, place, 6, dt)
      pose(it, p, at, time)
    }
    scatter.update(p, at)
    group.updateMatrixWorld(true)
    placeButtons(bags)
  }
  return { group, update }
}

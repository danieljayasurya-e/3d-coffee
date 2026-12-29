import * as THREE from 'three'
import { art } from '../art.js'
import { pen } from '../drawing.js'
import { clamp01, mix, ramp } from '../maths.js'
import { paint, solid, v } from '../props.js'
import { DEPTH, SURFACE, TABLE, blob, createBigCup, createBiscuit, createDoily, createJug, createSaucer, createSpoon, inside } from './milk-props.js'

const ABOVE = 1.17                 // how far the cup leans towards us while people draw
const SIZE = 0.93, REST = 0.82    // the whole table, and the jug on it
const pop = (t) => { const x = clamp01(t) - 1; return 1 + 2.4 * x ** 3 + 1.4 * x * x }       // overshoots a little, then settles
const between = (x, a, b) => clamp01((x - a) / (b - a))

function createSurface() {
  const map = new THREE.CanvasTexture(art)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  art.addEventListener('paint', () => { map.needsUpdate = true })
  const round = new THREE.CircleGeometry(SURFACE + 0.01, 96)
  const surface = new THREE.Group()
  surface.add(solid(round, paint('#E8E6E6', 0.85, { map, envMapIntensity: 0.25 })))
  // while the cup fills there is no picture yet: plain coffee lies on top and fades away
  surface.plain = solid(round, paint('#6B3517', 0.35, { transparent: true }), 0, 0, 0.004)
  surface.add(surface.plain)
  surface.rotation.x = -Math.PI / 2
  return surface
}

function createTable() {
  const table = new THREE.Group()
  const spoon = createSpoon(), biscuit = createBiscuit()
  spoon.position.set(-1.72, TABLE + 0.33, -1.12)
  spoon.rotation.set(0.1, 0.94, 0.1)
  biscuit.position.set(-1.62, TABLE + 0.32, 1.02)
  biscuit.rotation.set(-1.32, 0.14, 0.5)
  table.add(createDoily(), createSaucer(), spoon, biscuit)
  return table
}

function createStream() {
  const geometry = new THREE.CylinderGeometry(0.03, 0.045, 1, 14, 1).translate(0, -0.5, 0)
  return solid(geometry, paint('#FFF8EC', 0.3))
}

/** Lays the transparent drawing pad exactly over the coffee. */
function createPad({ camera, canvas }) {
  const pad = document.querySelector('#milk .pad'), pin = pad.parentElement
  const at = v(0, 0, 0)
  const spot = (surface, x, y) => {
    at.set(x * SURFACE, y * SURFACE, 0).applyMatrix4(surface.matrixWorld).project(camera)
    return [((at.x + 1) / 2) * canvas.clientWidth, ((1 - at.y) / 2) * canvas.clientHeight]
  }
  return (surface, usable) => {
    pad.style.pointerEvents = usable ? 'auto' : 'none'
    if (!usable) return
    surface.updateWorldMatrix(true, false)
    const [[left], [right], [, top], [, bottom]] = [spot(surface, -1, 0), spot(surface, 1, 0), spot(surface, 0, 1), spot(surface, 0, -1)]
    const { top: shift } = pin.getBoundingClientRect()
    Object.assign(pad.style, { left: `${(left + right) / 2}px`, top: `${(top + bottom) / 2 - shift}px`, width: `${right - left}px`, height: `${bottom - top}px` })
  }
}

export function createMilk(ctx) {
  const group = new THREE.Group(), stand = new THREE.Group()
  const cup = createBigCup(), surface = createSurface(), table = createTable()
  const jug = createJug(), stream = createStream(), mark = blob(0.26, '#3A1408', 0.32, 0)
  const layPad = createPad(ctx)
  mark.renderOrder = 2
  cup.rotation.y = -0.62
  stand.add(cup, surface, table, jug, stream, mark)
  group.add(stand)
  const seat = v(3, 0, 0), aim = v(0, 0, 0)
  let flow = 0

  /** Slides in standing up, is filled, leans over to show its coffee, and at the end grows until the coffee is all there is. */
  function placeCup(p) {
    const { rig, pointer } = ctx
    const come = pop(between(p, -0.68, -0.44)), lean = ramp(p, -0.27, -0.04), dive = ramp(p, 0.82, 1.09)
    const cover = (1.12 * Math.hypot(rig.width, rig.height)) / 2 / SURFACE
    const near = dive ** 1.7
    group.position.set(mix(rig.x + (1 - come) * rig.width * 0.8, 0, dive), mix(rig.y + mix(-0.62, 0.08, lean) * rig.s, 0, dive), 0)
    group.scale.setScalar(mix(rig.s * SIZE, cover, near))
    const wobble = Math.sin(between(p, -0.54, -0.36) * Math.PI * 2) * 0.09
    stand.rotation.set(mix(mix(0.42, ABOVE - pointer.y * 0.05, lean), Math.PI / 2, dive), 0, wobble + pointer.x * -0.03 * lean * (1 - dive))
    cup.rotation.y = -0.62 - (1 - come) * 4
    table.rotation.y = (1 - come) * -3
    table.visible = jug.visible = near < 0.9
  }

  function fill(p) {
    const level = ramp(p, -0.45, -0.22)
    surface.visible = level > 0.01
    surface.position.y = -DEPTH * (1 - level)
    surface.scale.setScalar(inside(surface.position.y) / SURFACE)
    surface.plain.material.opacity = 1 - ramp(p, -0.24, -0.06)
    surface.plain.visible = surface.plain.material.opacity > 0
  }

  /** The jug hangs over the pointer, up and to the right of what is being drawn, and rests beside the cup otherwise. */
  function moveJug(p, time, dt) {
    const busy = (pen.over || pen.pouring) && p > -0.1 && p < 0.74
    const { wide } = ctx.rig
    const here = pop(between(p, -0.26, -0.02)) * (1 - ramp(p, 0.72, 0.86))
    if (busy) aim.set(pen.x * SURFACE, pen.pouring ? 0.52 : 0.8 + Math.sin(time * 2.2) * 0.03, pen.y * SURFACE)
    else aim.set((wide ? 1.68 : 0.85) + (1 - here) * 4, TABLE - 0.06 + jug.standing * REST + (1 - here) * 1.5, wide ? -1.72 : 2.75)
    seat.lerp(aim, 1 - Math.exp(-dt * (pen.pouring ? 24 : 9)))
    flow += ((busy && pen.pouring ? 1 : 0) - flow) * (1 - Math.exp(-dt * 16))
    jug.position.copy(seat)
    jug.rotation.set(0, 0.62, (busy ? 0.3 : 0) + flow * 0.55, 'YXZ')
    jug.scale.setScalar(busy ? 0.68 : REST)
    stream.visible = flow > 0.35
    stream.position.copy(seat)
    stream.scale.set(flow, Math.max(0.01, seat.y), flow)
    mark.visible = busy
    mark.position.set(seat.x + 0.06, 0.012, seat.z + 0.05)
  }

  function update(time, dt) {
    const p = ctx.p.milk
    group.visible = p > -0.82 && p < 1.2
    layPad(surface, group.visible && p > -0.12 && p < 0.76)
    if (!group.visible) return
    placeCup(p)
    fill(p)
    moveJug(p, time, dt)
  }
  return { group, update }
}

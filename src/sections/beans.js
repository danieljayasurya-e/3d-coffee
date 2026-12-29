import * as THREE from 'three'
import { clamp01, dice, mix, ramp } from '../maths.js'
import { beanGeometry, v } from '../props.js'
import { live } from '../live.js'
import { recipe } from '../recipe.js'
import { createDrum, INSIDE } from './drum.js'
import { createLabels } from './labels.js'
import { createMountains } from './mountains.js'
import { tumble, turnPerLap } from './tumble.js'

const COUNT = 1700
const DRUM_BEAN = 0.088, GRAIN = 0.043
const TILT = 0.32                                   // the dripper leans towards us by this much
const X = v(1, 0, 0), Z = v(0, 0, 1)
const ROAST = [[0, '#B9BE78'], [0.12, '#C7A655'], [0.3, '#A9602A'], [0.5, '#74371A'], [0.72, '#43200F'], [1, '#1D0D09']].map(([at, hex]) => [at, new THREE.Color(hex)])
const PAGE = [[0, '#EDBE5B'], [0.5, '#C98A3B'], [1, '#4A2012']].map(([at, hex]) => [at, new THREE.Color(hex)])
const RAW = new THREE.Color('#BFC68A'), GROUND = new THREE.Color('#6A3C22')

function pick(stops, at, target) {
  const i = Math.max(1, stops.findIndex(([stop]) => at <= stop))
  const [a, from] = stops[i - 1], [b, to] = stops[i]
  return target.copy(from).lerp(to, (at - a) / (b - a))
}
const bezier = (out, a, b, c, d, t) => {
  const u = 1 - t
  return out.copy(a).multiplyScalar(u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t)
}

/** The crease is drawn per pixel, so 1700 beans can stay light and still look crisp. */
function beanPaint() {
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.5 })
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBean;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBean = position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBean;').replace('#include <color_fragment>', `#include <color_fragment>
      float off = abs(vBean.x - 0.07 * sin(vBean.y * 3.4));
      float crease = (1.0 - smoothstep(0.05, 0.13, off)) * step(0.0, vBean.z) * smoothstep(1.0, 0.8, abs(vBean.y));
      diffuseColor.rgb *= 1.0 - 0.62 * crease;`)
  }
  return paint
}

/** Where each grain ends up in the paper cone: a third on top, the rest against the sides. */
function coneHomes(rnd) {
  return Array.from({ length: COUNT }, (_, i) => {
    const onTop = i % 5 < 2, h = onTop ? 0.3 + rnd() * 0.03 : mix(-0.52, 0.3, Math.sqrt(rnd()))
    const reach = (0.1 + (h + 0.55) * 0.773) * (onTop ? Math.sqrt(rnd()) : 0.9 + rnd() * 0.06), a = rnd() * Math.PI * 2
    return v(Math.cos(a) * reach, h, Math.sin(a) * reach)
  })
}

function castBeans() {
  const rnd = dice(9), cone = coneHomes(rnd)
  return cone.map((grain) => ({
    grain, lap: rnd(), depth: Math.sqrt(rnd()), wild: rnd() ** 3, z: rnd(), late: rnd(), fan: v(rnd() - 0.5, rnd(), rnd() - 0.5), hops: rnd() < 0.03, tint: 0.86 + rnd() * 0.28,
    spin: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3)), turn: v(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), rest: new THREE.Quaternion(),
  }))
}

/** One swarm of beans, three jobs: mountains, roasting drum, dripper. */
export function createBeans(ctx) {
  const group = new THREE.Group()
  const paint = beanPaint()
  const mesh = new THREE.InstancedMesh(beanGeometry(12, 8), paint, COUNT)
  mesh.frustumCulled = false
  mesh.setColorAt(0, RAW)
  const beans = castBeans(), mountains = createMountains(COUNT), drum = createDrum(), labels = createLabels(ctx, group, mountains)
  group.add(mesh, mountains.group, drum.group)

  const parked = new THREE.Object3D()                // where the drum stands: beans aim here while it is still rolling
  let heat = 0.5, clock = 0, sentHex = '', laidFor = 0
  const excited = [0, 0, 0]
  const now = { farm: 0, roast: 0, brew: 0, time: 0, farmSize: 0.1 }
  const pageColour = new THREE.Color(), roastColour = new THREE.Color(), colour = new THREE.Color(), blend = new THREE.Color()
  const at = v(0, 0, 0), from = v(0, 0, 0), next = v(0, 0, 0), high = v(0, 0, 0), over = v(0, 0, 0), size = v(0, 0, 0)
  const turn = new THREE.Quaternion(), roll = new THREE.Quaternion(), matrix = new THREE.Matrix4(), lapSpot = {}

  function feelHeat(dt) {
    heat += ((recipe.roast ?? 0.5) - heat) * (1 - Math.exp(-4 * dt))
    const hex = `#${pick(PAGE, heat, pageColour).getHexString()}`
    if (hex === sentHex) return
    sentHex = hex
    document.dispatchEvent(new CustomEvent('tint', { detail: ['roast', hex] }))
  }

  function layout(rig) {
    mountains.layout(rig)
    now.farmSize = mountains.beanSize()
    if (laidFor === rig.width) return
    laidFor = rig.width
    beans.forEach((bean, i) => {
      const { up } = mountains.homes[i]
      bean.rest.setFromUnitVectors(Z, high.copy(up).multiplyScalar(i % 3 ? 1 : -1)).multiply(roll.setFromAxisAngle(Z, bean.late * 6.3)).multiply(turn.setFromAxisAngle(X, (bean.lap - 0.5) * 0.7))
    })
  }

  /** Bursts out of the cherry, fans up and rains down on its slope, the feet of the mountains first. */
  function onFarm(bean, home) {
    const start = -0.68 + (1 - home.out) * 0.34 + bean.late * 0.1, t = clamp01((now.farm - start) / 0.26)
    size.setScalar(now.farmSize * ramp(t, 0, 0.16))
    turn.copy(bean.rest)
    if (t === 1) {
      const wave = excited[home.peak]
      at.copy(home.at)
      if (wave > 0.001) at.y += wave * now.farmSize * 1.5 * Math.max(0, Math.sin(now.time * 6.5 + home.out * 11 + bean.late))
      return
    }
    const { rig } = ctx
    from.set(rig.x + bean.fan.x * 0.3, rig.y + 0.9 * rig.s, 1.6)
    high.set(rig.x + bean.fan.x * rig.width * 1.1, rig.height * (0.5 + bean.fan.y * 0.5), 1.6 + bean.fan.z * 2)
    over.copy(home.at).add(next.set(0, 2.4, 0.5))
    bezier(at, from, high, over, home.at, 1 - (1 - t) ** 1.5)
    turn.multiply(roll.setFromAxisAngle(bean.turn, (1 - t) * 9))
  }

  /** Riding the drum. */
  function inDrum(bean) {
    const lap = (clock + bean.lap) % 1
    tumble(lap, bean.depth * 0.96, bean.wild, heat, lapSpot)
    next.set(lapSpot.x * (INSIDE - 0.06), lapSpot.y * (INSIDE - 0.06), mix(-0.72, 0.2, bean.z))
    if (bean.hops) {
      const beat = clamp01(((now.time * 0.55 + bean.late * 7) % 1) / 0.45), leap = Math.sin(Math.PI * beat) * ramp(heat, 0.3, 0.5)
      next.add(high.set(bean.fan.x * 0.7 * leap, leap * (0.5 + bean.fan.y * 0.6), leap * 1.1))
    }
    next.applyMatrix4(parked.matrix)
    roll.setFromAxisAngle(Z, lapSpot.roll).multiply(bean.spin)
  }

  /** Lifts off the slope, circles the drum once and drops in through the open front. */
  function toDrum(bean, home) {
    const start = -0.82 + home.out * 0.24 + bean.late * 0.12, t = ramp(now.roast, start, start + 0.36)
    if (t === 0) return 0
    inDrum(bean)
    const s = parked.scale.x
    if (t < 1) {
      const { x, y } = parked.position, bulge = Math.sin(Math.PI * t), a = t * Math.PI * 2
      const dx = mix(at.x, next.x, t) - x, dy = mix(at.y, next.y, t) - y, wide = 1 + 0.35 * bulge
      next.set(x + (dx * Math.cos(a) - dy * Math.sin(a)) * wide, y + (dx * Math.sin(a) + dy * Math.cos(a)) * wide, mix(at.z, next.z, t) + bulge * (0.9 + bean.wild))
      turn.slerp(roll, t)
    } else turn.copy(roll)
    at.copy(next)
    size.lerp(over.setScalar(DRUM_BEAN * s), t)
    return t
  }

  /** Leaps out of the drum, breaks into grains overhead and pours into the dripper from the bottom up. */
  function toDripper(bean) {
    const order = clamp01((bean.grain.y + 0.52) / 0.85), start = -0.83 + bean.late * 0.1, end = -0.5 + order * 0.26 + bean.lap * 0.1
    const t = clamp01((now.brew - start) / (end - start))
    if (t === 0) return 0
    const { rig } = ctx
    next.copy(bean.grain).add(high.set(0, 0.35, 0)).multiplyScalar(rig.s).applyAxisAngle(X, TILT)
    next.x += rig.x
    next.y += rig.y
    from.copy(at)
    high.set(rig.x + bean.fan.x * 3.6 * rig.s, at.y + (2 + bean.fan.y * 1.4) * rig.s, at.z + 1)
    over.set(rig.x + bean.fan.x * 0.3 * rig.s, rig.y + 2.9 * rig.s, bean.fan.z * 0.3 * rig.s)
    bezier(at, from, high, over, next, t)
    turn.multiply(roll.setFromAxisAngle(bean.turn, t * 8))
    const broken = ramp(t, 0.34, 0.5), pop = 1 + 0.5 * Math.sin(Math.PI * ramp(t, 0.24, 0.4))
    size.lerp(over.setScalar(GRAIN * rig.s * (0.8 + bean.tint * 0.3)), broken).multiplyScalar(pop * (1 - ramp(now.brew, -0.1, 0.05)))
    return broken
  }

  function placeBeans() {
    beans.forEach((bean, i) => {
      const home = mountains.homes[i]
      onFarm(bean, home)
      const roasting = now.roast > -0.83 ? toDrum(bean, home) : 0
      colour.copy(home.colour)
      if (roasting) colour.lerp(blend.copy(RAW).lerp(roastColour, ramp(now.roast, -0.45, -0.12)).multiplyScalar(bean.tint), roasting)
      if (now.brew > -0.83) colour.lerp(blend.copy(GROUND).multiplyScalar(bean.tint), toDripper(bean))
      mesh.setMatrixAt(i, matrix.compose(at, turn, size))
      mesh.setColorAt(i, colour)
    })
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
  }
  function moveDrum(time, dt, { x, y, s, wide, width }) {
    const { roast, brew } = now
    drum.group.visible = roast > -0.85 && brew < -0.3
    const arriving = 1 - ramp(roast, -0.84, -0.42), leaving = ramp(brew, -0.76, -0.5) ** 1.3
    const travel = (arriving + leaving) * width * 0.8, scale = s * (wide ? 1 : 0.97)
    parked.position.set(x, y + (wide ? 0.16 : -0.2), 0)
    parked.rotation.set(0.07, wide ? -0.6 : -0.42, 0)
    parked.scale.setScalar(scale)
    parked.updateMatrix()
    drum.group.position.copy(parked.position).setX(x + travel)
    drum.group.rotation.set(0.07, parked.rotation.y + arriving * 0.3, (arriving > 0 ? Math.sin(arriving * Math.PI) * 0.1 : 0) - Math.sin(leaving * Math.PI) * 0.12)
    drum.group.scale.setScalar(scale)
    if (time) clock = (clock + dt * mix(0.2, 0.46, heat)) % 600      // time stands still for reduced motion
    drum.update(time, heat, travel / scale, clock * turnPerLap(heat), ramp(roast, -0.5, -0.2) * (1 - ramp(brew, -0.83, -0.6)))
  }

  /** An open postcard wakes its mountain and draws the view towards it. */
  function answerPostcard(dt, rig) {
    const weight = 1 - ramp(now.roast, -0.83, -0.65)
    let x = 0, y = 0, total = 0
    mountains.peaks.forEach(({ farm, ask }, k) => {
      excited[k] += ((live.farm === farm ? 1 : 0) - excited[k]) * (1 - Math.exp(-4 * dt))
      const [dx, dy] = rig.wide ? ask.wide : ask.tall, pull = excited[k] * weight
      x += dx * pull
      y += dy * pull
      total += pull
    })
    group.scale.setScalar(1 + total * 0.05)
    group.position.set(x, y, 0)
  }

  function update(time, dt) {
    feelHeat(dt)
    const { p, rig } = ctx
    group.visible = p.farm > -0.8 && p.brew < 0.05
    if (!group.visible) return
    Object.assign(now, { farm: p.farm, roast: p.roast, brew: p.brew, time })
    layout(rig)
    answerPostcard(dt, rig)
    mountains.update(p.farm, ramp(p.roast, -0.82, -0.5), time, rig)
    moveDrum(time, dt, rig)
    pick(ROAST, heat, roastColour)
    paint.roughness = mix(0.5, 0.24, ramp(heat, 0.35, 1) * ramp(p.roast, -0.4, -0.1))
    placeBeans()
    labels.update()
  }
  return { group, update }
}

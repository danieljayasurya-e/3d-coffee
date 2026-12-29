import * as THREE from 'three'
import { live } from '../live.js'
import { clamp01, mix, ramp } from '../maths.js'
import { v } from '../props.js'
import { finish, recipe } from '../recipe.js'
import { createBed, createDrips, createStream } from './brew-pour.js'
import { SERVER, createCoaster, createDripper, createFilter, createKettle, createServer } from './brew-props.js'
import { createSteam } from './cafe-set.js'

const TILT = 0.54                  // how far the set leans towards us, so we look into the cone
const between = (x, a, b) => clamp01((x - a) / (b - a))
const pop = (t) => { const x = t - 1; return 1 + 2.7 * x ** 3 + 1.7 * x * x }                 // overshoots, then settles
const squash = (t) => Math.sin(clamp01((t - 0.6) / 0.4) * Math.PI * 2) * 0.13 * (1 - t)     // flattens on landing, springs back
const chase = (now, goal, speed, dt) => now + (goal - now) * (1 - Math.exp(-dt * speed))

const LIGHT = { ground: '#8A5230', foam: '#D9964F', deep: '#7A2A0C', amber: '#FF8E2B', top: '#84360F' }
const DARK = { ground: '#44200F', foam: '#A9683A', deep: '#240A05', amber: '#B84A16', top: '#371208' }
const tones = Object.fromEntries(Object.keys(LIGHT).map((name) => [name, new THREE.Color()]))
const ends = Object.fromEntries(Object.keys(LIGHT).map((name) => [name, [new THREE.Color(LIGHT[name]), new THREE.Color(DARK[name])]]))

function createSet() {
  const coffeeDrop = new THREE.MeshPhysicalMaterial({ color: '#8E3510', roughness: 0.2, clearcoat: 1 })
  const parts = {
    coaster: createCoaster(), server: createServer(), dripper: createDripper(), filter: createFilter(), bed: createBed(), kettle: createKettle(),
    water: createStream(new THREE.MeshPhysicalMaterial({ color: '#B5E1F0', roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.78 }), 0.046),
    drips: createDrips(coffeeDrop), steam: createSteam(),
  }
  parts.steam.scale.set(11, 6, 11)
  parts.steam.position.y = 0.15
  parts.top = new THREE.Group()                     // everything that lifts off the server together
  parts.top.add(parts.dripper, parts.filter, parts.bed)
  const set = new THREE.Group()
  set.add(parts.coaster, parts.server, parts.top, parts.kettle, parts.water, parts.drips, parts.steam)
  return { set, ...parts }
}

export function createBrew(ctx) {
  const group = new THREE.Group()
  const { set, coaster, server, top, dripper, filter, bed, kettle, water, drips, steam } = createSet()
  const served = createStream(new THREE.MeshPhysicalMaterial({ color: '#8E3510', roughness: 0.15, clearcoat: 1 }), 0.085)
  group.add(set, served)
  const tip = v(1, 1.7, 0), hit = v(0, 0, 0), up = v(0, 1, 0), from = v(0, 0, 0), to = v(0, 0, 0)
  let pour = 0, bloom = 0, level = 0, wet = 0

  /** What the water is doing. Someone who scrolls on without pouring sees it happen by itself. */
  function follow(p, dt) {
    const alone = live.water < 0.02
    const byItself = alone ? ramp(p, 0.74, 0.8) * (1 - ramp(p, 0.93, 0.98)) : 0
    const goal = alone ? finish(recipe).water * ramp(p, 0.8, 0.96) : live.water
    pour = chase(pour, Math.max(byItself, live.pouring && p > -0.1 && p < 1 ? 1 : 0), 7, dt)
    bloom = chase(bloom, Math.max(pour, goal > 0.01 ? 0.42 : 0), pour > bloom ? 2.2 : 0.7, dt)
    level = chase(level, goal, p > 1 ? 9 : 1.5, dt)
    wet = chase(wet, pour > 0.4 || Math.abs(goal - level) > 0.02 ? 1 : 0, 2, dt)
  }

  function roast() {
    const { roast } = finish(recipe)
    for (const name of Object.keys(tones)) tones[name].copy(ends[name][0]).lerp(ends[name][1], roast)
    const { deep, amber, top: flat } = server.coffee.material.uniforms
    deep.value.copy(tones.deep)
    amber.value.copy(tones.amber)
    flat.value.copy(tones.top)
    served.material.color.copy(tones.deep)
    drips.material.color.copy(tones.deep).lerp(tones.amber, 0.45)
  }

  /** Each piece drops into place in turn, and leaves the same way it would be cleared from a table. */
  function arrange(p) {
    const lift = ramp(p, 0.98, 1.22), base = between(p, -0.66, -0.46), cone = between(p, -0.6, -0.42), paper = between(p, -0.54, -0.37)
    coaster.position.y = -2.06 - (1 - pop(between(p, -0.7, -0.52))) * 3 - ramp(p, 1.05, 1.28) * 3.4
    server.scale.set(1 + squash(base), 1 - squash(base), 1 + squash(base))
    dripper.position.y = (1 - pop(cone)) * 5
    dripper.scale.set(1 + squash(cone), 1 - squash(cone), 1 + squash(cone))
    dripper.rotation.y = (1 - cone) * 2.5
    filter.position.y = (1 - pop(paper)) * 4.5
    filter.scale.set(1 - squash(paper), 1 + squash(paper), 1 - squash(paper))
    top.position.set(lift * -1.2, lift ** 1.5 * 5.2, 0)
    top.rotation.z = lift * 0.7
    top.visible = lift < 1
  }

  /** Stands under the cone, then is picked up, tipped over the next section's cup, and carried off. */
  function moveServer(p) {
    const rise = pop(between(p, -0.66, -0.46)), hold = ramp(p, 1.05, 1.3), away = ramp(p, 1.6, 1.76)
    const turn = 1.22 * ramp(p, 1.16, 1.37) + 0.72 * ramp(p, 1.37, 1.6) - 1.3 * away
    server.position.set(hold * 1.12 + away * 1.6, SERVER.middle - (1 - rise) * 3.5 + hold * 2.45 + away * 3.4, 0)
    server.rotation.set(0, Math.PI * ramp(p, 1.06, 1.28), turn, 'ZYX')      // the handle comes round to the far side first
    const [x, y] = SERVER.lip
    const lip = x * Math.sin(turn) + y * Math.cos(turn)
    const full = level < 0.004 ? -0.9 : mix(-0.74, 0.44, level)
    const left = Math.min(full, turn > 0 ? lip + 0.02 : 1) - 1.4 * ramp(p, 1.56, 1.68)
    set.updateMatrixWorld(true)
    up.set(0, 1, 0).transformDirection(set.matrixWorld)
    server.getWorldPosition(from)
    server.coffee.material.uniforms.level.value.set(up.x, up.y, up.z, from.dot(up) + left * set.scale.x)
    server.coffee.visible = level > 0.004
    return full
  }

  function fillNextCup(p, time) {
    const { rig } = ctx
    const down = ramp(p, 1.35, 1.4), gone = ramp(p, 1.59, 1.64)
    from.set(-SERVER.lip[0] - 0.02, SERVER.lip[1] - 0.03, 0)       // it has turned round, so the pouring side is now at +x
    server.localToWorld(from)
    to.set(rig.x - 0.1 * rig.s, rig.y - 1.05 * rig.s, 0)
    served.place(from, to, level > 0.004 ? rig.s : 0, time, down, gone)
  }

  function moveKettle(p, time) {
    const come = pop(between(p, -0.34, -0.05)), leave = ramp(p, 0.97, 1.22)
    const round = time * 2.1
    hit.set(Math.cos(round) * 0.27, 0.8, Math.sin(round) * 0.2 + 0.04)
    tip.set(mix(0.2, hit.x + 0.14, pour) + (1 - come) * 4 + leave * 4.5, mix(1.38 + Math.sin(time * 1.3) * 0.025, 1.4, pour) + (1 - come) * 1.2 + leave * 0.8, mix(0, hit.z, pour))
    kettle.position.copy(tip)
    kettle.rotation.z = mix(-0.03, 0.3, pour) + (1 - come) * -0.6 - leave * 0.4
    kettle.visible = leave < 1
    water.place(tip, hit, ramp(pour, 0.45, 0.8), time, ramp(pour, 0.4, 0.9))
  }

  function update(time, dt) {
    const p = ctx.p.brew, { rig, pointer } = ctx
    group.visible = p > -0.72 && p < 1.8
    if (!group.visible) return
    follow(p, dt)
    roast()
    set.position.set(rig.x, rig.y, 0)
    set.scale.setScalar(rig.s)
    set.rotation.set(mix(TILT, 0.4, ramp(p, 1.05, 1.35)) - pointer.y * 0.05, pointer.x * 0.09, 0)
    arrange(p)
    const full = moveServer(p)
    moveKettle(p, time)
    fillNextCup(p, time)
    bed.set({ grow: ramp(p, -0.17, 0.04), foam: bloom, tones, time })
    drips.set(-0.36, SERVER.middle + full, p < 1 ? wet : 0, time)
    steam.visible = bloom > 0.05 && p < 1.02
    steam.scale.y = 6 * ramp(bloom, 0, 0.9) * (1 - ramp(p, 0.96, 1.02)) + 0.01
    steam.material.uniforms.time.value = time
  }
  return { group, update }
}

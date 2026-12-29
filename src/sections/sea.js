import * as THREE from 'three'
import { clamp01, ramp } from '../maths.js'
import { createLeaves, createStem } from './leaf.js'
import { BOAT, createBoat } from './sea-boat.js'
import { createFlotsam } from './sea-flotsam.js'
import { createLetters } from './sea-letters.js'
import { createSplash } from './sea-splash.js'
import { createSky, paintSurroundings } from './sea-sky.js'
import { createWater } from './sea-water.js'
import { createCherry } from './whole-cherry.js'

const EM = 1.72                       // size of the letters
const SUNK = [0.17, 0.215, 0.015, 0.085]   // how deep each letter sits, in em. The p rides high so its tail shows
const X_HEIGHT = 0.525
const SKY = 34                        // how far away the clouds are painted

// Shares of the screen: horizon, water line under the word and under the boat, one metre of boat (and its limit on narrow screens), boat across, width of the word.
const WIDE = { fov: 30, horizon: 0.475, word: 0.868, boat: 0.645, metre: 0.325, widest: 0.185, across: 0.19, fill: 0.93, tallest: 0.44, calm: 0.89 }
const TALL = { fov: 30, horizon: 0.535, word: 0.835, boat: 0.735, metre: 0.21, widest: 0.46, across: 0, fill: 0.93, tallest: 0.4, calm: 0.868 }

const TURNS = [0.10, -0.07, 0.05, -0.11]      // no two letters face quite the same way
const surfaceAt = (i) => -0.26 + i * 0.09     // when each one breaks the surface

/** Overshoots, then settles. */
const pop = (t) => 1 - Math.exp(-5.5 * t) * Math.cos(t * 9) * (1 - t)

function lights() {
  const key = new THREE.DirectionalLight('#FFF6EE', 2.6)
  key.position.set(-3, 6, 7)
  return [key, new THREE.HemisphereLight('#FFFFFF', '#E89AA4', 1.0)]
}

/** The cherry that dots the i. */
function createDot() {
  const dot = new THREE.Group(), stem = createStem(), leaf = createLeaves()[0]
  stem.position.y = 0.9
  leaf.position.set(0.14, 1.32, 0.03)
  leaf.rotation.set(0.5, -0.25, 0.35)
  leaf.scale.setScalar(0.95)
  dot.add(createCherry(), stem, leaf)
  return dot
}

/** The last picture: the word afloat on a sea of coffee, and the couple adrift behind it. */
export function createSea(stage, people, pointer) {
  const { camera, canvas } = stage
  const scene = stage.addScene(0.75)
  scene.environment = paintSurroundings()
  scene.background = new THREE.Color('#F7B6C2')
  // the other scenes share this camera and need to get closer
  const { near } = camera
  scene.onAfterRender = () => { camera.near = near; camera.updateProjectionMatrix() }
  const water = createWater(), sky = createSky(), boat = createBoat(people), flotsam = createFlotsam()
  const skin = new THREE.MeshPhysicalMaterial({ color: '#C4102F', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 })
  const { letters, total } = createLetters(skin)
  const dot = createDot()
  const splash = createSplash(letters.map(({ x, width }) => ({ x: x * EM, half: width * EM * 0.42 })))
  const rocks = letters.map(() => ({ y: 0, vy: 0, turn: 0, vTurn: 0 }))
  scene.add(...lights(), sky.group, water.mesh, boat.group, flotsam.group, splash.mesh, dot)
  for (const { mesh } of letters) scene.add(mesh)

  const view = { wide: true, place: (across, up, away = SKY) => new THREE.Vector3(across * camera.aspect * away * view.span, view.eye + up * away * view.span, view.back - away) }

  /** Solves the camera from where things should sit on the screen. */
  function frame() {
    view.wide = camera.aspect > 1.05
    const plan = view.wide ? WIDE : TALL
    view.plan = plan
    view.span = 2 * Math.tan(THREE.MathUtils.degToRad(plan.fov / 2))
    view.back = Math.max((total * EM) / (plan.fill * camera.aspect), ((X_HEIGHT - 0.1) * EM) / plan.tallest) / view.span
    view.eye = (plan.word - plan.horizon) * view.back * view.span
    view.unit = SKY * view.span
    const w = canvas.clientWidth, h = canvas.clientHeight
    camera.fov = plan.fov
    camera.near = view.back * 0.3            // finer depth: the boat is far off and its faces have thin layers
    camera.setViewOffset(w, h, 0, (0.5 - plan.horizon) * h, w, h)
    camera.position.set(pointer.x * 0.12, view.eye + pointer.y * 0.06, view.back)
    camera.lookAt(0, view.eye, -4)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  /** Distance at which the sea's surface meets this height on the screen. */
  view.awayAt = (down) => view.eye / ((down - view.plan.horizon) * view.span)

  function fillSea(p, time, dt) {
    const { uniforms } = water, { calm } = view.plan
    uniforms.level.value = -10 * (1 - ramp(p, -0.44, -0.05)) ** 1.5
    uniforms.eye.value.set(camera.position.x, view.back)
    uniforms.nearest.value = view.awayAt(1.06)
    uniforms.spread.value = camera.aspect * view.span * 0.62
    uniforms.calmFrom.value = view.back - view.awayAt(calm)
    uniforms.calmTo.value = view.back - view.awayAt(calm + 0.05)
    water.update(time, dt)
  }

  const last = new THREE.Vector2(), ray = new THREE.Raycaster(), surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3()
  let stirred = 0
  /** Moving the pointer stirs the coffee and knocks the letters about. */
  function poke(dt) {
    const dx = pointer.x - last.x, dy = pointer.y - last.y
    last.copy(pointer)
    const push = Math.min(0.4, Math.hypot(dx, dy))
    const half = (view.back * view.span) / 2
    const x = pointer.x * camera.aspect * half, y = view.eye + (pointer.y + 2 * view.plan.horizon - 1) * half
    letters.forEach((letter, i) => {
      const rock = rocks[i], near = Math.abs(x - letter.x * EM) < letter.width * EM * 0.55 && y < X_HEIGHT * EM && y > -0.1
      if (near) { rock.vy -= push * 1.6; rock.vTurn -= dx * 2.6 }
      rock.vy += (-46 * rock.y - 4.2 * rock.vy) * dt
      rock.vTurn += (-38 * rock.turn - 3.4 * rock.vTurn) * dt
      rock.y += rock.vy * dt
      rock.turn += rock.vTurn * dt
    })
    stirred += push
    if (stirred < 0.14) return
    stirred = 0
    ray.setFromCamera(pointer, camera)
    if (ray.ray.intersectPlane(surface, hit) && hit.z > -16) water.stir(hit.x, hit.z, view.wide ? 1 : 2)
  }

  function floatLetters(p, time) {
    const { feet, look } = water.uniforms, level = water.uniforms.level.value
    let foot = 0
    letters.forEach((letter, i) => {
      const x = letter.x * EM, t = clamp01((p - surfaceAt(i)) / 0.4), up = pop(t)
      const h = water.heightAt(x, 0.1), slope = (water.heightAt(x + 0.12, 0.1) - water.heightAt(x - 0.12, 0.1)) / 0.24
      const { mesh, feet: legs } = letter
      mesh.scale.setScalar(EM)
      mesh.position.set(x, level + h * 0.9 - SUNK[i] * EM + rocks[i].y - (1 - up) * 1.5, 0)
      mesh.rotation.set(0.035 * Math.sin(time * 0.7 + i * 2), TURNS[i] + pointer.x * 0.06, -TURNS[i] * 0.5 + slope * 0.12 + 0.022 * Math.sin(time * 0.8 + i * 1.7) + rocks[i].turn + (1 - up) * 0.4 * (i % 2 ? 1 : -1))
      mesh.updateMatrixWorld()
      const wet = ramp(t, 0.05, 0.2), fizz = wet * (1 + 1.6 * (1 - ramp(t, 0.2, 0.9)))
      for (const [middle, half] of legs) {
        feet.value[foot].set(x + middle * EM, 0, half * EM, 0.15 * EM)
        look.value[foot++].set(fizz, 1, 0.62 * wet, 0)
      }
    })
    return foot
  }

  const seat = new THREE.Vector3()
  function dropDot(p, time) {
    const { mesh } = letters[1], size = 0.088 * EM
    const fall = clamp01((p - 0.02) / 0.34)
    const bounce = fall < 0.4 ? 2.6 * (1 - (fall / 0.4) ** 2) : 0.55 * Math.abs(Math.sin(((fall - 0.4) / 0.6) * Math.PI * 2.5)) * (1 - fall) ** 1.2
    const idle = ramp(fall, 0.9, 1) * Math.abs(Math.sin(time * 1.9)) ** 0.8 * 0.085
    const high = bounce + idle, squash = 1 - 0.2 * Math.exp(-high * 26) * ramp(fall, 0.36, 0.42)
    mesh.localToWorld(seat.set(0, X_HEIGHT - 0.006, 0))
    dot.position.set(seat.x, seat.y + high + size * 0.93 * squash, seat.z)
    dot.scale.set(size / Math.sqrt(squash), size * squash, size / Math.sqrt(squash))
    dot.rotation.set(0.12, -0.35 + Math.sin(time * 0.95) * 0.12, mesh.rotation.z + Math.sin(time * 1.9) * 0.07)
    dot.visible = fall > 0
  }

  const sight = new THREE.Vector3()
  function sail(p, time, dt, foot) {
    const { plan, span } = view, { group } = boat
    const away = view.awayAt(plan.boat), size = Math.min(plan.metre, camera.aspect * plan.widest) * away * span
    const arrive = ramp(p, -0.2, 0.36)
    const x = (plan.across + (1 - arrive) * 0.75) * camera.aspect * away * span, z = view.back - away
    const h = water.heightAt(x, z)
    group.scale.setScalar(size)
    group.position.set(x, water.uniforms.level.value + h - BOAT.draught * size, z)
    group.rotation.set(0.02 * Math.sin(time * 0.9), 0.05 * Math.sin(time * 0.4), 0.035 * Math.sin(time * 0.75) - (1 - arrive) * 0.16)
    const wide = BOAT.radius * 0.84 * size
    water.uniforms.feet.value[foot].set(x, z, wide, wide)
    water.uniforms.look.value[foot].set(1, size, 0, 1)
    sight.copy(view.place(pointer.x * 0.5, pointer.y * 0.5 + plan.horizon - 0.5, away * 0.45))
    boat.pose(p, time, dt, sight)
  }

  function update(p, time, dt) {
    frame()
    fillSea(p, time, dt)
    poke(dt)
    sky.update(view, ramp(p, -0.35, 0.3), time)
    const foot = floatLetters(p, time)
    dropDot(p, time)
    sail(p, time, dt, foot)
    flotsam.update(p, view, water, time)
    splash.update((i) => (p - surfaceAt(i)) / 0.3, water.uniforms.level.value)
  }
  return { scene, update }
}

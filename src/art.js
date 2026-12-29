// The latte art: a round picture that fills its canvas. The milk section, the couple's cups and the saved picture all use it.
import { createMarble, squeeze } from './marbling.js'
import { dice, mix } from './maths.js'
import { MILK, PATTERNS, play } from './patterns.js'
import { finish, onChoice, recipe } from './recipe.js'

const SIZE = 1024, HALF = SIZE / 2
const sheet = (size = SIZE) => Object.assign(document.createElement('canvas'), { width: size, height: size })

/** Fires a "paint" event whenever the picture changes, so textures know when to refresh. */
export const art = sheet()
export const marble = createMarble()

const LIGHT = { deep: [150, 84, 38], crema: [206, 139, 74] }, DARK = { deep: [66, 31, 17], crema: [138, 78, 41] }
const blend = (key, roast) => `rgb(${LIGHT[key].map((c, i) => Math.round(mix(c, DARK[key][i], roast))).join()})`

const layer = sheet(), rough = sheet(576), small = sheet(96)

/** What sits on every coffee: a darker rim, a golden line of crema, tiny bubbles, and one soft light. */
const finishLayer = (() => {
  const canvas = sheet(), g = canvas.getContext('2d'), roll = dice(11)
  const rim = g.createRadialGradient(HALF, HALF, HALF * 0.55, HALF, HALF, HALF)
  for (const [at, colour] of [[0, 'rgba(60,24,10,0)'], [0.75, 'rgba(60,24,10,.10)'], [0.93, 'rgba(60,24,10,.34)'], [0.955, 'rgba(236,170,98,.62)'], [0.975, 'rgba(120,60,26,.55)'], [1, 'rgba(48,20,10,.85)']]) rim.addColorStop(at, colour)
  g.fillStyle = rim
  g.fillRect(0, 0, SIZE, SIZE)
  const light = g.createRadialGradient(HALF * 0.62, HALF * 0.5, 0, HALF * 0.62, HALF * 0.5, HALF * 1.1)
  light.addColorStop(0, 'rgba(255,244,224,.16)')
  light.addColorStop(1, 'rgba(255,244,224,0)')
  g.fillStyle = light
  g.fillRect(0, 0, SIZE, SIZE)
  for (let i = 0; i < 150; i++) {
    const turn = (roll() + roll() * 0.12) * Math.PI * 2, r = HALF * (0.955 - roll() ** 3 * 0.11), size = 1.5 + roll() * 4
    const x = HALF + Math.cos(turn) * r, y = HALF + Math.sin(turn) * r
    g.fillStyle = 'rgba(70,30,12,.35)'
    g.beginPath(); g.arc(x, y, size, 0, 7); g.fill()
    g.fillStyle = 'rgba(255,226,180,.7)'
    g.beginPath(); g.arc(x - size * 0.25, y - size * 0.25, size * 0.6, 0, 7); g.fill()
  }
  return canvas
})()

/** A closed curve through the middle of every segment, so few points still look perfectly smooth. */
function trace(g, points) {
  const seat = (i) => {
    const x = points[i], y = points[i + 1], r = Math.hypot(x, y) || 1
    const k = (squeeze(r) / r) * HALF
    return [HALF + x * k, HALF + y * k]
  }
  let [ax, ay] = seat(points.length - 2)
  let [bx, by] = seat(0)
  g.beginPath()
  g.moveTo((ax + bx) / 2, (ay + by) / 2)
  for (let i = 0; i < points.length; i += 2) {
    [ax, ay] = [bx, by];
    [bx, by] = seat((i + 2) % points.length)
    g.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2)
  }
  g.closePath()
}

/** While milk is flowing the picture is drawn smaller, so long drawings stay smooth. */
export function paintArt(moving = false) {
  const { roast } = finish(recipe)
  const page = moving ? rough : layer
  const g = page.getContext('2d', { willReadFrequently: true })       // many small shapes: faster off the graphics card
  g.setTransform(page.width / SIZE, 0, 0, page.width / SIZE, 0, 0)
  const coffee = g.createRadialGradient(HALF * 0.9, HALF * 0.85, 0, HALF, HALF, HALF)
  coffee.addColorStop(0, blend('crema', roast * 0.8 + 0.2))
  coffee.addColorStop(1, blend('deep', roast))
  const crema = g.createRadialGradient(HALF, HALF, 0, HALF, HALF, HALF)
  crema.addColorStop(0, blend('crema', roast))
  crema.addColorStop(1, blend('deep', roast))
  g.fillStyle = coffee
  g.fillRect(0, 0, SIZE, SIZE)
  for (const { tone, points } of marble.drops) {
    trace(g, points)
    g.fillStyle = tone === MILK ? '#FFF6E8' : crema
    g.fill()
  }
  // milk bleeds a little into coffee: a tiny copy, stretched back up, is a blur every browser has
  const s = small.getContext('2d')
  s.drawImage(page, 0, 0, small.width, small.height)
  const out = art.getContext('2d')
  out.imageSmoothingQuality = 'high'
  out.drawImage(page, 0, 0, SIZE, SIZE)
  out.globalAlpha = 0.28
  out.drawImage(small, 0, 0, SIZE, SIZE)
  out.globalAlpha = 1
  out.drawImage(finishLayer, 0, 0)
  art.dispatchEvent(new Event('paint'))
}

for (const move of PATTERNS.heart()) play(marble, move)
paintArt()
let painted = finish(recipe).roast
onChoice(() => {
  const { roast } = finish(recipe)
  if (roast === painted) return
  painted = roast
  paintArt()
})

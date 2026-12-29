// Drawing on the coffee. Needs no WebGL: without 3D the picture itself shows inside the pad.
import { art, marble, paintArt } from './art.js'
import { unsqueeze } from './marbling.js'
import { CREMA, MILK, PATTERNS, play } from './patterns.js'
import { choose } from './recipe.js'

const PATTERN_SECONDS = 1.5
const SPACING = 0.05, PULSE = 0.055             // a new ripple this often, in cup radii or in seconds
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** Where the milk is landing, in cup radii from the middle. The 3D jug follows it. */
export const pen = { x: 0, y: 0, over: false, pouring: false }
const goal = { x: 0, y: 0 }
let held = false, script = null, tone = MILK, travelled = 0, waited = 0, running = false

/** Keeps the milk inside the cup, and undoes the squeeze at the rim so it lands under the pointer. */
function seat(x, y) {
  const r = Math.hypot(x, y) || 1e-6, k = unsqueeze(Math.min(r, 0.9)) / r
  return [x * k, y * k]
}

export function aim(x, y) {
  goal.x = x
  goal.y = y
  if (!held && !script) Object.assign(pen, goal)
}
export function press(x, y) {
  script = null
  held = pen.pouring = true
  aim(x, y)
  Object.assign(pen, goal)
  waited = PULSE
}
export function lift() {
  if (!held) return
  held = pen.pouring = false
  choose('art', 'drawing')
}

/** The hand-held pour: ripples of milk and crema by turns, thinner the faster you move. */
export function pour(dt) {
  const follow = 1 - Math.exp(-dt * 20)
  const [fx, fy] = seat(pen.x, pen.y)
  pen.x += (goal.x - pen.x) * follow
  pen.y += (goal.y - pen.y) * follow
  const [x, y] = seat(pen.x, pen.y)
  const step = Math.hypot(x - fx, y - fy)
  if (step > 1e-4) marble.drag(fx, fy, (x - fx) * 0.55, (y - fy) * 0.55, 0.1)
  travelled += step
  waited += dt
  if (travelled < SPACING && waited < PULSE) return
  const still = Math.min(1, waited / PULSE)
  marble.drop(x, y, tone === MILK ? 0.06 + still * 0.016 : 0.052 + still * 0.008, tone)
  tone = tone === MILK ? CREMA : MILK
  travelled = waited = 0
}

function followScript(dt) {
  script.time += dt
  const until = Math.min(script.moves.length, Math.ceil((script.time / PATTERN_SECONDS) * script.moves.length))
  for (; script.at < until; script.at++) {
    const move = script.moves[script.at]
    play(marble, move)
    pen.x = move.x + (move.dx ?? 0)
    pen.y = move.y + (move.dy ?? 0)
  }
  if (script.at < script.moves.length) return
  script = null
  pen.pouring = false
}

/** Runs only while milk is flowing, so an untouched cup costs nothing. */
function run() {
  if (running) return
  running = true
  let last = performance.now(), rest = 0
  const frame = (now) => {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
    last = now
    if (script) followScript(dt)
    else if (held) pour(dt)
    running = Boolean(script || held)
    if (running && rest-- > 0) return requestAnimationFrame(frame)
    const start = performance.now()
    paintArt(running)
    rest = Math.min(3, Math.floor((performance.now() - start) / 6))      // a crowded picture skips frames so the page never does
    if (running) requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

function pick(name) {
  held = false
  marble.clear()
  script = { moves: PATTERNS[name](), at: 0, time: calm ? PATTERN_SECONDS : 0 }
  pen.pouring = !calm
  choose('art', 'drawing')
  run()
}

function startOver() {
  held = pen.pouring = false
  script = null
  marble.clear()
  paintArt()
  choose('art', null)
}

function listen(pad) {
  const place = (e) => {
    const box = pad.getBoundingClientRect()
    aim(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1)
  }
  pad.addEventListener('pointerenter', (e) => { pen.over = e.pointerType !== 'touch'; place(e) })
  pad.addEventListener('pointerleave', () => { pen.over = false })
  pad.addEventListener('pointermove', place)
  pad.addEventListener('pointerdown', (e) => {
    if (e.button) return
    pad.setPointerCapture(e.pointerId)
    place(e)
    press(goal.x, goal.y)
    run()
  })
  for (const end of ['pointerup', 'pointercancel']) pad.addEventListener(end, lift)
}

/** Without 3D the pad holds the picture, sitting where the cup would have been. */
function showWithout3D(pad) {
  const page = document.documentElement
  const wide = matchMedia('(min-aspect-ratio: 21/20)'), fine = matchMedia('(pointer: fine)').matches
  const settle = () => {
    const flat = page.classList.contains('no-3d')
    art.hidden = !flat
    pad.style.cursor = flat ? 'crosshair' : fine ? 'none' : ''        // the 3D jug is the cursor
    pad.style.boxShadow = flat ? '0 0 0 1.4vmin #fff, 0 0 0 5vmin #B80F2E' : ''
    if (!flat) return
    Object.assign(pad.style, { width: 'min(56svh, 74vw)', height: 'min(56svh, 74vw)', left: wide.matches ? '72%' : '50%', top: wide.matches ? '52%' : '68%', pointerEvents: 'auto' })
  }
  new MutationObserver(settle).observe(page, { attributeFilter: ['class'] })
  wide.addEventListener('change', settle)
  settle()
}

const pad = document.querySelector('#milk .pad')
if (pad) {
  Object.assign(pad.style, { position: 'absolute', borderRadius: '50%', transform: 'translate(-50%, -50%)', touchAction: 'none', overflow: 'hidden' })
  Object.assign(art.style, { width: '100%', height: '100%', borderRadius: '50%' })
  pad.append(art)
  listen(pad)
  showWithout3D(pad)
}
document.querySelector('#milk .tools')?.addEventListener('click', async (e) => {
  const job = e.target.closest('[data-art]')?.dataset.art
  if (job in PATTERNS) pick(job)
  else if (job === 'clear') startOver()
  else if (job === 'save') (await import('./save-cup.js')).saveCup()
})

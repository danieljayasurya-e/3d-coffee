import '@fontsource/bagel-fat-one/latin-400.css'
import '@fontsource/bagel-fat-one/latin-ext-400.css'      // holds the dotless i in the wordmark
import '@fontsource-variable/familjen-grotesk/wght.css'
import './styles/base.css'
import './styles/nav.css'
import './styles/sections.css'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import Lenis from 'lenis'
import { Color, Vector2 } from 'three'
import 'lenis/dist/lenis.css'
import { createJourney } from './journey.js'
import { createNav } from './nav.js'
import { loadPeople } from './people.js'
import { ramp } from './maths.js'
import { createCafe } from './sections/cafe.js'
import { createSea } from './sections/sea.js'
import { createStage } from './stage.js'
import { createWorld } from './world.js'
import './controls.js'

gsap.registerPlugin(SplitText)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const lenis = new Lenis({ autoRaf: false, lerp: calm ? 1 : 0.1, smoothWheel: !calm })
const journey = createJourney()
const updateNav = createNav({
  sections: journey.sections,
  scrollTo: (hash) => lenis.scrollTo(hash, { immediate: calm, duration: 1.8, force: true }),
  pause: () => lenis.stop(),
  resume: () => lenis.start(),
})

const NAMES = ['handover', 'fruit', 'farm', 'roast', 'brew', 'milk', 'sip', 'shop', 'end']
const COFFEE = new Color('#3A1810'), FOAM = new Color('#F3F6F5'), SAGE = new Color('#A9B89A'), PINK = new Color('#F7B6C2')
const pointer = new Vector2()
if (!calm) addEventListener('pointermove', (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), { passive: true })

let film = null             // { stage, cafe, world, sea } once everything has loaded

/** Which scene the camera is in, and the sheet of colour that hides each cut. */
function shoot({ stage, cafe, world, sea }, p, colour, time, dt) {
  if (p.fruit < -0.8) {                                    // dive: coffee closes over the lens
    journey.cover(ramp(p.fruit, -0.92, -0.82), COFFEE)
    cafe.handover(p.handover, time, dt)
    return cafe.scene
  }
  if (p.milk < 1.12) {
    journey.cover(1 - ramp(p.fruit, -0.8, -0.7), COFFEE)
    if (p.milk > 1) journey.cover(ramp(p.milk, 1, 1.1), FOAM)
    world.update(p, colour, time, dt)
    return world.scene
  }
  if (p.shop < -0.42) {                                    // iris opens on the couple, and closes on them later
    const closing = ramp(p.shop, -0.72, -0.44)
    journey.cover(1, closing ? SAGE : FOAM, 125 * (closing ? 1 - closing : ramp(p.sip, -0.7, -0.35)), innerWidth > innerHeight ? 68 : 50, 46)
    cafe.sip(p.sip, time, dt)
    return cafe.scene
  }
  if (p.end < -0.42) {
    journey.cover(ramp(p.end, -0.56, -0.44), PINK)
    world.update(p, colour, time, dt)
    return world.scene
  }
  journey.cover(1 - ramp(p.end, -0.42, -0.3), PINK)
  sea.update(p.end, time, dt)
  return sea.scene
}

gsap.ticker.lagSmoothing(0)
gsap.ticker.add((time, deltaMs) => {
  lenis.raf(time * 1000)
  const here = journey.read(lenis.scroll)
  const colour = journey.paint(here, arrive)
  updateNav(here.position, here.progress)
  if (!film) return journey.cover(here.position < 0.5 ? 0 : 1, colour)
  const dt = Math.min(deltaMs / 1000, 0.05)
  const p = Object.fromEntries(NAMES.map((name, i) => [name, here.local(i)]))
  document.documentElement.classList.toggle('diving', p.handover > 0.42 && p.fruit < -0.78)
  film.stage.render(shoot(film, p, colour, calm ? 0 : time, dt), deltaMs / 1000)
})

function arrive(copy) {
  if (calm) return
  copy.words ??= SplitText.create(copy.querySelector('h1, h2'), { type: 'words,chars', aria: 'auto' }).chars
  gsap.fromTo(copy.words, { yPercent: 60, scaleY: 0, scaleX: 1.3, opacity: 0 }, { yPercent: 0, scaleY: 1, scaleX: 1, opacity: 1, transformOrigin: '50% 100%', duration: 0.8, ease: 'elastic.out(1, .6)', stagger: 0.022, overwrite: true })
}

document.addEventListener('tint', (e) => journey.tint(...e.detail))

async function openCafe() {
  const canvas = document.querySelector('#stage')
  const stage = createStage(canvas)
  const people = await loadPeople()
  const made = { stage, cafe: createCafe(stage, people, pointer), world: createWorld(stage, pointer), sea: createSea(stage, people, pointer) }
  await stage.warmUp()
  film = made
  canvas.classList.add('ready')
}
openCafe().catch((error) => {
  console.warn('3D is unavailable, showing the still picture instead.', error)
  film = null
  document.documentElement.classList.add('no-3d')
})

if (!calm) {
  document.fonts.ready.then(() => {
    const { chars } = SplitText.create('h1', { type: 'words,chars', aria: 'auto' })
    gsap.from(chars, { yPercent: 60, scaleY: 0, scaleX: 1.3, transformOrigin: '50% 100%', opacity: 0, duration: 0.9, ease: 'elastic.out(1, .55)', stagger: 0.035 })
  })
}

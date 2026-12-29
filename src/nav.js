import { describe, onChoice, recipe } from './recipe.js'

const R = 9                 // bean's long radius in px
const DOT = 0.74            // its size while it is the dot of the i
const ROASTED = 0.72        // short radius once it is a bean, relative to the long one
const COLOURS = [           // journey position -> bean colour, outline
  [0, '#FFFFFF', '#FFFFFF'], [1, '#B80F2E', '#2A1510'], [2, '#A9B89A', '#0F4A33'], [3, '#6B3A1C', '#2A1510'],
  [4, '#C98A3B', '#2A1510'], [5, '#4A2415', '#F3F6F5'], [6, '#FFFFFF', '#B80F2E'], [7, '#2A1510', '#A9B89A'], [8, '#B80F2E', '#FFFFFF'],
]
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const ease = (t) => t * t * (3 - 2 * t)

/** Header behaviour. Returns update(position, progress): position counts sections (2.5 = halfway through the third). */
export function createNav({ sections, scrollTo, pause, resume }) {
  const top = document.querySelector('#top')
  const bean = document.querySelector('#bean')
  const skin = bean.querySelector('.skin')
  const stem = bean.querySelector('.stem')
  const crease = bean.querySelector('.crease')
  const cupFill = document.querySelector('#cup-fill')
  const links = [...top.querySelectorAll('nav a')]
  const menu = document.querySelector('#menu')
  let stops = []            // [journey position, x, y of the ground]
  let active = null

  function measure() {
    const dot = top.querySelector('.mark .i').getBoundingClientRect()
    const home = [0, dot.left + dot.width / 2, dot.top + dot.height * 0.31]
    stops = [home, [0.55, ...home.slice(1)]]
    if (links[0].offsetParent) {
      for (const a of links) {
        const box = a.getBoundingClientRect()
        const at = sections.findIndex((s) => `#${s.id}` === a.hash)
        const x = box.left + box.width / 2
        stops.push([at, x, box.bottom - 1], [at + 0.6, x, box.bottom - 1])
      }
    }
  }

  function placeBean(position) {
    const next = stops.findIndex(([at]) => at > position)
    const b = stops.at(next)
    const a = next === -1 ? b : stops[Math.max(0, next - 1)]
    const t = a === b ? 0 : ease(clamp01((position - a[0]) / (b[0] - a[0])))
    const x = a[1] + (b[1] - a[1]) * t
    const hop = a === stops[1] ? Math.sin(t * Math.PI) * 10 : 0          // jumps down off the wordmark
    const ripe = clamp01((position - 1.2) / 0.7)
    const flat = 1 + (ROASTED - 1) * ripe
    const turn = (x - stops[0][1]) / R
    const size = DOT + (1 - DOT) * clamp01((position - 0.55) / 0.5)
    const lift = size * R * Math.hypot(Math.sin(turn), flat * Math.cos(turn))   // an oval rides up as it rolls
    bean.style.transform = `translate(${x - 12}px, ${a[2] + (b[2] - a[2]) * t - lift - hop - 12}px) rotate(${turn}rad) scale(${size})`
    skin.setAttribute('ry', R * flat)
    stem.style.opacity = 1 - ripe
    crease.style.opacity = ripe
    const [, fill, edge] = COLOURS[Math.min(COLOURS.length - 1, Math.max(0, Math.floor(position + 0.3)))]
    bean.style.setProperty('--bean', fill)
    bean.style.setProperty('--bean-edge', edge)
  }

  function go(event) {
    const link = event.target.closest('a[href^="#"]')
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    menu.close()
    resume()                  // before scrolling: restarting the scroller later would cancel the trip
    scrollTo(link.hash)
    history.replaceState(null, '', link.hash)
    const heading = document.querySelector(`${link.hash} :is(h1, h2)`)
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
  }

  document.addEventListener('click', go)
  top.querySelector('.burger').addEventListener('click', () => { menu.showModal(); pause() })
  menu.querySelector('.close').addEventListener('click', () => menu.close())
  menu.addEventListener('close', resume)
  matchMedia('(min-width: 761px)').addEventListener('change', () => menu.close())

  const listChoices = () => document.querySelector('#recipe dl').replaceChildren(...describe(recipe).map(([name, value]) => {
    const row = document.createElement('div')
    row.append(Object.assign(document.createElement('dt'), { textContent: name }), Object.assign(document.createElement('dd'), { textContent: value }))
    return row
  }))
  listChoices()
  onChoice(listChoices)

  addEventListener('resize', measure)
  document.fonts.ready.then(measure)
  measure()

  return function update(position, progress) {
    placeBean(position)
    cupFill.style.setProperty('--level', `${23 - 17 * progress}px`)
    const id = sections[Math.min(sections.length - 1, Math.round(position))].id
    if (id === active) return
    active = id
    for (const a of links) a.setAttribute('aria-current', a.hash === `#${id}`)
  }
}

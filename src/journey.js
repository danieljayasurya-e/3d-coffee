import { Color } from 'three'
import { clamp01 } from './maths.js'

const contrast = (a, b) => { const [hi, lo] = [a, b].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }
const light = ({ r, g, b }) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const VIA = { brew: new Color('#B0533F') }        // dark roast to milk would pass through grey, so it goes by way of warm crema
const LEAVE = { handover: [0.62, 0.22], milk: [0.88, 0.14] }      // copy that has to clear out early: [gone by, over]
const INKS = ['#FFFFFF', '#2A1510']

/** Turns scroll into a place in the story, and moves page colour and copy with it. */
export function createJourney() {
  const wash = document.querySelector('#wash')
  const sections = [...document.querySelectorAll('main > section, body > footer')]
  const parts = sections.map((el) => ({ el, copy: el.querySelector('.copy'), bg: new Color(el.dataset.bg), ink: el.dataset.ink, start: 0, hold: 1, shown: null }))
  const colour = new Color()

  function measure() {
    for (const part of parts) {
      part.start = part.el.offsetTop
      part.hold = Math.max(1, part.el.offsetHeight - innerHeight)
    }
  }
  addEventListener('resize', measure)
  measure()

  /** local(i) is how far through section i we are: 0 to 1 while it is pinned, negative on the way in. */
  function read(scroll) {
    const i = Math.max(0, parts.findLastIndex((p) => scroll >= p.start))
    const { start, el } = parts[i]
    const position = i + clamp01((scroll - start) / el.offsetHeight)
    const end = document.documentElement.scrollHeight - innerHeight
    return { position, progress: clamp01(scroll / end), local: (n) => (scroll - parts[n].start) / parts[n].hold }
  }

  /** Repaints a section's colour and picks whichever ink reads best on it. */
  function tint(id, hex) {
    const part = parts.find((p) => p.el.id === id)
    part.bg.set(hex)
    part.ink = INKS.toSorted((a, b) => contrast(light(new Color(b)), light(part.bg)) - contrast(light(new Color(a)), light(part.bg)))[0]
  }

  /** Fades copy in and out and returns the page colour here. onArrive(copy) fires when a section's words come in. */
  function paint({ position, local }, onArrive) {
    parts.forEach((part, n) => {
      const p = local(n)
      const leave = LEAVE[part.el.id] ?? [1.04, 0.14]
      const shown = (n === 0 ? 1 : clamp01((p + 0.22) / 0.2)) * (n === parts.length - 1 ? 1 : clamp01((leave[0] - p) / leave[1]))
      if (shown === part.shown) return
      if (part.shown === 0 && shown > 0) onArrive(part.copy)
      part.shown = shown
      part.copy.style.opacity = shown
      part.el.classList.toggle('off', shown < 0.4)
    })
    const i = Math.floor(position)
    const next = parts[Math.min(i + 1, parts.length - 1)]
    const t = clamp01((position - i - 0.58) / 0.3)
    const via = VIA[parts[i].el.id]
    if (via) t < 0.5 ? colour.copy(parts[i].bg).lerp(via, t * 2) : colour.copy(via).lerp(next.bg, t * 2 - 1)
    else colour.copy(parts[i].bg).lerp(next.bg, t)
    document.documentElement.style.setProperty('--ink', i === parts.length - 1 ? parts[i].ink : t > 0.5 ? next.ink : parts[i].ink)
    return colour
  }

  /** The sheet of colour in front of the 3D. hole is the radius left open round (x, y), in vmax; null means a plain sheet. */
  function cover(opacity, tone, hole = null, x = 50, y = 50) {
    wash.style.opacity = opacity
    if (opacity === 0) return
    const css = tone.getStyle()
    wash.style.background = hole === null ? css : `radial-gradient(circle at ${x}% ${y}%, transparent ${hole}vmax, ${css} calc(${hole}vmax + 1px))`
  }

  return { sections, read, paint, cover, tint }
}

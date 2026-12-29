// Milk on coffee as mathematical marbling. Everything lives in the unit circle, y pointing down.
const RING = 48                  // points in a fresh drop
const LONG = 0.06, SHORT = 0.012  // outline segments outside this range get split or merged
const GONE = 2.4                 // far enough past the rim to never be seen again
export const MAX_POINTS = 9000

const circle = (x, y, r) => Float32Array.from({ length: RING * 2 }, (_, i) => {
  const a = ((i >> 1) / RING) * Math.PI * 2
  return i % 2 ? y + Math.sin(a) * r : x + Math.cos(a) * r
})

/** Same outline with even detail: stretched parts gain points, crowded parts lose them. */
function tidy(points) {
  const out = []
  let [ax, ay] = points.slice(-2)
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i], y = points[i + 1], gap = Math.hypot(x - ax, y - ay)
    if (gap < SHORT && points.length - i + out.length > 24) continue
    if (gap > LONG && Math.hypot(x, y) < GONE) out.push((x + ax) / 2, (y + ay) / 2)
    out.push(x, y)
    ax = x
    ay = y
  }
  return Float32Array.from(out)
}

export function area(points) {
  let sum = 0
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) sum += points[j] * points[i + 1] - points[i] * points[j + 1]
  return Math.abs(sum) / 2
}

const outside = (points) => {
  for (let i = 0; i < points.length; i += 2) if (Math.hypot(points[i], points[i + 1]) < GONE) return false
  return true
}

/** Drops are kept oldest first, so painting them in order gives the picture. Outlines move in place: there are thousands. */
export function createMarble() {
  let drops = []
  let since = 0

  const size = () => drops.reduce((sum, { points }) => sum + points.length / 2, 0)

  /** Merges the thinnest pair of old ripples: the change is a hairline, and long drawings stay quick. */
  function thin() {
    while (size() > MAX_POINTS && drops.length > 4) {
      const areas = drops.map(({ points }) => area(points))
      let at = 0, least = Infinity
      for (let i = 0; i < drops.length >> 1; i++) {
        const band = Math.abs(areas[i] - areas[i + 1])
        if (band < least) [at, least] = [i, band]
      }
      drops.splice(at, 2)
    }
  }

  function clean() {
    since = 0
    drops = drops.filter(({ points }) => !outside(points)).map((d) => ({ ...d, points: tidy(d.points) }))
    thin()
  }

  /** A new drop pushes everything already there outwards, keeping every area the same. */
  function drop(x, y, r, tone) {
    for (const { points } of drops) {
      for (let i = 0; i < points.length; i += 2) {
        const dx = points[i] - x, dy = points[i + 1] - y
        const push = Math.sqrt(1 + (r * r) / Math.max(dx * dx + dy * dy, 1e-6))
        points[i] = x + dx * push
        points[i + 1] = y + dy * push
      }
    }
    drops.push({ tone, points: circle(x, y, r) })
    if (++since > 5) clean()
  }

  /** Pulls the surface along from (x, y) by (dx, dy), like the tip of a spoon of the given width. */
  function drag(x, y, dx, dy, width) {
    const steps = Math.ceil(Math.hypot(dx, dy) / (width * 0.3))
    for (let s = 0; s < steps; s++) {
      const bx = x + (dx * s) / steps, by = y + (dy * s) / steps
      for (const { points } of drops) {
        for (let i = 0; i < points.length; i += 2) {
          const pull = Math.exp(-((points[i] - bx) ** 2 + (points[i + 1] - by) ** 2) / (2 * width * width)) / steps
          points[i] += dx * pull
          points[i + 1] += dy * pull
        }
      }
      if (s % 4 === 3) clean()
    }
    if (steps) clean()
  }

  return { drop, drag, size, clear: () => { drops = [] }, get drops() { return drops } }
}

// The cup has a wall: near the rim the pattern is squeezed into ever finer lines instead of running off.
const EASY = 0.7, ROOM = 0.27
export const squeeze = (r) => (r < EASY ? r : EASY + ROOM * (1 - Math.exp((EASY - r) / ROOM)))
export const unsqueeze = (r) => (r < EASY ? r : EASY - ROOM * Math.log(Math.max(0.04, 1 - (r - EASY) / ROOM)))

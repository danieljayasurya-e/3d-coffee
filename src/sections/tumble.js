import { clamp01, mix } from '../maths.js'

const CARRIED = 0.7                 // share of each lap spent riding up the wall
const LOW = -2.25
const lift = (heat) => 0.28 + heat * 0.32        // a hotter, faster drum throws them higher

/** Radians the drum turns in one lap, so beans on the wall keep pace with the fins. */
export const turnPerLap = (heat) => (lift(heat) - LOW) / CARRIED

/**
 * One lap of a bean in a turning drum of radius 1: carried up the right wall, then spilling back down over the pile.
 * lap is 0 to 1, depth is 1 at the wall and 0 in the slow heart of the pile. Writes x, y and the bean's roll.
 */
export function tumble(lap, depth, wild, heat, out) {
  const high = lift(heat), span = high - LOW, middle = (LOW + high) / 2
  const heart = (4 * Math.sin(span / 2) ** 3) / (3 * (span - Math.sin(span)))
  const cx = Math.cos(middle) * heart, cy = Math.sin(middle) * heart
  let x, y
  if (lap < CARRIED) {
    const a = mix(LOW, high, lap / CARRIED)
    x = Math.cos(a)
    y = Math.sin(a)
    out.roll = a
  } else {
    const s = clamp01((lap - CARRIED) / (1 - CARRIED)), arc = Math.sin(Math.PI * s) * (0.08 + (0.1 + heat * 0.3) * wild)
    x = mix(Math.cos(high), Math.cos(LOW), s) + Math.sin(-middle) * arc * -0.35
    y = mix(Math.sin(high), Math.sin(LOW), s) + arc
    out.roll = high - s * (span + Math.PI * 2)        // ends a whole turn on from where the next lap begins
  }
  out.x = cx + (x - cx) * depth
  out.y = cy + (y - cy) * depth
  return out
}

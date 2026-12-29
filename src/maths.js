export const clamp01 = (x) => Math.min(1, Math.max(0, x))
export const mix = (a, b, t) => a + (b - a) * t
/** 0 before a, 1 after b, eased in between. */
export const ramp = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Repeatable random numbers, so the scene looks the same on every visit. */
export function dice(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
}

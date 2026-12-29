// Latte art as a barista would pour it: lists of moves, in order.
// { x, y, r, tone } lets a drop fall; { x, y, dx, dy, width } pulls the surface along.
export const MILK = 1, CREMA = 0

/** Rings of milk and a fat last pour, then a dent in the top and a pull at the bottom for the tip. */
function heart() {
  const moves = []
  for (let i = 0; i < 6; i++) {
    const y = 0.1 - i * 0.03
    moves.push({ x: 0, y, r: 0.2, tone: MILK }, { x: 0, y, r: 0.1, tone: CREMA })
  }
  for (let i = 0; i < 9; i++) moves.push({ x: 0, y: -0.06, r: 0.13, tone: MILK })
  for (let i = 0; i < 5; i++) moves.push({ x: 0, y: -0.7 + i * 0.09, dx: 0, dy: 0.09, width: 0.15 })
  for (let i = 0; i < 7; i++) moves.push({ x: 0, y: 0.3 + i * 0.075, dx: 0, dy: 0.075, width: 0.23 - i * 0.027 })
  return moves
}

/** Drops of milk while backing away, each pushing the last into a crescent, then one cut that turns crescents into leaves. */
function fern() {
  const moves = []
  const LEAVES = 11
  for (let i = 0; i < LEAVES; i++) {
    const t = i / (LEAVES - 1)
    const x = (i % 2 ? -1 : 1) * 0.02, y = 0.34 - t * 0.86, r = 0.18 - t * 0.075
    moves.push({ x, y, r, tone: MILK }, { x: -x, y, r: r * (0.8 - t * 0.12), tone: CREMA })
  }
  moves.push({ x: 0, y: -0.52, r: 0.15, tone: MILK })
  for (let i = 0; i < 12; i++) moves.push({ x: 0, y: -0.64 + i * 0.115, dx: 0, dy: 0.115, width: 0.052 })
  return moves
}

export const PATTERNS = { heart, fern }

export function play(marble, move) {
  if ('dx' in move) marble.drag(move.x, move.y, move.dx, move.dy, move.width)
  else marble.drop(move.x, move.y, move.r, move.tone)
}

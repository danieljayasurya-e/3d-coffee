import * as THREE from 'three'
import { FARMS } from '../farms.js'

// The sheet wraps the front and both sides of a bag. PANEL is the part you see straight on.
export const SHEET = { width: 2048, height: 1664 }
const PANEL = { left: 540, right: 1508, mid: 1024 }
const FLAP = 260                     // everything above this belongs to the folded top
const DROP = 128                     // pictures and words start this far down, clear of the flap
const DISPLAY = '"Bagel Fat One"', TEXT = '"Familjen Grotesk Variable"'
const CREAM = '#FFF1E2', DARK = '#2A1510', LEAF = '#0F4A33', CHERRY = '#B80F2E', PULP = '#F7B6C2', CARAMEL = '#C98A3B'

function blob(g, colour, draw) {
  g.fillStyle = colour
  g.beginPath()
  draw(g)
  g.fill()
}
const disc = (g, colour, x, y, r) => blob(g, colour, () => g.arc(x, y, r, 0, 7))

/** A filled band whose top edge follows curve(x). */
function land(g, colour, curve, bottom) {
  blob(g, colour, () => {
    g.moveTo(0, bottom)
    for (let x = 0; x <= SHEET.width; x += 8) g.lineTo(x, curve(x))
    g.lineTo(SHEET.width, bottom)
  })
}

/** Lake Tana at sunrise: a striped sun going into its own reflection. */
function lake(g) {
  const shore = 850
  disc(g, CREAM, PANEL.mid, shore - 60, 330)
  disc(g, CHERRY, PANEL.mid, shore - 60, 262)
  land(g, '#D9778C', (x) => shore - 40 - 90 * Math.exp(-(((x - 640) / 260) ** 2)) - 130 * Math.exp(-(((x - 1520) / 300) ** 2)), shore + 40)
  land(g, CHERRY, () => shore, 1140)
  for (let i = 0; i < 6; i++) {
    const half = 250 - i * 26 + (i % 2) * 44
    blob(g, i < 2 ? CREAM : PULP, () => g.roundRect(PANEL.mid - half + (i % 2 ? 26 : -18), shore + 26 + i * 43, half * 2, 17, 9))
  }
  for (const [x, y, s] of [[668, 930, 1], [1392, 985, 0.8]]) boat(g, x, y, s)
}
function boat(g, x, y, s) {
  blob(g, DARK, () => { g.moveTo(x - 92 * s, y - 26 * s); g.quadraticCurveTo(x, y + 48 * s, x + 92 * s, y - 26 * s); g.quadraticCurveTo(x, y + 8 * s, x - 92 * s, y - 26 * s) })
  blob(g, CREAM, () => { g.moveTo(x + 4 * s, y - 128 * s); g.quadraticCurveTo(x + 74 * s, y - 66 * s, x + 58 * s, y - 24 * s); g.lineTo(x + 4 * s, y - 14 * s) })
}

/** The green folds of Huila, planted in rows. */
function hills(g) {
  disc(g, PULP, 1130, 610, 150)
  land(g, '#8A0A22', (x) => 690 - 130 * Math.sin(x / 210 + 0.4) * Math.sin(x / 470 + 1), 1140)
  land(g, '#2F7A4F', (x) => 830 - 150 * Math.exp(-(((x - 760) / 300) ** 2)) - 60 * Math.sin(x / 260), 1140)
  land(g, LEAF, (x) => 960 - 190 * Math.exp(-(((x - 1330) / 330) ** 2)) + 30 * Math.sin(x / 190), 1140)
  g.lineCap = 'round'
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 26; i++) {
      const x = 960 + i * 34 + row * 12, y = 1000 + row * 34 - (190 - row * 8) * Math.exp(-(((x - 1330) / 330) ** 2)) + 30 * Math.sin(x / 190)
      disc(g, (i + row * 2) % 5 ? '#3F9A63' : CHERRY, x, y, 11 + row)
    }
  }
  for (const [x, y, r] of [[610, 812, 40], [716, 760, 46], [834, 790, 38]]) tree(g, x, y, r)
}
function tree(g, x, y, r) {
  blob(g, DARK, () => g.roundRect(x - 6, y, 12, r * 1.9, 6))
  disc(g, PULP, x, y, r)
  blob(g, '#E58DA0', () => g.arc(x, y, r, -0.5, Math.PI - 0.5))
}

/** A volcano with its head in a cloud, striped like cut walnut wood. */
function volcano(g) {
  const slope = (x, w) => Math.abs(x - PANEL.mid) / w
  disc(g, '#1C6A4B', PANEL.mid, 700, 350)
  land(g, '#0A3424', (x) => 1000 - 70 * Math.sin(x / 180 + 2), 1140)
  const layers = [[CARAMEL, 0], ['#8B5222', 62], [CARAMEL, 124], ['#8B5222', 190], [CARAMEL, 262], [DARK, 330]]
  for (const [colour, drop] of layers) {
    land(g, colour, (x) => { const s = slope(x, 520); return Math.min(1140, 540 + drop + 20 * Math.sin(x / 46 + drop) * Math.min(1, drop / 60) + 640 * s ** 0.72 * (s < 0.12 ? s / 0.12 : 1)) }, 1140)
  }
  for (const [x, y, r] of [[930, 505, 52], [1000, 466, 74], [1092, 452, 62], [1160, 492, 46], [1040, 512, 56]]) disc(g, CREAM, x, y, r)
  for (const [x, y, r] of [[616, 640, 13], [708, 520, 9], [1384, 600, 12], [1318, 470, 8], [1430, 760, 9], [640, 800, 8]]) disc(g, CREAM, x, y, r)
}

// each picture, and how far down it reaches before the name takes over
const PICTURES = { zege: [lake, 1078], huila: [hills, 1140], jilotepeque: [volcano, 1012] }
const TITLES = { zege: ['Zege'], huila: ['Huila'], jilotepeque: ['Jilote', 'peque'] }

function fit(g, text, font, width, most) {
  g.font = `${most}px ${font}`
  const size = Math.min(most, (most * width) / g.measureText(text).width)
  g.font = `${size}px ${font}`
  return size
}

function words(g, id) {
  const { accent, roast, taste, place, height } = FARMS[id]
  const wide = PANEL.right - PANEL.left - 130
  const lines = TITLES[id]
  g.textBaseline = 'alphabetic'
  g.textAlign = 'left'
  g.fillStyle = accent
  g.font = `92px ${DISPLAY}`
  g.fillText('rıpe', PANEL.left + 62, 404)
  g.textAlign = 'right'
  g.font = `700 34px ${TEXT}`
  g.fillText('250 g', PANEL.right - 62, 378)
  g.fillText(`${roast} roast`, PANEL.right - 62, 418)

  g.textAlign = 'center'
  let y = lines.length > 1 ? 1022 : 1178
  const size = lines.reduce((least, line) => Math.min(least, fit(g, line, DISPLAY, wide, lines.length > 1 ? 222 : 300)), 400)
  g.font = `${size}px ${DISPLAY}`
  g.lineJoin = 'round'
  for (const line of lines) {
    y += size * (lines.length > 1 ? 0.73 : 0.45)
    g.fillText(line, PANEL.mid, y)
  }
  g.fillStyle = id === 'zege' ? DARK : CREAM
  g.font = `700 46px ${TEXT}`
  g.fillText(taste, PANEL.mid, 1426)
  g.font = `500 34px ${TEXT}`
  g.fillText(`${place}, ${height}`, PANEL.mid, 1466)
}

export function drawBag(g, id) {
  const { colour, accent } = FARMS[id]
  g.fillStyle = colour
  g.fillRect(0, 0, SHEET.width, SHEET.height)
  g.save()
  g.translate(0, DROP)
  const [picture, floor] = PICTURES[id]
  picture(g)
  g.fillStyle = colour
  g.fillRect(0, floor, SHEET.width, SHEET.height)
  words(g, id)
  g.restore()
  g.fillStyle = accent
  g.fillRect(0, 0, SHEET.width, FLAP)
}

/** Printed paper for one bag. It redraws itself once the fonts are in. */
export function printBag(id) {
  const canvas = Object.assign(document.createElement('canvas'), SHEET)
  const g = canvas.getContext('2d')
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const draw = () => { drawBag(g, id); map.needsUpdate = true }
  draw()
  // ı lives in the latin-ext file, so ask for it by name
  Promise.all([document.fonts.load(`92px ${DISPLAY}`, 'rıpe Zeg'), document.fonts.load(`700 40px ${TEXT}`, 'roast')]).then(draw, () => {})
  return map
}

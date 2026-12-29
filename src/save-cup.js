// The picture people keep: their cup from above, on pink.
import { art } from './art.js'
import { finish, pourName, recipe, roastName } from './recipe.js'

const SIZE = 1080, X = 540, Y = 418
const CHERRY = '#B80F2E', PULP = '#F7B6C2', DARK = '#2A1510'

function disc(g, x, y, r, fill) {
  g.fillStyle = fill
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.fill()
}
function glow(g, x, y, r, inner, outer, from = 0) {
  const fill = g.createRadialGradient(x, y, r * from, x, y, r)
  fill.addColorStop(0, inner)
  fill.addColorStop(1, outer)
  return fill
}

function drawCup(g) {
  disc(g, X + 14, Y + 30, 372, glow(g, X + 14, Y + 30, 372, 'rgba(122,12,36,.5)', 'rgba(122,12,36,0)', 0.86))
  disc(g, X, Y, 352, CHERRY)
  disc(g, X, Y, 334, glow(g, X - 120, Y - 150, 560, '#D9284A', CHERRY))
  disc(g, X + 12, Y + 22, 288, glow(g, X + 12, Y + 22, 288, 'rgba(70,4,18,.55)', 'rgba(70,4,18,0)', 0.86))
  g.save()
  g.translate(X, Y)
  g.rotate(-0.5)
  g.lineCap = 'round'
  for (const [width, colour, lift] of [[50, '#DAD3D3', 5], [40, '#FFFFFF', 0]]) {
    g.lineWidth = width
    g.strokeStyle = colour
    g.beginPath()
    g.moveTo(240, lift)
    g.lineTo(318, lift)
    g.stroke()
  }
  g.restore()
  disc(g, X, Y, 262, glow(g, X - 90, Y - 110, 420, '#FFFFFF', '#E6DEDD'))
  disc(g, X, Y, 236, '#CDBFBC')
  g.save()
  g.beginPath()
  g.arc(X, Y + 3, 230, 0, Math.PI * 2)
  g.clip()
  g.drawImage(art, X - 230, Y - 227, 460, 460)
  g.restore()
}

export async function saveCup() {
  await document.fonts.load("200px 'Bagel Fat One'", 'ripe')
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE })
  const g = canvas.getContext('2d')
  g.fillStyle = PULP
  g.fillRect(0, 0, SIZE, SIZE)
  drawCup(g)
  const { roast, water } = finish(recipe)
  g.textAlign = 'center'
  g.fillStyle = CHERRY
  g.font = "210px 'Bagel Fat One'"
  g.fillText('ripe', X, 952)
  g.fillStyle = DARK
  g.font = "500 36px 'Familjen Grotesk Variable', sans-serif"
  g.fillText(`${roastName(roast)} roast, ${pourName(water).toLowerCase()}`, X, 1036)
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error('The browser could not turn the cup into a picture.')
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'ripe-cup.png' })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}

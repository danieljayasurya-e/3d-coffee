import * as THREE from 'three'
import { dice } from '../maths.js'
import { createSteam } from './cafe-set.js'

/** The café's steam, with a strength that can fade. */
export function createWisp() {
  const steam = createSteam()
  const { material } = steam
  material.uniforms.strength = { value: 1 }
  material.fragmentShader = `uniform float strength;\n${material.fragmentShader.replace('strand * fade', 'strength * strand * fade')}`
  steam.set = (time, strength) => {
    material.uniforms.time.value = time
    material.uniforms.strength.value = strength
    steam.visible = strength > 0
  }
  return steam
}

/** Black coffee seen from very close: a crema ring, a slow swirl and a few bubbles. */
export function cremaMap() {
  const size = 1024, half = size / 2
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const g = canvas.getContext('2d')
  const pool = g.createRadialGradient(half, half, 0, half, half, half)
  for (const [at, colour] of [[0, '#3A1810'], [0.55, '#3F1B11'], [0.8, '#5A2A17'], [0.9, '#9A5527'], [0.96, '#C98A3B'], [1, '#8A4A22']]) pool.addColorStop(at, colour)
  g.fillStyle = pool
  g.fillRect(0, 0, size, size)
  const roll = dice(7)
  for (let i = 0; i < 46; i++) {
    const r = half * (0.22 + 0.68 * Math.sqrt(roll())), from = roll() * 7
    const width = 3 + roll() * 11
    g.fillStyle = `rgba(214, 146, 72, ${0.006 + 0.03 * (r / half) ** 2})`
    for (let a = 0; a < 1.8; a += 0.006) {           // many soft dabs, so each streak tapers at both ends
      const near = r * (1 - a * 0.09)
      g.beginPath()
      g.arc(half + Math.cos(from + a) * near, half + Math.sin(from + a) * near, width * Math.sin((a / 1.8) * Math.PI), 0, 7)
      g.fill()
    }
  }
  for (let i = 0; i < 60; i++) {
    const a = roll() * 7, r = half * (0.80 + roll() * 0.14), s = 3 + roll() * 9
    g.fillStyle = '#C98A3B'
    g.strokeStyle = '#F0C489'
    g.lineWidth = 2
    g.beginPath()
    g.arc(half + Math.cos(a) * r, half + Math.sin(a) * r, s, 0, 7)
    g.fill()
    g.stroke()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

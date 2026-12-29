import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { lathe, matte, paint, solid } from '../props.js'

const COUNTER = 0.98
const BAR = 0.22               // where the counter stands, left to right
const RED = { wall: matte('#B00E2C'), deep: matte('#8E0A22'), floor: matte('#A00C28'), gloss: paint('#C4122F', 0.32), top: paint('#D21A3A', 0.35) }

const box = (w, h, d, r, material, x, y, z) => solid(new RoundedBoxGeometry(w, h, d, 4, r), material, x, y, z)
function arch(width, height) {
  const shape = new THREE.Shape()
  shape.moveTo(-width / 2, 0).lineTo(-width / 2, height - width / 2).absarc(0, height - width / 2, width / 2, Math.PI, 0, true).lineTo(width / 2, 0)
  return shape
}

/** One mesh per material, for scenery that never moves. */
export function fuse(group) {
  const byMaterial = new Map()
  group.updateMatrixWorld(true)
  for (const mesh of [...group.children]) {
    if (mesh.isInstancedMesh || !mesh.castShadow) continue
    const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld)
    byMaterial.set(mesh.material, [...(byMaterial.get(mesh.material) ?? []), g])
    group.remove(mesh)
  }
  for (const [material, parts] of byMaterial) group.add(solid(mergeGeometries(parts), material))
  return group
}

/** Late afternoon outside, painted the way anime backgrounds are: flat sky, stacked clouds with one lit edge. */
function paintSky() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 })
  const g = canvas.getContext('2d')
  const air = g.createLinearGradient(0, 0, 0, 1024)
  for (const [at, colour] of [[0, '#F58FA6'], [0.45, '#FBC0C6'], [0.8, '#FFE3CF'], [1, '#FFF3DC']]) air.addColorStop(at, colour)
  g.fillStyle = air
  g.fillRect(0, 0, 1024, 1024)
  const bank = (x, y, size, colour) => {
    g.fillStyle = colour
    for (let i = 0; i < 11; i++) {
      const t = i / 10 - 0.5
      g.beginPath()
      g.arc(x + t * size * 2.3, y - Math.cos(t * 3) * size * 0.32 * (1 + 0.5 * Math.sin(i * 2.4)), size * (0.30 + 0.14 * Math.sin(i * 1.9 + x)), 0, 7)
      g.fill()
    }
    g.fillRect(x - size * 1.2, y, size * 2.4, size * 0.24)
  }
  for (const [x, y, size] of [[330, 560, 95], [690, 610, 120], [500, 730, 170], [250, 800, 170], [800, 790, 190]]) {
    bank(x + 14, y + 16, size, '#F3A5B4')
    bank(x, y, size, '#FFE9E4')
    bank(x - 10, y - 20, size * 0.82, '#FFF6F1')
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

/** Steam: two crossed ribbons whose edges wander upward. */
export function createSteam() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 at; uniform float time;
      void main() { at = uv; vec3 p = position; float h = uv.y;
        p.x += (sin(h * 7. - time * 1.3) * .022 + sin(h * 13. - time * 2.1) * .008) * h; 
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec2 at; uniform float time;
      void main() { float x = at.x * 2. - 1.; 
        float strand = smoothstep(.34, .0, abs(x - .38 * sin(at.y * 5. - time * 1.1))) + .8 * smoothstep(.26, .0, abs(x + .42 * sin(at.y * 4. - time * .8 + 1.7)));
        float fade = smoothstep(0., .18, at.y) * smoothstep(1., .35, at.y);
        gl_FragColor = vec4(1., .97, .95, strand * fade * .55); }`,
  })
  const steam = new THREE.Group()
  for (const turn of [0, Math.PI / 2]) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.32, 1, 24), material)
    sheet.position.y = 0.24
    sheet.rotation.y = turn
    steam.add(sheet)
  }
  steam.material = material
  return steam
}

export function room() {
  const g = new THREE.Group()
  const wall = new THREE.Shape([[-7, -0.1], [7, -0.1], [7, 5], [-7, 5]].map((p) => new THREE.Vector2(...p)))
  const hole = arch(1.42, 1.62)
  const windowAt = [0.30, 0.42]
  wall.holes.push(new THREE.Path(hole.getPoints(40).map((p) => p.add(new THREE.Vector2(...windowAt)))))
  g.add(solid(new THREE.ExtrudeGeometry(wall, { depth: 0.25, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4, curveSegments: 40 }), RED.wall, 0, 0, -2.2))
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: paintSky(), toneMapped: false }))
  sky.position.set(windowAt[0], 1.42, -2.35)
  g.add(sky)
  const floor = solid(new THREE.PlaneGeometry(14, 9), RED.floor, 0, 0, 1)
  floor.rotation.x = -Math.PI / 2
  g.add(floor)

  // the counter runs away from the camera, fluted along its sides
  g.add(box(0.30, COUNTER - 0.06, 2.3, 0.05, RED.gloss, BAR, COUNTER / 2 - 0.02, -0.86), box(0.40, 0.05, 2.42, 0.024, RED.top, BAR, COUNTER - 0.025, -0.86))
  const flute = new THREE.CapsuleGeometry(0.030, COUNTER - 0.24, 4, 12)
  const flutes = new THREE.InstancedMesh(flute, RED.gloss, 37)
  const m = new THREE.Matrix4()
  for (let i = 0; i < 37; i++) {
    const end = i < 4
    m.makeTranslation(end ? BAR + (i - 1.5) * 0.068 : BAR - 0.145, COUNTER / 2 - 0.01, end ? 0.29 : 0.24 - (i - 4) * 0.068)
    flutes.setMatrixAt(i, m)
  }
  flutes.castShadow = flutes.receiveShadow = true
  g.add(flutes)

  // espresso machine at the far end
  g.add(box(0.40, 0.30, 0.42, 0.06, RED.gloss, BAR, COUNTER + 0.21, -1.35), box(0.44, 0.09, 0.48, 0.04, RED.top, BAR, COUNTER + 0.39, -1.35), box(0.42, 0.05, 0.50, 0.02, RED.deep, BAR, COUNTER + 0.03, -1.30))
  for (const x of [BAR - 0.09, BAR + 0.09]) {
    g.add(lathe([[0, 0], [0.036, 0], [0.036, 0.05], [0, 0.05]], RED.deep, x, COUNTER + 0.22, -1.10))
    const grip = solid(new THREE.CapsuleGeometry(0.014, 0.09, 4, 10), RED.deep, x, COUNTER + 0.225, -1.01)
    grip.rotation.x = Math.PI / 2
    g.add(grip)
  }
  for (let i = 0; i < 5; i++) g.add(lathe([[0, 0], [0.028, 0], [0.042, 0.055], [0.038, 0.055], [0, 0.01]], RED.wall, BAR - 0.15 + i * 0.075, COUNTER + 0.435, -1.36, 24))

  // shelves behind the barista
  for (const [y, n] of [[1.12, 4], [1.52, 5], [1.92, 3]]) {
    g.add(box(1.35, 0.04, 0.26, 0.018, RED.top, 1.98, y, -1.80))
    for (let i = 0; i < n; i++) {
      const x = 1.45 + i * 0.25 + (n === 3 ? 0.15 : 0)
      const tall = (i + n) % 3
      if (tall === 0) g.add(box(0.15, 0.22, 0.10, 0.018, RED.gloss, x, y + 0.13, -1.79))
      else if (tall === 1) g.add(lathe([[0, 0], [0.06, 0], [0.065, 0.02], [0.065, 0.15], [0.05, 0.18], [0.055, 0.20], [0.02, 0.215], [0, 0.23]], RED.wall, x, y + 0.02, -1.79, 28))
      else g.add(lathe([[0, 0], [0.035, 0], [0.056, 0.075], [0.052, 0.075], [0, 0.01]], RED.gloss, x, y + 0.02, -1.79, 28))
    }
  }

  // pendant lamps
  const metal = paint('#C4122F', 0.35, { side: THREE.DoubleSide })
  const shade = [[0.018, 0.20], [0.03, 0.19], [0.05, 0.13], [0.15, 0.03], [0.165, 0], [0.155, 0.002], [0.14, 0.03], [0, 0.10]]
  for (const [x, y, z] of [[-1.36, 1.72, -1.1], [1.36, 1.98, -1.3]]) {
    g.add(lathe(shade, metal, x, y, z))
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 14), new THREE.MeshBasicMaterial({ color: '#FFE3DA', toneMapped: false }))
    bulb.position.set(x, y + 0.02, z)
    g.add(bulb, solid(new THREE.CylinderGeometry(0.005, 0.005, 3), RED.deep, x, y + 1.68, z))
  }
  return g
}

export function lights() {
  const key = new THREE.DirectionalLight('#FFF6EE', 2.6)
  key.position.set(-1.9, 3.6, 3.4)
  key.target.position.set(0.3, 0.8, -0.3)
  key.castShadow = true
  key.shadow.mapSize.setScalar(1024)
  key.shadow.radius = 5
  key.shadow.normalBias = 0.012
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2, bottom: -1.7, near: 0.5, far: 9 })
  return [key, key.target, new THREE.HemisphereLight('#FFFFFF', '#F0A0A8', 0.95)]
}

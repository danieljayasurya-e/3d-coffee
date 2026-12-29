import * as THREE from 'three'

export const v = (x, y, z) => new THREE.Vector3(x, y, z)
export const paint = (color, roughness = 0.75, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra })
export const matte = (color) => new THREE.MeshLambertMaterial({ color })      // cheap, and these fill most of the screen

export function solid(geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
export const lathe = (profile, material, x, y, z, turns = 40) => solid(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), turns), material, x, y, z)

export const CUP_R = 0.066
export function createCup(material = paint('#FFFFFF', 0.28), surface = paint('#4A1F10', 0.12)) {
  const cup = new THREE.Group()
  const wall = new THREE.SplineCurve([[0, 0], [0.034, 0], [0.040, 0.004], [0.054, 0.028], [0.063, 0.060], [CUP_R, 0.088], [0.0635, 0.0905], [0.061, 0.087], [0.058, 0.060], [0.049, 0.030], [0.030, 0.012], [0, 0.010]].map((p) => new THREE.Vector2(...p)))
  cup.add(solid(new THREE.LatheGeometry(wall.getPoints(48), 64), material))
  const ear = new THREE.CatmullRomCurve3([v(0, 0.074, 0.060), v(0, 0.078, 0.088), v(0, 0.056, 0.100), v(0, 0.034, 0.082), v(0, 0.028, 0.052)])
  cup.add(solid(new THREE.TubeGeometry(ear, 24, 0.0065, 10), material))
  cup.coffee = solid(new THREE.CircleGeometry(0.0605, 48), surface, 0, 0.078, 0)
  cup.coffee.rotation.x = -Math.PI / 2
  cup.add(cup.coffee)
  return cup
}

/** A coffee bean: round back, flat face towards +z, with its wavy crease pressed in. */
export function beanGeometry(across, around) {
  const g = new THREE.SphereGeometry(1, across, around)
  const p = g.attributes.position
  const shade = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const groove = z > 0 ? Math.exp(-(((x - 0.09 * Math.sin(y * 3.2)) / 0.13) ** 2)) * (1 - y ** 6) : 0
    p.setXYZ(i, x * 0.72, y, z > 0 ? z * 0.16 - groove * 0.2 : z * 0.58)
    shade.fill(1 - groove * 0.6, i * 3, i * 3 + 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3))
  g.computeVertexNormals()
  return g
}

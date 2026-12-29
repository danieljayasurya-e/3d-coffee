import * as THREE from 'three'
import { mix } from '../maths.js'
import { lathe, paint, solid, v } from '../props.js'
import { blob } from './milk-props.js'

const HERE = Math.PI * 2
const enamel = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide })
const spline = (profile, detail = 60) => new THREE.SplineCurve(profile.map((p) => new THREE.Vector2(...p))).getPoints(detail).map(({ x, y }) => [Math.max(0, x), y])

// The cone, measured from the middle of the set. The bean swarm falls into exactly this shape.
export const CONE = { top: 0.9, bottom: -0.2 }
export const coneRadius = (y) => mix(0.1, 0.95, (y - CONE.bottom) / (CONE.top - CONE.bottom))
export const SERVER = { middle: -1.2, floor: -1.98, brim: -0.72, lip: [-0.52, 0.86] }        // lip: its left edge, seen from the middle

/** Drawn glass: a bright outline where it turns away from us and hard-edged light streaks, like glass in a cartoon. */
function createGlass(tint, body = 0.07) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { tint: { value: new THREE.Color(tint) }, body: { value: body } },
    vertexShader: `varying vec3 n; varying vec3 eye;
      void main() { vec4 at = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; eye = -at.xyz; gl_Position = projectionMatrix * at; }`,
    fragmentShader: `varying vec3 n; varying vec3 eye; uniform vec3 tint; uniform float body;
      void main() {
        vec3 m = normalize(n) * (gl_FrontFacing ? 1. : -1.);
        float rim = pow(1. - abs(dot(m, normalize(eye))), 2.4);
        float streak = smoothstep(.08, .05, abs(m.x + .6)) + .7 * smoothstep(.03, .015, abs(m.x + .44)) + .45 * smoothstep(.05, .03, abs(m.x - .72));
        float light = gl_FrontFacing ? streak * smoothstep(-.35, .1, m.y + .25) : 0.;
        gl_FragColor = vec4(mix(tint, vec3(1.), clamp(light, 0., 1.)), clamp(body + rim * .8 + light * .72, 0., .95));
        #include <colorspace_fragment>
      }`,
  })
}

/** Coffee fills the whole server and is cut off above a level. The cut shows the inside of the far wall in one flat colour, which reads as a surface. */
export function createCoffee() {
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { deep: { value: new THREE.Color() }, amber: { value: new THREE.Color() }, top: { value: new THREE.Color() }, level: { value: new THREE.Vector4(0, 1, 0, 0) } },
    vertexShader: `varying vec3 n; varying vec3 eye; varying vec3 place;
      void main() { vec4 at = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; eye = -at.xyz; place = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * at; }`,
    fragmentShader: `varying vec3 n; varying vec3 eye; varying vec3 place; uniform vec3 deep; uniform vec3 amber; uniform vec3 top; uniform vec4 level;
      void main() {
        float under = level.w - dot(place, level.xyz);
        if (under < 0.) discard;
        vec3 m = normalize(n);
        float edge = 1. - abs(dot(m, normalize(eye)));
        vec3 body = mix(deep, amber, clamp(pow(edge, 1.5) * 1.15 + .5 * smoothstep(.3, .0, under) + .22 * smoothstep(.1, .9, -m.y), 0., 1.));
        body += amber * .8 * smoothstep(.035, .015, under);
        body += vec3(1., .72, .45) * .35 * smoothstep(.1, .05, abs(m.x + .6));
        gl_FragColor = vec4(gl_FrontFacing ? body : top, 1.);
        #include <colorspace_fragment>
      }`,
  })
  return lathe(spline([[0, -0.8], [0.7, -0.78], [0.88, -0.6], [0.965, -0.16], [0.77, 0.34], [0.44, 0.68], [0.44, 0.8]]), material, 0, 0, 0, 72)
}

/** Origin in the middle of the belly, so it can be tipped by its weight. */
export function createServer() {
  const server = new THREE.Group()
  const outline = spline([[0, -0.84], [0.72, -0.83], [0.92, -0.64], [1.01, -0.16], [0.81, 0.36], [0.485, 0.7], [0.5, 0.82], [0.55, 0.88]])
  const glass = lathe(outline, createGlass('#FFE3D2'), 0, 0, 0, 90)
  glass.renderOrder = 3
  const pink = enamel('#F28FA3')
  const grip = new THREE.CatmullRomCurve3([v(-0.5, 0.62, 0), v(-0.98, 0.74, 0), v(-1.42, 0.48, 0), v(-1.42, -0.04, 0), v(-1.04, -0.36, 0)])
  server.add(solid(new THREE.TubeGeometry(grip, 50, 0.1, 18), pink), solid(new THREE.SphereGeometry(0.1, 18, 12), pink, -1.04, -0.36, 0))
  const collar = solid(new THREE.TorusGeometry(0.52, 0.055, 14, 70), pink, 0, 0.66, 0)
  collar.rotation.x = Math.PI / 2
  const ink = new THREE.MeshBasicMaterial({ color: '#FFF1E6', side: THREE.DoubleSide })
  for (const [i, y] of [-0.5, -0.29, -0.08, 0.13].entries()) {
    const r = (h) => outline.reduce((near, p) => (Math.abs(p[1] - h) < Math.abs(near[1] - h) && p[0] > 0.6 ? p : near))[0] + 0.012
    const band = [[r(y), y], [r(y + 0.028), y + 0.028]].map(([x, h]) => new THREE.Vector2(x, h))
    const mark = new THREE.Mesh(new THREE.LatheGeometry(band, 12, 0.34, i % 2 ? 0.34 : 0.2), ink)
    mark.renderOrder = 4
    server.add(mark)
  }
  server.coffee = createCoffee()
  server.add(collar, server.coffee, glass)
  return server
}

/** A cone of rings, each point's radius and height free to wander: used for ribbed glass and pleated paper. */
function cone(around, rings, at) {
  const g = new THREE.CylinderGeometry(1, 1, 1, around, rings, true)
  const p = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const { r, y, turn = 0 } = at(uv.getX(i) * HERE, uv.getY(i))
    const a = uv.getX(i) * HERE + turn
    p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r)
  }
  g.computeVertexNormals()
  return g
}

export function createDripper() {
  const dripper = new THREE.Group()
  const wood = paint('#C98A3B', 0.5)
  const ribs = cone(280, 10, (a, t) => {
    const y = mix(CONE.bottom, CONE.top, t)
    return { r: coneRadius(y) + 0.03 + 0.016 * Math.cos(a * 28), y, turn: t * 0.7 }
  })
  const glass = solid(ribs, createGlass('#FFD9C9', 0.1))
  const rim = solid(new THREE.TorusGeometry(0.985, 0.035, 12, 110), createGlass('#FFFFFF', 0.35), 0, CONE.top, 0)
  rim.rotation.x = Math.PI / 2
  glass.renderOrder = rim.renderOrder = 5
  dripper.add(
    lathe(spline([[0.1, -0.24], [0.3, -0.25], [0.43, -0.13], [0.4, 0.02], [0.315, 0.06], [0.25, 0.02]], 40), wood, 0, 0, 0, 60),
    lathe(spline([[0.1, -0.35], [0.66, -0.35], [0.735, -0.3], [0.66, -0.245], [0.1, -0.24]], 40), enamel('#C4122F'), 0, 0, 0, 80),
    glass, rim,
  )
  return dripper
}

export function createFilter() {
  const PLEATS = 26
  const paper = cone(PLEATS * 12, 26, (a, t) => {
    const y = mix(CONE.bottom + 0.05, 1.06, t)
    const fold = Math.abs(((a * PLEATS) / HERE) % 1 - 0.5) * 4 - 1
    const free = Math.max(0, (y - 0.86) / 0.2)
    return { r: coneRadius(Math.min(y, 0.95)) - 0.045 + free * 0.06 + fold * (0.014 + 0.018 * t + 0.022 * free), y: y + free * 0.018 * Math.sin(a * 5 + 1) }
  })
  return solid(paper, paint('#FBEBD3', 0.9, { side: THREE.DoubleSide }))
}

/** A tube whose thickness changes along the way. */
function taper(curve, segments, radius, round = 18) {
  const g = new THREE.TubeGeometry(curve, segments, 1, round)
  const p = g.attributes.position, middle = v(0, 0, 0), at = v(0, 0, 0)
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / (round + 1)) / segments
    curve.getPointAt(t, middle)
    at.fromBufferAttribute(p, i).sub(middle).multiplyScalar(radius(t)).add(middle)
    p.setXYZ(i, at.x, at.y, at.z)
  }
  return g
}

/** Origin at the tip of the spout, so the kettle can tip while the water keeps landing where it should. */
export function createKettle() {
  const red = enamel('#D0142F'), wood = paint('#C98A3B', 0.48), cream = enamel('#FBEBD3')
  const body = new THREE.Group()
  body.add(lathe(spline([[0, 0], [0.66, 0], [0.75, 0.06], [0.74, 0.22], [0.64, 0.6], [0.52, 0.86], [0.47, 0.93]]), red, 0, 0, 0, 90))
  body.add(lathe(spline([[0.5, 0.92], [0.51, 0.95], [0.46, 0.99], [0.28, 1.07], [0.1, 1.11], [0, 1.115]], 40), red, 0, 0, 0, 70))
  body.add(solid(new THREE.SphereGeometry(0.1, 24, 18), wood, 0, 1.2, 0))
  const band = solid(new THREE.TorusGeometry(0.488, 0.022, 10, 80), cream, 0, 0.925, 0)
  band.rotation.x = Math.PI / 2
  const spout = new THREE.CatmullRomCurve3([v(-0.6, 0.2, 0), v(-0.95, 0.2, 0), v(-1.2, 0.42, 0), v(-1.3, 0.8, 0), v(-1.45, 1.1, 0), v(-1.75, 1.16, 0), v(-1.94, 0.98, 0)])
  body.add(band, solid(taper(spout, 90, (t) => mix(0.17, 0.062, Math.min(1, t * 1.35) ** 0.7) + (t > 0.97 ? 0.012 : 0), 22), red))
  const hold = new THREE.CatmullRomCurve3([v(0.5, 0.8, 0), v(0.86, 0.98, 0), v(1.1, 0.8, 0), v(1.08, 0.4, 0), v(0.98, 0.16, 0)])
  body.add(solid(taper(hold, 50, (t) => 0.06 + 0.035 * Math.sin(t * Math.PI), 16), wood))
  body.add(solid(new THREE.SphereGeometry(0.06, 14, 10), wood, 0.98, 0.16, 0))
  body.position.set(1.94 * 0.76, -0.98 * 0.76, 0)
  const kettle = new THREE.Group()
  kettle.add(body)
  body.scale.setScalar(0.76)
  return kettle
}

/** A wavy enamel tray under the server. */
export function createCoaster() {
  const WAVES = 16, R = 1.16
  const shape = new THREE.Shape()
  for (let i = 0; i <= WAVES * 10; i++) {
    const a = (i / (WAVES * 10)) * HERE, r = R + 0.045 * Math.cos(a * WAVES)
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r)
  }
  const coaster = new THREE.Group()
  const tray = solid(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelSize: 0.04, bevelThickness: 0.035, bevelSegments: 5 }), enamel('#E77F95'), 0, -0.1, 0)
  tray.rotation.x = -Math.PI / 2
  const line = solid(new THREE.TorusGeometry(1.04, 0.014, 8, 100), paint('#FBEBD3', 0.5), 0, 0, 0)
  line.rotation.x = Math.PI / 2
  const shade = blob(1.06, '#5A0A20', 0.6, 0.6)
  shade.position.set(0.05, 0.012, 0.07)
  coaster.add(tray, line, shade)
  return coaster
}

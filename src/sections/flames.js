import * as THREE from 'three'
import { dice, ramp } from '../maths.js'

const vertex = 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

// three flat tones cut out of rising noise, like flames on an animation cel
const fragment = `
  uniform float time, heat, seed, wide;
  varying vec2 at;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float cut(float value, float edge) { float soft = fwidth(value) + 0.001; return smoothstep(edge - soft, edge + soft, value); }
  void main() {
    float across = at.x * wide;
    float speed = 1.5 + heat * 1.3;
    float bend = (noise(vec2(across * 1.4 + seed, at.y * 1.6 - time * speed * 0.6)) - 0.5) * 0.9 * at.y;
    float tongue = abs(fract(across * 1.25 + bend + seed) - 0.5) * 2.0;
    float tall = 0.46 + heat * 0.42 + 0.3 * (noise(vec2(floor(across * 1.25 + bend + seed) * 3.7, time * 1.7 + seed)) - 0.5);
    float edge = 1.0 - pow(abs(at.x * 2.0 - 1.0), 3.0);
    float lick = noise(vec2(across * 3.4 + bend * 2.0, at.y * 3.4 - time * speed * 1.7 + seed));
    float fire = tall * edge * (1.0 - 0.62 * tongue * tongue) - at.y + (lick - 0.5) * 0.42 * smoothstep(0.0, 0.35, at.y);
    float body = cut(fire, 0.0);
    if (body < 0.01) discard;
    vec3 colour = mix(vec3(0.72, 0.03, 0.02), vec3(1.0, 0.24, 0.02), cut(fire, 0.075));
    colour = mix(colour, vec3(1.0, 0.62, 0.06), cut(fire, 0.2));
    colour = mix(colour, vec3(1.0, 0.93, 0.62), cut(fire, 0.4));
    gl_FragColor = vec4(colour, body);
    #include <colorspace_fragment>
  }`

/** A strip of cartoon fire standing on y = 0, width by height at full heat. */
export function createFlames(width, height, seed) {
  const uniforms = { time: { value: 0 }, heat: { value: 0.5 }, seed: { value: seed }, wide: { value: width * 1.9 } }
  const material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true, depthWrite: false })
  const flames = new THREE.Mesh(new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0), material)
  return Object.assign(flames, { burn(time, heat) { uniforms.time.value = time; uniforms.heat.value = heat } })
}

const SPARKS = 30
const pose = new THREE.Object3D()

/** Sparks spat out of the drum from first crack onwards, each on its own loop. */
export function createSparks() {
  const rnd = dice(77)
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#FFF0A8', toneMapped: false }), SPARKS)
  mesh.frustumCulled = false
  const each = Array.from({ length: SPARKS }, () => ({ x: rnd() * 2 - 1, side: (rnd() - 0.5) * 2.4, up: 1.2 + rnd() * 1.6, out: 0.6 + rnd() * 1.6, late: rnd(), beat: 0.35 + rnd() * 0.35 }))
  function update(time, heat) {
    const live = ramp(heat, 0.36, 0.62)
    mesh.visible = live > 0
    each.forEach((s, i) => {
      const t = Math.min(1, ((time * s.beat + s.late) % 1) * 1.7)
      pose.position.set(s.x * 0.8 + s.side * t, -0.35 + s.up * t * 1.4 - 2.4 * t * t, 0.4 + s.out * t)
      pose.rotation.set(0, 0, t * 6)
      const size = 0.055 * live * Math.sin(Math.PI * t)
      pose.scale.set(size * 0.55, size * 1.6, size * 0.55)
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update }
}

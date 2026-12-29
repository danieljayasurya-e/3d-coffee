import * as THREE from 'three'

// kx, kz, speed, height. The shader and everything afloat read the same table.
const WAVES = [[1.9, 1.3, 0.95, 0.075], [-2.6, 2.1, 1.25, 0.05], [0.7, -3.7, 1.0, 0.045], [4.6, 2.9, 1.9, 0.02]]
const SWELL = [0.42, 0.55, 0.5]                    // long rollers that grow towards the horizon
const RIPPLES = 6, RIPPLE_SPEED = 0.62, RIPPLE_LIFE = 2.6
export const FEET = 8                               // things that stand in the water and wear a ring of foam

const num = (x) => x.toFixed(4)
const ROWS = 170, COLUMNS = 150

const HEIGHT = /* glsl */`
  uniform float time, calmFrom, calmTo;
  uniform vec4 ripples[${RIPPLES}];
  float quiet(float z) { return 1. - .9 * smoothstep(calmFrom, calmTo, z); }
  float height(vec2 p) {
    float h = 0.;
    ${WAVES.map(([x, z, s, a]) => `h += ${num(a)} * (exp(sin(p.x * ${num(x)} + p.y * ${num(z)} + time * ${num(s)}) - 1.) - .43);`).join('\n    ')}
    float far = clamp(-p.y, 0., 30.);
    h *= 1. + far * .03;
    h += far * .011 * sin(p.x * ${num(SWELL[0])} + p.y * ${num(SWELL[1])} + time * ${num(SWELL[2])});
    for (int i = 0; i < ${RIPPLES}; i++) {
      vec4 r = ripples[i];
      if (r.w <= 0.) continue;
      float d = distance(p, r.xy) - r.z * ${num(RIPPLE_SPEED)};
      h += r.w * .05 * exp(-d * d * 60.) * exp(-r.z * 1.3);
    }
    return h * quiet(p.y);
  }`

const VERTEX = /* glsl */`
  ${HEIGHT}
  uniform vec2 eye; uniform float spread, nearest, level;
  varying vec2 at; varying float away;
  void main() {
    away = nearest * pow(36. / nearest, position.y);
    at = vec2(eye.x + position.x * away * spread, eye.y - away);
    gl_Position = projectionMatrix * viewMatrix * vec4(at.x, level + height(at), at.y, 1.);
  }`

const FRAGMENT = /* glsl */`
  ${HEIGHT}
  uniform vec3 deep, body, lit, foam, glow;
  uniform vec4 feet[${FEET}];      // x, z, half width, half depth
  uniform vec4 look[${FEET}];      // foam strength, ring size, reflection length, 1 for round things
  varying vec2 at; varying float away;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float edge(float a, float x) { float w = fwidth(x) * .8 + 1e-5; return smoothstep(a - w, a + w, x); }

  void main() {
    float h = height(at), e = .015 + away * .012;
    vec2 slope = vec2(height(at + vec2(e, 0.)) - h, height(at + vec2(0., e)) - h) / e;
    float still = quiet(at.y);
    float grain = noise(at * vec2(1.1, 4.) + time * .15) - .5, far = smoothstep(7., 20., away);
    // light comes from behind and to the left, so the backs of the waves are the bright side
    float tone = (dot(slope, vec2(.35, 1.15)) * 2.2 + h * 3.) * (1. - .75 * far) + grain * .24 + .05 + far * .16;
    vec3 c = mix(deep, body, edge(-.19, tone));
    c = mix(c, lit, edge(.24, tone));
    c = mix(c, glow, edge(.60, tone) * .55 * (1. - far));

    // each letter leaves a wobbling red reflection in front of itself
    for (int i = 0; i < ${FEET}; i++) {
      vec4 f = feet[i]; float reach = look[i].z;
      if (reach <= 0.) continue;
      float down = (at.y - f.y - f.w) / reach;
      if (down < 0. || down > 1.) continue;
      float side = abs(at.x - f.x + .05 * sin(at.y * 26. - time * 2.) * (.4 + down)) - f.z * (1. - .25 * down);
      float broken = step(down * 1.05, noise(vec2(at.x * 3., at.y * 21. - time * .8)) + .35);
      c = mix(c, vec3(.36, .012, .035), (1. - edge(0., side)) * broken * .85 * look[i].x);
    }

    // foam along the crests: broken lines, drawn thicker far away so they survive
    float crest = tone + noise(at * vec2(3.2, 7.) - time * .2) * .5;
    float line = edge(.78, crest) * (1. - edge(.86 + away * .008, crest));
    float dash = edge(.55, noise(vec2(at.x * 1.6 + time * .1, at.y * 6.)));
    float white = line * dash;

    float wobble = noise(at * 9. + time * .4) - .5;
    for (int i = 0; i < ${FEET}; i++) {
      float s = look[i].x, size = look[i].y;
      if (s <= .01) continue;
      float core = .55 * (1. - look[i].w);
      vec2 q = abs(at - feet[i].xy) - feet[i].zw * core;
      float d = (length(max(q, 0.)) + min(max(q.x, q.y), 0.) - min(feet[i].z, feet[i].w) * (1. - core)) / size + wobble * .055;
      white = max(white, 1. - edge(.05 * s, d));
      float out1 = .13 + .035 * sin(time * 1.1 + float(i));
      white = max(white, (1. - edge(.011 * s, abs(d - out1))) * edge(.36, noise(at * 5. / size + float(i) * 7.)));
      float out2 = .25 + .05 * sin(time * .8 + float(i) * 2.);
      white = max(white, (1. - edge(.007 * s, abs(d - out2))) * edge(.58, noise(at * 4. / size - float(i) * 3.)));
    }
    for (int i = 0; i < ${RIPPLES}; i++) {
      vec4 r = ripples[i];
      if (r.w <= 0.) continue;
      float d = abs(distance(at, r.xy) - r.z * ${num(RIPPLE_SPEED)} + wobble * .03);
      white = max(white, (1. - edge(.012 * r.w * exp(-r.z), d)) * edge(.3, noise(at * 6.)));
    }
    c = mix(c, foam, white * smoothstep(.1, .75, still));
    c = mix(deep * .82, c, smoothstep(.1, .9, still));
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`

function grid() {
  const g = new THREE.PlaneGeometry(2, 1, COLUMNS, ROWS)
  return g.translate(0, 0.5, 0)
}

export function createWater() {
  const colour = (hex) => ({ value: new THREE.Color(hex) })
  const vectors = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)) })
  const uniforms = {
    time: { value: 0 }, level: { value: 0 }, calmFrom: { value: 1 }, calmTo: { value: 2 }, spread: { value: 1 }, nearest: { value: 1 },
    eye: { value: new THREE.Vector2() }, ripples: vectors(RIPPLES), feet: vectors(FEET), look: vectors(FEET),
    deep: colour('#2A1510'), body: colour('#4A2212'), lit: colour('#7B4322'), glow: colour('#C98A3B'), foam: colour('#FFF1DC'),
  }
  const mesh = new THREE.Mesh(grid(), new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }))
  mesh.frustumCulled = false
  const ripples = uniforms.ripples.value
  let next = 0

  /** Height of the surface over (x, z), measured from the sea's own level. Must match height() in the shader. */
  function heightAt(x, z) {
    const time = uniforms.time.value
    const far = THREE.MathUtils.clamp(-z, 0, 30)
    let h = WAVES.reduce((sum, [kx, kz, s, a]) => sum + a * (Math.exp(Math.sin(x * kx + z * kz + time * s) - 1) - 0.43), 0) * (1 + far * 0.03)
    h += far * 0.011 * Math.sin(x * SWELL[0] + z * SWELL[1] + time * SWELL[2])
    for (const r of ripples) if (r.w > 0) h += r.w * 0.05 * Math.exp(-((Math.hypot(x - r.x, z - r.y) - r.z * RIPPLE_SPEED) ** 2) * 60) * Math.exp(-r.z * 1.3)
    return h * (1 - 0.9 * THREE.MathUtils.smoothstep(z, uniforms.calmFrom.value, uniforms.calmTo.value))
  }

  /** Starts a ring spreading from (x, z). */
  function stir(x, z, strength) {
    ripples[next].set(x, z, 0, strength)
    next = (next + 1) % RIPPLES
  }
  function update(time, dt) {
    uniforms.time.value = time
    for (const r of ripples) {
      if (r.w > 0) r.z += dt
      if (r.z > RIPPLE_LIFE) r.w = 0
    }
  }
  return { mesh, uniforms, heightAt, stir, update }
}

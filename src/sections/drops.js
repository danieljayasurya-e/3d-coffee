import * as THREE from 'three'

const vertex = `
  varying vec3 vN;
  void main() {
    vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    vN = mat3(modelViewMatrix) * mat3(instanceMatrix) * normal;
    gl_Position = projectionMatrix * seen;
  }`

// drawn the way an animator draws water: thin body, bright rim, light pooling opposite one hard highlight
const fragment = `
  uniform vec3 tint;
  uniform float body;
  varying vec3 vN;
  void main() {
    vec3 n = normalize(vN);
    float rim = 1.0 - max(n.z, 0.0);
    float pool = smoothstep(0.15, 0.95, dot(n.xy, vec2(0.5, -0.8)));
    float soft = fwidth(n.x) + 0.01;
    float spot = 1.0 - smoothstep(0.2 - soft, 0.2 + soft, length((n.xy - vec2(-0.38, 0.5)) * vec2(1.0, 1.35)));
    float spark = 1.0 - smoothstep(0.08 - soft, 0.08 + soft, length(n.xy - vec2(-0.62, 0.12)));
    float white = max(spot, spark);
    vec3 colour = mix(tint * (1.0 - 0.45 * rim * (1.0 - pool)), vec3(1.0), max(white, pool * 0.45));
    gl_FragColor = vec4(colour, max(white, clamp(body + 0.55 * rim * rim + pool * 0.3, 0.0, 1.0)));
    #include <colorspace_fragment>
  }`

/** A set of round drops or bubbles. body is how solid the middle looks. */
export function createDrops(count, tint, body, detail = 20) {
  const material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, uniforms: { tint: { value: new THREE.Color(tint) }, body: { value: body } } })
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, detail, detail * 0.7 | 0), material, count)
  drops.frustumCulled = false
  return drops
}

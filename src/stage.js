import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const MAX_RATIO = 1.75
const SLOW_FRAME = 1 / 45

/** The one renderer the whole page shares. Throws if WebGL is unavailable. */
export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const scenes = []
  let environment = null
  function lightRoom() {
    const pmrem = new THREE.PMREMGenerator(renderer)
    environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    for (const scene of scenes) scene.environment = environment
  }
  function addScene(brightness) {
    const scene = new THREE.Scene()
    scene.environment = environment
    scene.environmentIntensity = brightness
    scenes.push(scene)
    return scene
  }
  lightRoom()
  const page = document.documentElement.classList
  canvas.addEventListener('webglcontextlost', () => page.add('no-3d'))
  canvas.addEventListener('webglcontextrestored', () => { lightRoom(); page.remove('no-3d') })
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40)

  let ratio = Math.min(devicePixelRatio, MAX_RATIO)
  let mean = 1 / 60
  let oddFrame = false
  let settling = 90           // frames ignored while shaders compile
  function resize() {
    renderer.setPixelRatio(ratio)
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    camera.aspect = canvas.clientWidth / canvas.clientHeight
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  resize()

  function render(scene, dt) {
    if (settling > 0) settling--
    else if (dt < 0.1) mean += (dt - mean) * 0.03      // a single long hitch says nothing about speed
    if (mean > SLOW_FRAME && ratio > 1) {      // trade sharpness for smoothness, never the reverse
      ratio = Math.max(1, ratio - 0.25)
      mean = 1 / 60
      resize()
    }
    oddFrame = !oddFrame
    renderer.shadowMap.needsUpdate = oddFrame          // shadows at half rate: nobody can tell, and they cost a third of the frame
    renderer.render(scene, camera)
  }
  /** Compiles every shader off the main thread, so the first frame doesn't freeze the page. */
  const warmUp = () => Promise.all(scenes.map((scene) => renderer.compileAsync(scene, camera)))
  return { canvas, camera, addScene, render, warmUp }
}

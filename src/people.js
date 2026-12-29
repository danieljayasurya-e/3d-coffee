import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'

const { damp, clamp } = THREE.MathUtils
const FORWARD = new THREE.Vector3(0, 0, -1)      // these models face -Z in their own space, left hand at -X
const UP = new THREE.Vector3(0, 1, 0)
const DOWN = new THREE.Vector3(0, -1, 0)
const FINGERS = ['Index', 'Middle', 'Ring', 'Little']
const SIDES = ['left', 'right']
const BLINK = 0.15

/** Rotation that carries one pair of directions onto another. */
function turnBetween(from1, from2, to1, to2) {
  const basis = (x, y) => {
    const z = new THREE.Vector3().crossVectors(x, y).normalize()
    return new THREE.Matrix4().makeBasis(x.clone().normalize(), new THREE.Vector3().crossVectors(z, x).normalize(), z)
  }
  return new THREE.Quaternion().setFromRotationMatrix(basis(to1, to2).multiply(basis(from1, from2).transpose()))
}

/** One of the cast. Set hands, sight and mood; update() turns them into a pose. */
export class Actor {
  constructor(vrm) {
    this.vrm = vrm
    this.root = new THREE.Group()
    this.root.add(vrm.scene)
    this.bone = (name) => vrm.humanoid.getNormalizedBoneNode(name)
    vrm.scene.traverse((o) => {
      if (!o.isMesh) return
      o.frustumCulled = false
      o.castShadow = true
    })
    this.eyes = new THREE.Object3D()
    vrm.lookAt.target = this.eyes
    this.hands = Object.fromEntries(SIDES.map((side) => {
      const out = side === 'left' ? -1 : 1
      const reach = new THREE.Vector3(out, 0, 0)
      const lower = this.bone(`${side}LowerArm`), wrist = this.bone(`${side}Hand`)
      return [side, { out, reach, hinge: new THREE.Vector3().crossVectors(reach, FORWARD), upperLength: lower.position.length(), lowerLength: wrist.position.length(), at: new THREE.Vector3(), fingers: new THREE.Vector3(), palm: new THREE.Vector3(), curl: 0.25 }]
    }))
    this.lean = new THREE.Vector3()                // bend forward, turn, tilt
    this.gaze = new THREE.Vector2()
    this.mood = { happy: 0, relaxed: 0.55, blink: 0 }
    this.nextBlink = 1 + Math.random() * 3
    this.phase = Math.random() * 6
    this.rest('left')
    this.rest('right')
  }

  /** World position to this figure's own space. */
  local(world) {
    this.root.updateWorldMatrix(true, true)
    return this.vrm.scene.worldToLocal(world.clone())
  }

  boneAt(name) {
    return this.vrm.scene.worldToLocal(this.bone(name).getWorldPosition(new THREE.Vector3()))
  }

  rest(side) {
    const hand = this.hands[side]
    hand.at.copy(this.boneAt(`${side}UpperArm`)).add(new THREE.Vector3(hand.out * 0.10, -0.455, -0.05))
    hand.fingers.set(hand.out * 0.06, -1, -0.12)
    hand.palm.set(-hand.out, 0, 0.25)
    hand.curl = 0.32
  }

  /** Palm on something, such as a shoulder. */
  touch(side, world, fingers, palm) {
    const hand = this.hands[side]
    hand.at.copy(this.local(world))
    hand.fingers.copy(fingers)
    hand.palm.copy(palm)
    hand.curl = 0.16
  }

  /** Both hands round a cup. offer = 0 holds it, 1 opens the palms underneath, ready to receive. */
  cradle(world, radius, offer = 0) {
    const cup = this.local(world)
    const ahead = new THREE.Vector3(cup.x, 0, cup.z).normalize()
    for (const side of SIDES) {
      const hand = this.hands[side]
      const aside = new THREE.Vector3().crossVectors(ahead, UP).multiplyScalar(hand.out)
      hand.at.copy(cup).addScaledVector(aside, radius + 0.026 + offer * 0.012).addScaledVector(ahead, -0.082 - offer * 0.075).addScaledVector(UP, -0.034 - offer * 0.036)
      hand.fingers.copy(ahead).addScaledVector(aside, -0.18 + offer * 0.05).addScaledVector(UP, 0.05 + offer * 0.10)
      hand.palm.copy(aside).multiplyScalar(-1 + offer * 0.45).addScaledVector(UP, offer * 0.95)
      hand.curl = 0.52 - offer * 0.24
    }
  }

  /** Lets both hands sink back to the sides: 0 keeps the pose, 1 is fully at rest. */
  relax(amount) {
    for (const side of SIDES) {
      const hand = this.hands[side]
      const { at, fingers, palm, curl } = { at: hand.at.clone(), fingers: hand.fingers.clone(), palm: hand.palm.clone(), curl: hand.curl }
      this.rest(side)
      hand.at.lerpVectors(at, hand.at, amount)
      hand.fingers.lerpVectors(fingers.normalize(), hand.fingers, amount)
      hand.palm.lerpVectors(palm.normalize(), hand.palm, amount)
      hand.curl += (curl - hand.curl) * (1 - amount)
    }
  }

  stand(x, z, turn, scale = 1) {
    this.root.position.set(x, 0, z)
    this.root.rotation.set(0, turn, 0)
    this.root.scale.setScalar(scale)
  }

  lookAt(world, dt) {
    this.eyes.position.copy(world)
    this.eyes.updateMatrixWorld()
    const to = this.local(world).sub(this.boneAt('head'))
    to.y -= 0.06                                   // eyes sit above the head joint
    this.gaze.x = damp(this.gaze.x, clamp(Math.atan2(-to.x, -to.z), -1, 1), 4, dt)
    this.gaze.y = damp(this.gaze.y, clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.5, 0.4), 4, dt)
  }

  #arm(side) {
    const hand = this.hands[side]
    const upper = this.bone(`${side}UpperArm`), lower = this.bone(`${side}LowerArm`), wrist = this.bone(`${side}Hand`)
    const space = this.vrm.scene.getWorldQuaternion(new THREE.Quaternion()).invert()
    const chest = space.multiply(upper.parent.getWorldQuaternion(new THREE.Quaternion()))
    const shoulder = this.boneAt(`${side}UpperArm`)
    const to = hand.at.clone().sub(shoulder)
    const { upperLength: a, lowerLength: b } = hand
    const reach = clamp(to.length(), 0.08, (a + b) * 0.995)
    to.normalize()
    const along = (a * a - b * b + reach * reach) / (2 * reach)
    const pole = new THREE.Vector3(hand.out * 0.42, -1, 0.42)
    pole.addScaledVector(to, -pole.dot(to)).normalize()
    const elbow = to.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
    const fore = to.clone().multiplyScalar(reach).sub(elbow)
    const hinge = new THREE.Vector3().crossVectors(elbow, fore)
    const upperTurn = turnBetween(lower.position, hand.hinge, elbow, hinge)
    const palmTurn = turnBetween(hand.reach, DOWN, hand.fingers, hand.palm)
    // the forearm shares half of the wrist's twist, as real ones do
    const foreTurn = turnBetween(wrist.position, hand.hinge, fore, hinge)
    const twist = foreTurn.clone().invert().multiply(palmTurn)
    const axis = wrist.position.clone().normalize()
    const amount = axis.dot(twist)
    const half = new THREE.Quaternion(axis.x * amount, axis.y * amount, axis.z * amount, twist.w).normalize().slerp(new THREE.Quaternion(), 0.5)
    foreTurn.multiply(half)
    upper.quaternion.copy(chest.invert().multiply(upperTurn))
    lower.quaternion.copy(upperTurn.clone().invert().multiply(foreTurn))
    wrist.quaternion.copy(foreTurn.clone().invert().multiply(palmTurn))
    for (const [i, finger] of FINGERS.entries()) {
      const bend = -hand.out * hand.curl * (1 + i * 0.10)
      this.bone(`${side}${finger}Proximal`)?.rotation.set(0, hand.out * (i - 1.2) * -0.05, bend * 0.8)
      this.bone(`${side}${finger}Intermediate`)?.rotation.set(0, 0, bend * 1.25)
      this.bone(`${side}${finger}Distal`)?.rotation.set(0, 0, bend * 0.8)
    }
    const close = -hand.out * hand.curl                // thumb folds in beside the fingers
    this.bone(`${side}ThumbMetacarpal`)?.rotation.set(-hand.curl * 0.35, close * 0.75, close * 0.35)
    this.bone(`${side}ThumbProximal`)?.rotation.set(0, close * 0.6, 0)
  }

  update(time, dt) {
    const breath = Math.sin(time * 1.4 + this.phase)
    const sway = Math.sin(time * 0.55 + this.phase)
    const { x: bend, y: turn, z: tilt } = this.lean
    this.bone('hips').rotation.set(0, turn * 0.3, tilt * 0.4 + sway * 0.008)
    this.bone('spine').rotation.set(-bend * 0.5, turn * 0.35, -tilt * 0.2 - sway * 0.006)
    this.bone('chest').rotation.set(-bend * 0.5 + breath * 0.008, turn * 0.35, tilt * 0.5)
    for (const [side, out] of [['left', -1], ['right', 1]]) {
      this.bone(`${side}Shoulder`).rotation.set(0, 0, out * (0.02 + breath * 0.010))
      this.bone(`${side}UpperLeg`).rotation.set(0, 0, out * 0.035 - tilt * 0.4)
    }
    const yaw = this.gaze.x - turn, pitch = this.gaze.y + bend
    this.bone('neck').rotation.set(pitch * 0.3, yaw * 0.32, tilt * 0.4, 'YXZ')
    this.bone('head').rotation.set(pitch * 0.35 + breath * 0.006, yaw * 0.38, tilt * 0.7 + sway * 0.012, 'YXZ')
    this.vrm.scene.updateWorldMatrix(true, true)
    for (const side of SIDES) this.#arm(side)

    this.nextBlink -= dt
    if (this.nextBlink < -BLINK) this.nextBlink = 1.4 + Math.random() * 3.4
    const { expressionManager: face } = this.vrm
    const { happy, relaxed, blink } = this.mood
    face.setValue('happy', happy)
    face.setValue('relaxed', relaxed)
    face.setValue('blink', happy > 0.4 ? 0 : Math.max(blink, this.nextBlink < 0 ? Math.sin((-this.nextBlink / BLINK) * Math.PI) : 0))
    this.vrm.update(dt)
  }
}

export async function loadPeople() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register((parser) => new VRMLoaderPlugin(parser))
  const cast = await Promise.all(['her', 'him', 'barista'].map(async (name) => {
    const { vrm } = (await loader.loadAsync(`/models/${name}.vrm`)).userData
    VRMUtils.rotateVRM0(vrm)
    return [name, new Actor(vrm)]
  }))
  return Object.fromEntries(cast)
}

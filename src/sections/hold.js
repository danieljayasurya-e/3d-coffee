import * as THREE from 'three'
import { CUP_R, v } from '../props.js'

const ACROSS = v(1, 0, 0)
const MIDDLE = 0.045                    // the height on a cup where fingers close round it
const LIPS = v(0, -0.008, -0.104)       // seen from the head bone, which faces -z

export const lips = (actor) => actor.bone('head').localToWorld(LIPS.clone())

/** Puts both hands round a cup, wherever it is. pitch swings the wrists down below it, open is the cradle's offer. */
export function grip(actor, cup, { pitch = 0, open = 0 } = {}) {
  cup.updateMatrixWorld(true)
  const middle = cup.localToWorld(v(0, MIDDLE, 0))
  actor.cradle(middle, CUP_R * cup.scale.x, open)
  const centre = actor.local(middle)
  for (const hand of Object.values(actor.hands)) {
    hand.at.sub(centre).applyAxisAngle(ACROSS, pitch).add(centre)
    hand.fingers.applyAxisAngle(ACROSS, pitch)
    hand.palm.applyAxisAngle(ACROSS, pitch)
  }
}

const RIM = v(0, 0.089, -0.064)         // the edge nearest the drinker
/** Tips a cup toward the drinker and puts its near rim at a point. */
export function bring(cup, rim, turn, tilt, handle) {
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, turn, 0, 'YXZ'))
  cup.position.copy(rim).sub(RIM.clone().multiplyScalar(cup.scale.x).applyQuaternion(lean))
  cup.quaternion.copy(lean).multiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, handle))
}

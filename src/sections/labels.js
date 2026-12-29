import { v } from '../props.js'

/** Keeps the farm buttons standing on their summits. */
export function createLabels({ camera, canvas }, group, mountains) {
  const buttons = mountains.peaks.map(({ farm }) => document.querySelector(`.peaks button[data-farm=${farm}]`))
  const pin = document.querySelector('#farm .pin')
  const spot = v(0, 0, 0)
  function update() {
    if (!mountains.group.visible) return
    const { top } = pin.getBoundingClientRect()            // the buttons ride inside the pin, which scrolls in and out
    group.updateMatrixWorld()
    buttons.forEach((button, k) => {
      mountains.summit(k, spot).applyMatrix4(group.matrixWorld).project(camera)
      button.style.transform = `translate(${((spot.x + 1) / 2) * canvas.clientWidth}px, ${((1 - spot.y) / 2) * canvas.clientHeight - top}px)`
    })
  }
  return { update }
}

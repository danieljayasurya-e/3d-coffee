import { FARMS } from './farms.js'
import { live } from './live.js'

const dialog = document.querySelector('#order')
const form = dialog.querySelector('form'), thanks = dialog.querySelector('.thanks')
const { bag, count, who } = form.elements

bag.append(...Object.entries(FARMS).map(([id, { name, roast }]) => new Option(`${name}, ${roast.toLowerCase()} roast`, id)))

function total() {
  const sum = count.validity.valid ? count.valueAsNumber * FARMS[bag.value].price : 0
  form.querySelector('.total').textContent = sum ? `Total €${sum}` : 'Choose 1 to 12 bags'
}

document.querySelector('#order-open').addEventListener('click', () => {
  bag.value = live.bag
  form.hidden = false
  thanks.hidden = true
  total()
  dialog.showModal()
})
form.addEventListener('input', total)
form.querySelector('.plain').addEventListener('click', () => dialog.close())
form.addEventListener('submit', (e) => {
  e.preventDefault()
  thanks.querySelector('h2').textContent = `Thanks, ${who.value.trim() || 'friend'}!`
  form.hidden = true
  thanks.hidden = false
  thanks.querySelector('button').focus()
})
thanks.querySelector('button').addEventListener('click', () => dialog.close())

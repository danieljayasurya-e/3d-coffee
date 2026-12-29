// Page controls. They work with or without the 3D, which only watches `live` and `recipe`.
import './order.js'
import { FARMS, bagFor } from './farms.js'
import { live } from './live.js'
import { choose, finish, millilitres, onChoice, pourName, recipe, roastName } from './recipe.js'

const POUR_SECONDS = 4.5
const TASTES = {
  Light: 'Light roast. Bright and juicy, like lemon and flowers.',
  Medium: 'Medium roast. Round and sweet, like caramel and apple.',
  Dark: 'Dark roast. Deep and smoky, like chocolate and walnut.',
}
const $ = (selector) => document.querySelector(selector)

function setUpRoast() {
  const heat = $('#heat'), taste = $('#taste')
  taste.textContent = 'Slide the bean to choose your roast.'
  heat.addEventListener('input', () => {
    choose('roast', heat.value / 100)
    const name = roastName(recipe.roast)
    heat.setAttribute('aria-valuetext', `${name} roast`)
    if (taste.textContent !== TASTES[name]) taste.textContent = TASTES[name]
  })
}

function setUpPour() {
  const button = $('#pour'), result = $('#poured')
  let last = 0
  let pressed = false           // a real press happened, so the click that follows it is not a second request
  result.textContent = 'Press and hold.'

  function flow(now) {
    if (!live.pouring) return
    live.water = Math.min(1, live.water + (now - last) / 1000 / POUR_SECONDS)
    last = now
    button.style.setProperty('--water', live.water)
    result.textContent = `${millilitres(live.water)} ml`
    if (live.water === 1) stop()
    else requestAnimationFrame(flow)
  }
  function start() {
    if (live.pouring) return
    if (live.water === 1) live.water = 0
    live.pouring = true
    last = performance.now()
    result.setAttribute('aria-live', 'off')      // the running count would be read out nonstop
    requestAnimationFrame(flow)
  }
  function stop() {
    if (!live.pouring) return
    live.pouring = false
    choose('water', live.water)
    result.setAttribute('aria-live', 'polite')
    result.textContent = `${millilitres(live.water)} ml. ${pourName(live.water)}.`
    button.firstElementChild.textContent = live.water === 1 ? 'Again' : 'More'
  }
  const isPress = (e) => e.key === ' ' || e.key === 'Enter'
  button.addEventListener('pointerdown', (e) => { if (e.button === 0) { pressed = true; button.setPointerCapture(e.pointerId); start() } })
  for (const type of ['pointerup', 'pointercancel', 'blur']) button.addEventListener(type, stop)
  button.addEventListener('keydown', (e) => { if (isPress(e)) { e.preventDefault(); pressed = true; start() } })
  button.addEventListener('keyup', (e) => { if (isPress(e)) { e.preventDefault(); stop(); pressed = false } })
  button.addEventListener('contextmenu', (e) => e.preventDefault())
  button.addEventListener('click', () => {       // screen readers click without holding: one click starts, the next stops
    if (!pressed) (live.pouring ? stop : start)()
    pressed = false
  })
}

function setUpFarms() {
  const card = $('#postcard'), peaks = [...document.querySelectorAll('[data-farm]')]
  function show(id) {
    live.farm = id
    card.hidden = !id
    for (const peak of peaks) peak.setAttribute('aria-expanded', peak.dataset.farm === id)
    if (!id) return
    const farm = FARMS[id]
    Object.assign(card.querySelector('img'), { src: `/photos/${id}.webp`, alt: farm.alt })
    card.querySelector('strong').textContent = farm.place
    card.querySelector('span').textContent = `Grown at about ${farm.height}. Tastes of ${farm.taste.toLowerCase()}.`
  }
  function close() {
    const from = peaks.find((peak) => peak.dataset.farm === live.farm)
    show(null)
    from?.focus({ preventScroll: true })
  }
  for (const peak of peaks) peak.addEventListener('click', () => show(live.farm === peak.dataset.farm ? null : peak.dataset.farm))
  card.querySelector('.shut').addEventListener('click', close)
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && live.farm) close() })
}

function setUpShop() {
  const bags = [...document.querySelectorAll('[data-bag]')], offer = $('.offer')
  let picked = false            // once they pick a bag themselves, their roast stops choosing for them
  function show(id) {
    live.bag = id
    const { name, roast, taste, price } = FARMS[id]
    offer.firstElementChild.textContent = `${name}, €${price}`
    offer.lastElementChild.textContent = `${roast} roast. ${taste}.`
    for (const bag of bags) bag.setAttribute('aria-pressed', bag.dataset.bag === id)
  }
  for (const bag of bags) bag.addEventListener('click', () => { picked = true; show(bag.dataset.bag) })
  onChoice(({ roast }) => { if (!picked && roast !== null) show(bagFor(roast)) })
  show(live.bag)
}

function describeCup() {
  const { roast, water } = finish(recipe)
  const cup = `${roastName(roast)} roast, ${pourName(water).toLowerCase()}, with ${recipe.art ? 'your own' : 'a heart of'} milk on top.`
  $('#verdict').textContent = `${cup} You made that.`
  $('#last-cup').textContent = `Your last one: ${cup.toLowerCase()}`
}

setUpRoast()
setUpPour()
setUpFarms()
setUpShop()
describeCup()
onChoice(describeCup)

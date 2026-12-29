import { expect, test } from '@playwright/test'

const phone = (info) => info.project.name === 'phone'
const scrollTop = (page) => page.evaluate(() => scrollY)

test.beforeEach(async ({ page }) => {
  page.problems = []
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && page.problems.push(m.text()))
  page.on('pageerror', (e) => page.problems.push(e.message))
})

test('scrolls through the whole story and back without errors', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Made for you two.')
  await page.waitForTimeout(1500)
  const ids = ['fruit', 'farm', 'roast', 'brew', 'milk', 'sip', 'shop']
  for (const id of [...ids, ...ids.toReversed()]) {
    await page.evaluate((s) => { const el = document.getElementById(s); scrollTo(0, el.offsetTop + innerHeight * 0.4) }, id)
    await expect(page.locator(`#${id} .copy`)).toHaveCSS('opacity', '1')
  }
  expect(await page.evaluate(() => document.documentElement.classList.contains('no-3d'))).toBe(false)
  expect(page.problems).toEqual([])
})

test('nav links travel to their section and mark it', async ({ page }, info) => {
  await page.goto('/')
  if (phone(info)) {
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Brew' }).click()
    await expect(page.locator('#menu')).toBeHidden()
  } else {
    await page.getByRole('link', { name: 'Brew' }).click()
    await expect(page.locator('#top nav a[href="#brew"]')).toHaveAttribute('aria-current', 'true')
  }
  const target = await page.evaluate(() => document.querySelector('#brew').offsetTop)
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(target - 3)
  await expect(page.locator('#brew h2')).toBeFocused()
})

test('cup panel opens and closes from the keyboard', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Your cup' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#recipe')).toBeVisible()
  await expect(page.locator('#recipe dd').first()).toHaveText('Not chosen yet')
  await page.keyboard.press('Escape')
  await expect(page.locator('#recipe')).toBeHidden()
})

test('reduced motion jumps instead of gliding', async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ baseURL, reducedMotion: 'reduce', viewport: { width: 1200, height: 800 } })).newPage()
  await page.goto('/')
  await page.getByRole('link', { name: 'Milk' }).click()
  await page.waitForTimeout(150)
  expect(await scrollTop(page)).toBeGreaterThan(await page.evaluate(() => document.querySelector('#milk').offsetTop - 3))
})

test('without WebGL the page still reads and shows the still picture', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : real.call(this, type, ...rest) }
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/no-3d/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect((await page.request.get('/still.webp')).headers()['content-type']).toBe('image/webp')
})

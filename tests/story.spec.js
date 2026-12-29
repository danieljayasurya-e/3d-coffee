import { expect, test } from '@playwright/test'

const goTo = (page, id, p = 0.3) => page.evaluate(([s, at]) => { const el = document.getElementById(s); scrollTo(0, el.offsetTop + at * (el.offsetHeight - innerHeight)) }, [id, p])

test.beforeEach(async ({ page }) => {
  page.problems = []
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && page.problems.push(m.text()))
  page.on('pageerror', (e) => page.problems.push(e.message))
  await page.goto('/')
  await page.waitForSelector('#stage.ready', { state: 'attached' })
})
test.afterEach(({ page }) => expect(page.problems).toEqual([]))

test('the roast chosen on the slider follows the visitor to the shop', async ({ page }) => {
  await goTo(page, 'roast')
  await page.getByRole('slider', { name: 'Roast' }).focus()
  await page.keyboard.press('End')
  await expect(page.locator('#taste')).toContainText('Dark roast')
  await expect(page.locator('#recipe dd').first()).toHaveText('Dark')
  await goTo(page, 'shop')
  await expect(page.locator('.offer strong')).toContainText('Jilotepeque')
})

test('holding the button pours, letting go stops', async ({ page }) => {
  await goTo(page, 'brew')
  const pour = page.locator('#pour')
  await expect(pour).toBeInViewport()
  await pour.focus()
  await page.keyboard.down('Space')
  await page.waitForTimeout(700)
  await page.keyboard.up('Space')
  const said = await page.locator('#poured').textContent()
  expect(said).toMatch(/\d+ ml\. /)
  await page.waitForTimeout(300)
  expect(await page.locator('#poured').textContent()).toBe(said)
})

test('a peak opens its postcard and Escape closes it', async ({ page }) => {
  await goTo(page, 'farm')
  const peak = page.getByRole('button', { name: 'Zege', exact: true })
  await peak.click()
  await expect(page.locator('#postcard')).toContainText('Lake Tana')
  await expect.poll(() => page.locator('#postcard img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('#postcard')).toBeHidden()
  await expect(peak).toBeFocused()
})

test('drawing in the milk counts as their picture, starting over clears it', async ({ page }) => {
  await goTo(page, 'milk', 0.2)
  const milk = page.locator('#recipe dd').last()
  await expect(milk).toHaveText('Nothing drawn yet')
  await page.waitForTimeout(1500)
  const box = await page.locator('#milk .pad').boundingBox()
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 8 })
  await page.mouse.up()
  await expect(milk).toHaveText('Your drawing')
  await page.getByRole('button', { name: 'Start over' }).click()
  await expect(milk).toHaveText('Nothing drawn yet')
})

test('the picture can be saved', async ({ page }) => {
  await goTo(page, 'milk', 0.2)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save picture' }).click()
  expect((await download).suggestedFilename()).toBe('ripe-cup.png')
})

test('choosing a bag and ordering it ends in a clear demo message', async ({ page }) => {
  await goTo(page, 'shop')
  await page.waitForTimeout(1500)
  await page.locator('[data-bag=zege]').click()
  await expect(page.locator('.offer')).toContainText('Zege')
  await page.getByRole('button', { name: 'Order this bag' }).click()
  await page.getByLabel('How many').fill('2')
  await expect(page.locator('.total')).toHaveText('Total €32')
  await page.getByLabel('Name').fill('Sam')
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page.locator('.thanks')).toContainText('Thanks, Sam!')
  await expect(page.locator('.thanks')).toContainText('nothing was sent')
})

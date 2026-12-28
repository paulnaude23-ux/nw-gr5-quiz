import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect((await page.consoleMessages()).filter(m => m.type() === 'error')).toEqual([])
})

async function touch(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  return async (type: 'touchStart' | 'touchMove' | 'touchCancel' | 'touchEnd', dx = 0, dy = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchStart' || type === 'touchMove' ? [{ x: 164 + dx, y: 387 + dy }] : [],
    })
}

test('touch capture, max power, cancellation and one-tap controls', async ({ page }) => {
  await page.getByText('Play 9 Holes').tap()
  const send = await touch(page)
  await page.getByText('Wood').tap()
  await send('touchStart')
  await send('touchMove', 0, 300)
  await expect(page.locator('.meter')).toContainText('100% power')
  await send('touchCancel')
  await expect(page.locator('.meter')).toHaveCount(0)
  await send('touchStart')
  await send('touchMove', 100, 0)
  await send('touchMove', 1, 1)
  await send('touchEnd')
  await expect(page.locator('.hud b').nth(2)).toHaveText('0')
  expect(await page.evaluate(() => [scrollX, scrollY, visualViewport?.scale])).toEqual([0, 0, 1])
  await page.getByLabel('Mute', { exact: true }).tap()
  await page.reload()
  await expect(page.getByLabel('Unmute')).toBeVisible()
})

test('plays all nine via touchscreen, records the score and restores ghost paths', async ({ page }) => {
  // CSS-pixel drag offsets from the middle of the course, not the ball.
  const round = [
    [[-2, 128]], [[2, 159]], [[14, 93], [29, 65]],
    [[-22, 161], [18, 92]], [[3, 102]], [[0, 160], [-71, -13]],
    [[-13, 121], [-31, 64]], [[11, 165], [24, 154], [24, 83]], [[8, 120]],
  ]
  await page.getByText('Play 9 Holes').tap()
  const send = await touch(page)
  for (const [i, hole] of round.entries()) {
    await expect(page.locator('.hud b').first()).toHaveText(`${i + 1}/9`)
    for (const [dx, dy] of hole) {
      await send('touchStart')
      await send('touchMove', dx, dy)
      await expect(page.locator('.meter')).toBeVisible()
      await send('touchEnd')
      await page.waitForFunction(() => document.querySelector('header button:disabled') === null
        && document.querySelector('.meter') === null, undefined, { timeout: 7500 })
    }
    await expect(page.getByRole('dialog')).toContainText(`Hole ${i + 1} · ${hole.length} stroke`)
    await expect(page.locator('.confetti')).toBeAttached()
    await page.getByText(i === 8 ? 'Final scorecard' : 'Next hole').tap()
  }
  await expect(page.locator('tbody tr')).toHaveCount(9)
  await expect(page.locator('tfoot')).toContainText('15')
  await page.reload()
  await expect(page.locator('.records')).toContainText('Best: 15')
  await page.getByText('Play 9 Holes').tap()
  await page.getByLabel('Ghost replay').tap()
  await expect(page.getByRole('status')).toContainText('Best round')
  expect(await page.evaluate(() => JSON.parse(localStorage['pocket-links.v1']).round[7].paths.length)).toBe(3)
})

test('mouse release, daily clipboard and repeat-day persistence', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-28T12:00:00Z'))
  for (let play = 0; play < 2; play++) {
    await page.getByText('Daily Hole').click()
    await page.mouse.move(207, 329)
    await page.mouse.down()
    await page.mouse.move(204, 464, { steps: 10 })
    await expect(page.locator('.meter')).toContainText('Carry')
    await page.mouse.up()
    await expect(page.getByText('Hole-in-One!')).toBeVisible()
    await page.getByText('Share Result').click()
    await expect(page.getByText('Copied!')).toBeVisible()
    const result = await page.evaluate(() => navigator.clipboard.readText())
    expect(result).toMatch(/^⛳ Pocket Links · 2026-12-28\nPar 3 · 1 stroke · Hole-in-One!\n💨 \d m\/s .+\n🏌️$/)
    await page.reload()
    await expect(page.locator('.records')).toContainText('Streak: 1')
  }
})

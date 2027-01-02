import { expect, test, type Page } from '@playwright/test'
import { dailyHole, distance, holes, lie, type Hole, type Point } from '../golf/course.ts'
import { chipRange, heading, isWedge, range, simulate, suggest, type Chip, type Club } from '../golf/physics.ts'

test.beforeEach(async ({ page }) => {
  // Keep full-power scatter centred so planned shots repeat.
  await page.addInitScript(() => { Math.random = () => 0.5 })
  await page.goto('/')
})

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([])
  expect((await page.consoleMessages()).filter(m => m.type() === 'error')).toEqual([])
})

type Stroke = { club: Club; power: number; aim: number }

function plan(hole: Hole, start: Point): Stroke {
  const surface = lie(hole, start)
  const dist = distance(start)
  const club = suggest(surface, dist)
  const chip: Chip | null = isWedge(club) && dist <= chipRange ? 'Pitch' : null
  const reach = range(club, surface, start, chip)
  const target = Math.min(1, Math.max(0.08, dist / reach))
  const powers = club === 'Putter'
    ? Array.from({ length: 40 }, (_, i) => Math.min(1, Math.max(0.06, target * (0.8 + i * 0.015))))
    : [1, 0.96, 0.92, 0.88, target, Math.min(1, target + 0.08), Math.min(1, target + 0.14)]
  const aims = club === 'Putter' ? Array.from({ length: 41 }, (_, i) => (i - 20) * 0.012) : Array.from({ length: 17 }, (_, i) => (i - 8) * 0.03)
  let best: Stroke & { score: number } | null = null
  for (const power of powers) {
    for (const aim of aims) {
      const angle = heading(start, hole) + aim
      const shot = simulate(hole, start, club, { x: Math.sin(angle), y: -Math.cos(angle) }, power, { chip })
      const score = shot.sunk ? -1 : shot.penalty ? 999 : distance(shot.end)
      if (!best || score < best.score) best = { club, power, aim, score }
      if (shot.sunk) return { club, power, aim }
    }
  }
  return best!
}

async function fieldBox(page: Page) {
  const box = await page.locator('.field').boundingBox()
  if (!box) throw new Error('course canvas missing')
  return box
}

function swipeMax(box: { width: number; height: number }) {
  return Math.min(186, box.height * 0.21, box.width * 0.4)
}

function swipeFor(club: Club, power: number, aim: number, max: number) {
  const ratio = club === 'Putter' || isWedge(club) ? Math.sqrt(power) : power
  return { dx: aim / 0.7 * max, depth: Math.max(12, ratio * max + 4) }
}

async function chooseClub(page: Page, club: Club) {
  await page.getByRole('button', { name: new RegExp(`^${club},`) }).tap()
}

type Feel = { hold?: number; ms?: number; side?: number }
let clock = Date.now() / 1000

// Events carry their own timestamps so tempo and swipe speed repeat exactly.
async function gesture(page: Page, kind: 'touch' | 'mouse', club: Club, power: number, aim: number, strike = true, feel: Feel = {}) {
  const { hold = 250, ms = 80, side = 0 } = feel
  const button = page.getByRole('button', { name: new RegExp(`^${club},`) })
  if (kind === 'touch') await button.tap()
  else await button.click()
  const box = await fieldBox(page)
  const { dx, depth } = swipeFor(club, power, aim, swipeMax(box))
  const x = kind === 'touch' ? 164 : box.x + box.width / 2, y = kind === 'touch' ? 360 : box.y + box.height * 0.42
  const cdp = await page.context().newCDPSession(page)
  clock += 10
  if (kind === 'mouse') await page.evaluate(() => {
    const w = window as unknown as { stamp: number }
    for (const type of ['pointerdown', 'pointermove', 'pointerup'])
      addEventListener(type, e => Object.defineProperty(e, 'timeStamp', { value: w.stamp }), true)
  })
  const send = async (type: 'down' | 'move' | 'up', px: number, py: number, after = 0) => {
    clock += after / 1000
    const timestamp = clock
    if (kind === 'touch') return cdp.send('Input.dispatchTouchEvent', {
      type: type === 'down' ? 'touchStart' : type === 'move' ? 'touchMove' : 'touchEnd',
      touchPoints: type === 'up' ? [] : [{ x: px, y: py }], timestamp,
    })
    // Chromium ignores supplied mouse timestamps, so the page stamps them.
    await page.evaluate(t => { (window as unknown as { stamp: number }).stamp = t }, (timestamp % 100000) * 1000)
    return cdp.send('Input.dispatchMouseEvent', {
      type: type === 'down' ? 'mousePressed' : type === 'move' ? 'mouseMoved' : 'mouseReleased',
      x: px, y: py, button: 'left', buttons: type === 'up' ? 0 : 1, clickCount: 1, timestamp,
    })
  }
  await send('down', x, y)
  await send('move', x + dx, y + depth, 100)
  await expect(page.locator('.meter')).toBeVisible()
  if (!strike) {
    await send('up', x + dx, y + depth)
    return
  }
  const rise = Math.max(48, depth * 0.6), steps = 5
  for (let i = 1; i <= steps; i++) {
    await send('move', x + dx + side * i / steps, y + depth - rise * i / steps, (i === 1 ? hold : 0) + ms / steps)
  }
  await send('up', x + dx + side, y + depth - rise, 10)
  await cdp.detach()
}

const touchSwing = (page: Page, club: Club, power: number, aim: number, strike = true, feel?: Feel) =>
  gesture(page, 'touch', club, power, aim, strike, feel)
const mouseSwing = (page: Page, club: Club, power: number, aim: number) => gesture(page, 'mouse', club, power, aim)

async function waitForShot(page: Page) {
  await page.waitForFunction(() => document.querySelector('header button:disabled') === null
    && document.querySelector('.meter') === null, undefined, { timeout: 7500 })
}

test('club choice, swipe power, cancellation and one-tap controls', async ({ page }) => {
  await page.getByText('Play 9 Holes').tap()
  await expect(page.getByText('Choose a club')).toBeVisible()
  await page.locator('.field').tap()
  await expect(page.getByRole('status')).toContainText('Tap a club')
  await chooseClub(page, 'Driver')
  const box = await fieldBox(page)
  const max = swipeMax(box)
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchCancel' | 'touchEnd', dx = 0, dy = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchStart' || type === 'touchMove' ? [{ x: 164 + dx, y: 360 + dy }] : [],
    })
  await send('touchStart')
  await send('touchMove', 0, max + 20)
  await expect(page.locator('.meter')).toContainText('100%')
  await expect(page.locator('.meter')).toContainText('Max')
  await expect(page.locator('.meter')).toContainText('Swipe up')
  await send('touchCancel')
  await expect(page.locator('.meter')).toHaveCount(0)
  await send('touchStart')
  await send('touchMove', 0, 90)
  await send('touchEnd')
  await expect(page.locator('.hud b').nth(3)).toHaveText('0')
  expect(await page.evaluate(() => [scrollX, scrollY, visualViewport?.scale])).toEqual([0, 0, 1])
  await page.getByLabel('Mute', { exact: true }).tap()
  await page.reload()
  await expect(page.getByLabel('Unmute')).toBeVisible()
})

test('plays all nine via touchscreen, records the score and restores ghost paths', async ({ page }) => {
  test.setTimeout(360_000)
  await page.getByText('Play 9 Holes').tap()
  let total = 0
  for (const [i, hole] of holes.entries()) {
    await expect(page.locator('.hud b').first()).toHaveText(`${i + 1}/9`)
    let start = hole.tee
    let strokes = 0
    while (strokes < 12) {
      const next = plan(hole, start)
      const angle = heading(start, hole) + next.aim
      const chip = isWedge(next.club) && distance(start) <= chipRange ? 'Pitch' : null
      const shot = simulate(hole, start, next.club, { x: Math.sin(angle), y: -Math.cos(angle) }, next.power, { chip })
      await touchSwing(page, next.club, next.power, next.aim)
      strokes += shot.penalty ? 2 : 1
      await waitForShot(page)
      if (shot.sunk) break
      start = shot.end
    }
    total += strokes
    await expect(page.getByRole('dialog')).toContainText(`Hole ${i + 1} · ${strokes} stroke`)
    if (strokes < hole.par) await expect(page.locator('.confetti')).toBeAttached()
    await page.getByText(i === 8 ? 'Final scorecard' : 'Next hole').tap()
  }
  await expect(page.locator('tbody tr')).toHaveCount(9)
  await expect(page.locator('tfoot')).toContainText(String(total))
  await expect(page.locator('.tally')).toContainText('Pure strikes: 100%')
  await page.reload()
  await expect(page.locator('.records')).toContainText(`Best: ${total}`)
  await page.getByText('Play 9 Holes').tap()
  await page.getByLabel('Ghost replay').tap()
  await expect(page.getByRole('status')).toContainText('Best round')
  expect(await page.evaluate(() => JSON.parse(localStorage['pocket-links.v2']).round[7].paths.length)).toBeGreaterThan(0)
})

test('course map aims, a round resumes and 18 holes can be chosen', async ({ page }) => {
  await page.getByRole('button', { name: '18', exact: true }).tap()
  await page.getByText('Play 18 Holes').tap()
  await expect(page.locator('.hud b').first()).toHaveText('1/18')
  await page.getByLabel('Scorecard').tap()
  await expect(page.locator('tbody tr')).toHaveCount(18)
  await page.getByLabel('Close').tap()
  await chooseClub(page, '9 Iron')
  await page.getByLabel('Open course map').tap()
  const overview = page.getByRole('dialog', { name: 'Course map' })
  const box = (await overview.locator('canvas').boundingBox())!
  await page.touchscreen.tap(box.x + box.width * 0.45, box.y + box.height * 0.5)
  await expect(overview).toContainText(/\d+ m · /)
  await overview.getByText('Done').tap()
  await expect(overview).toHaveCount(0)
  await touchSwing(page, 'Driver', 0.6, 0)
  await waitForShot(page)
  const left = await page.locator('.hud b').nth(4).textContent()
  await page.reload()
  await page.getByText('Resume Hole 1').tap()
  await expect(page.locator('.hud b').nth(3)).toHaveText('1')
  await expect(page.locator('.hud b').nth(4)).toHaveText(left!)
  await page.getByLabel('Menu').tap()
  await page.getByText('Abandon round').tap()
  await expect(page.getByText('Resume Hole 1')).toHaveCount(0)
})

test('short-game toggle and green reading', async ({ page }) => {
  const resumeAt = async (x: number, y: number) => {
    await page.evaluate(([x, y]) => localStorage.setItem('pocket-links.progress', JSON.stringify({ kind: 'front', day: '', number: 0, round: [],
      shots: [{ club: 'Driver', frames: [{ x, y, z: 0 }], events: [], end: { x, y }, penalty: false, sunk: false }] })), [x, y])
    await page.reload()
    await page.getByText('Resume Hole 1').tap()
  }
  await resumeAt(0, 30)
  await expect(page.locator('.hud .firm b')).toHaveText(holes[0].firmness)
  await chooseClub(page, 'SW')
  await page.getByRole('button', { name: 'Bump & run' }).tap()
  await expect(page.getByRole('button', { name: 'Bump & run' })).toHaveAttribute('aria-pressed', 'true')
  await resumeAt(0, 4)
  await page.getByRole('button', { name: 'Read' }).tap()
  await touchSwing(page, 'Putter', 0.5, 0)
  await waitForShot(page)
})

test('Benoni Lake can be chosen and starts on its first hole', async ({ page }) => {
  await page.getByRole('button', { name: 'Benoni Lake' }).tap()
  await expect(page.getByRole('group', { name: 'Benoni Lake Club' })).toBeVisible()
  await page.getByText('Play 9 Holes').tap()
  await expect(page.locator('.hud b').first()).toHaveText('1/9')
  await page.getByLabel('Menu').tap()
  await expect(page.getByRole('dialog')).toContainText('Benoni Lake')
  await page.getByLabel('Close').tap()
  await page.getByLabel('Open course map').tap()
  await expect(page.getByRole('dialog', { name: 'Course map' })).toBeVisible()
  await page.getByLabel('Close course map').tap()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Benoni Lake' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByText('Resume Hole 1').tap()
  await expect(page.locator('.hud b').first()).toHaveText('1/9')
})

test('back nine starts on State Mines hole 10', async ({ page }) => {
  await page.getByRole('button', { name: 'Back 9' }).tap()
  await page.getByText('Play 9 Holes').tap()
  await expect(page.locator('.hud b').first()).toHaveText('10/18')
  await page.getByLabel('Scorecard').tap()
  await expect(page.locator('tbody tr').first()).toContainText('10')
})

test('mouse swing, daily clipboard and repeat-day persistence', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-28T12:00:00Z'))
  const daily = dailyHole('2026-12-28')
  for (let play = 0; play < 2; play++) {
    await page.getByText('Daily Hole').click()
    await mouseSwing(page, '4 Iron', 0.723, 0.031)
    await expect(page.getByText('Hole-in-One!')).toBeVisible()
    await page.getByText('Share Result').click()
    await expect(page.getByText('Copied!')).toBeVisible()
    const result = await page.evaluate(() => navigator.clipboard.readText())
    expect(result).toMatch(/^⛳ Pocket Links · 2026-12-28\nPar 3 · 1 stroke · Hole-in-One!\n💨 \d m\/s .+\n🏌️$/u)
    await page.reload()
    await expect(page.locator('.records')).toContainText('Streak: 1')
  }
  expect(daily.par).toBe(3)
})

test('keeps the HUD and club bar readable on phones', async ({ page }) => {
  await page.getByText('Play 9 Holes').click()
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 800 })
    const sizes = await page.evaluate(() => {
      const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
      const font = (s: string) => Math.min(...all(s).map(e => parseFloat(getComputedStyle(e).fontSize)))
      const box = (s: string) => all(s).map(e => e.getBoundingClientRect())
      const hud = document.querySelector('.hud')!
      return {
        viewport: innerWidth,
        hud: hud.getBoundingClientRect().width,
        overflow: hud.scrollWidth - hud.clientWidth,
        label: font('.hud small'),
        value: font('.hud b'),
        wind: font('.wind, .wind small'),
        hint: font('.hint'),
        club: font('.clubs button'),
        distance: font('.clubs small'),
        touch: Math.min(...box('header .circle, .side .circle, .wind').map(r => Math.min(r.width, r.height))),
        clubHeight: Math.min(...box('.clubs button').map(r => r.height)),
        clubWidths: new Set(box('.clubs button').map(r => Math.round(r.width))).size,
        bar: box('.clubs')[0].width,
      }
    })
    expect(sizes.viewport).toBe(width)
    expect(sizes.hud).toBeGreaterThan(width - 24)
    expect(sizes.bar).toBeGreaterThan(width - 24)
    expect(sizes.overflow).toBeLessThanOrEqual(0)
    expect(sizes.label).toBeGreaterThanOrEqual(11)
    expect(sizes.value).toBeGreaterThanOrEqual(20)
    expect(sizes.wind).toBeGreaterThanOrEqual(14)
    expect(sizes.hint).toBeGreaterThanOrEqual(14)
    expect(sizes.club).toBeGreaterThanOrEqual(16)
    expect(sizes.distance).toBeGreaterThanOrEqual(13)
    expect(sizes.touch).toBeGreaterThanOrEqual(44)
    expect(sizes.clubHeight).toBeGreaterThanOrEqual(64)
    expect(sizes.clubWidths).toBe(1)
  }
})

test('sizes the game for the phone when the browser uses a desktop-width viewport', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const page = await context.newPage()
  await page.route('/', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace(/<meta name="viewport"[^>]*>/, '') })
  })
  await page.goto('/')
  expect(await page.evaluate(() => innerWidth)).toBeGreaterThan(900)
  await page.getByText('Play 9 Holes').tap()
  const sizes = await page.evaluate(() => {
    const main = document.querySelector('main')!
    const hud = document.querySelector<HTMLElement>('.hud')!
    return { main: main.clientWidth, hud: hud.offsetWidth, shown: hud.getBoundingClientRect().width / innerWidth }
  })
  expect(Math.abs(sizes.main - 390)).toBeLessThanOrEqual(1)
  expect(sizes.hud).toBeGreaterThan(366)
  expect(sizes.shown).toBeGreaterThan(0.94)
  await chooseClub(page, 'Driver')
  const box = await fieldBox(page)
  const cdp = await context.newCDPSession(page)
  const x = box.width / 2, y = box.height * 0.45
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + box.width * 0.2 }] })
  await expect(page.locator('.meter')).toContainText(/^[45]\d%/)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.getByLabel('Menu').tap()
  const dialog = await page.locator('dialog').boundingBox()
  expect(dialog!.width / box.width).toBeGreaterThan(0.85)
  await context.close()
})

test('range mode rates each swing and keeps a running pure percentage', async ({ page }) => {
  await page.getByRole('button', { name: 'Range' }).tap()
  const hud = page.locator('.hud b')
  await expect(hud.first()).toHaveText('Range')
  await touchSwing(page, 'SW', 0.6, 0)
  await expect(page.locator('.strike b')).toHaveText('Pure')
  await expect(page.locator('.strike svg')).toHaveAttribute('aria-label', /centre/)
  await expect(page.locator('.strike')).toHaveCount(0, { timeout: 3000 })
  await waitForShot(page)
  await expect(hud.nth(1)).toHaveText('1')
  await expect(hud.nth(2)).toHaveText('100%')
  await expect(hud.nth(3)).toHaveText(/\d+ m/)
  await expect(page.getByRole('button', { name: /^SW,/ })).toHaveAttribute('aria-pressed', 'true')
  await touchSwing(page, 'SW', 0.6, 0, true, { ms: 1500 })
  await expect(page.locator('.strike b')).toHaveText('Fat')
  await waitForShot(page)
  await expect(hud.nth(2)).toHaveText('50%')
  await touchSwing(page, '7 Iron', 0.6, 0, true, { side: 50 })
  await expect(page.locator('.strike b')).toHaveText('Slice')
  await expect(page.locator('.strike svg')).toHaveAttribute('aria-label', /toe/)
  await waitForShot(page)
  await page.getByLabel('Menu').tap()
  await page.getByText('Reset range').tap()
  await expect(hud.nth(1)).toHaveText('0')
  await page.getByLabel('Menu').tap()
  await page.getByText('Home').tap()
  await expect(page.getByText('Play 9 Holes')).toBeVisible()
})

test('flyover previews the hole and the swing', async ({ page }) => {
  await page.getByText('Play 9 Holes').tap()
  await page.getByLabel('Flyover').tap()
  await page.getByRole('button', { name: 'Hole', exact: true }).tap()
  await expect(page.getByText('Tap to skip flyover')).toBeVisible()
  await page.locator('.field').tap()
  await expect(page.getByText('Tap to skip flyover')).toHaveCount(0)
  await page.getByRole('button', { name: /^Driver,/ }).tap()
  await page.getByLabel('Flyover').tap()
  await page.getByRole('button', { name: 'Swing', exact: true }).tap()
  await expect(page.getByText('Tap to skip flyover')).toBeVisible()
  await expect(page.getByText('Tap to skip flyover')).toHaveCount(0, { timeout: 9000 })
  await expect(page.locator('.hud b').nth(3)).toHaveText('0')
})

test('the scorecard tracks pure strikes and the range keeps a saved round', async ({ page }) => {
  await page.getByText('Play 9 Holes').tap()
  await touchSwing(page, 'Driver', 0.6, 0)
  await waitForShot(page)
  await page.getByLabel('Scorecard').tap()
  await expect(page.locator('.tally')).toHaveText('Pure strikes: 100% (1 of 1)')
  await page.getByLabel('Close').tap()
  await page.getByLabel('Menu').tap()
  await page.getByRole('button', { name: 'Range' }).tap()
  await expect(page.locator('.hud b').first()).toHaveText('Range')
  await page.getByLabel('Menu').tap()
  await page.getByText('Back to round').tap()
  await expect(page.locator('.hud b').nth(3)).toHaveText('1')
  await page.getByLabel('Scorecard').tap()
  await expect(page.locator('.tally')).toHaveText('Pure strikes: 100% (1 of 1)')
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, lie, rangeHole } from '../golf/course.ts'
import { simulate, type Club } from '../golf/physics.ts'
import { percent, replay, tally } from '../golf/records.ts'
import { assess, gesture, read, targetSpeed, track, type Reading } from '../golf/skill.ts'

const good: Reading = { hold: 250, speed: 6, jerk: 0.1, angle: 0 }
const hit = (r: Partial<Reading>, club: Club = '7 Iron', power = 0.8) => assess(club, power, { ...good, ...r })

test('tempo rewards a short pause and punishes rushing or waiting', () => {
  for (const hold of [150, 250, 350]) {
    const s = hit({ hold })
    assert.equal(s.label, 'Pure')
    assert.deepEqual([s.curve, s.push, s.power, s.pure], [0, 0, 1, true])
  }
  const rushed = hit({ hold: 30 })
  assert.ok(rushed.push < 0 && rushed.curve < 0 && rushed.power < 1 && rushed.power > 0.95)
  assert.equal(hit({ hold: 30, angle: -15 }).label, 'Pulled hook')
  const late = hit({ hold: 1200 })
  assert.ok(late.power < 0.95 && late.curve === 0 && !late.pure)
})

test('swing path shapes the shot by direction, size and club', () => {
  assert.equal(hit({ angle: 10 }).label, 'Slight fade')
  assert.equal(hit({ angle: -15 }).label, 'Pure draw')
  assert.equal(hit({ angle: 30 }).label, 'Slice')
  assert.ok(hit({ angle: 20 }).curve > hit({ angle: 12 }).curve)
  const putt = hit({ angle: 20 }, 'Putter')
  assert.ok(putt.curve === 0 && putt.push > 0 && putt.label === 'Pushed')
  const drift = (club: Club) => simulate(rangeHole, rangeHole.tee, club, { x: 0, y: -1 }, 0.9, { curve: 0.8 }).end.x
  const [wood, iron, nine, wedge] = (['Driver', '7 Iron', '9 Iron', 'SW'] as Club[]).map(drift)
  assert.ok(wood > iron && iron > nine && nine > wedge && wedge > 0)
})

test('slow swipes are fat and jerky swipes are thin', () => {
  const fat = hit({ speed: 0.6 }), thin = hit({ jerk: 1.2 })
  assert.equal(fat.label, 'Fat')
  assert.equal(thin.label, 'Thin')
  assert.equal(fat.quality, 'poor')
  assert.ok(fat.face.y > 0 && thin.face.y < 0)
  assert.equal(hit({ speed: 1.3 }, 'Driver').contact, 'fat')
  assert.equal(hit({ speed: 1.3 }, 'SW').contact, 'clean')
  assert.ok(targetSpeed.Driver > targetSpeed.SW)
  const fly = (s: typeof fat) => {
    const shot = simulate(rangeHole, rangeHole.tee, '7 Iron', { x: 0, y: -1 }, 0.8 * s.power, s)
    const land = shot.frames[shot.events[0].index]
    return { carry: distance(land, rangeHole.tee), apex: Math.max(...shot.frames.map(f => f.z)), roll: distance(land, shot.end) }
  }
  const a = fly(hit({})), b = fly(fat), c = fly(thin)
  assert.ok(b.carry < a.carry * 0.9)
  assert.ok(c.apex < a.apex * 0.7 && c.roll > a.roll * 1.5)
})

test('above 90% power every error grows', () => {
  const both = (r: Partial<Reading>) => [hit(r, '7 Iron', 0.9), hit(r, '7 Iron', 1)]
  const [a, b] = both({ angle: 14 })
  assert.ok(b.curve > a.curve)
  for (const r of [{ hold: 80 }, { hold: 700 }, { speed: 1.4 }, { jerk: 0.9 }]) {
    const [lo, hi] = both(r)
    assert.ok(hi.power < lo.power, JSON.stringify(r))
  }
  assert.ok(hit({}, 'Driver', 1).pure)
})

test('a recorded gesture yields hold, speed, smoothness and angle', () => {
  const record = (hold: number, ms: number, side = 0, stall = false) => {
    const g = gesture(160, 0)
    for (let i = 1; i <= 10; i++) track(g, 0, i * 12, i * 20, false)
    for (let i = 1; i <= 12; i++) {
      const k = stall ? (i < 4 ? i * 0.1 : i < 10 ? 0.3 : 0.3 + (i - 9) * 0.23) : i / 12
      track(g, side * k, 120 - 70 * k, 200 + hold + i * ms / 12, true)
    }
    return read(g)
  }
  const clean = record(240, 90)
  assert.ok(Math.abs(clean.hold - 240) < 20)
  assert.ok(assess('7 Iron', 0.75, clean).pure)
  assert.equal(assess('7 Iron', 0.75, record(240, 600)).contact, 'fat')
  assert.equal(assess('7 Iron', 0.75, record(240, 160, 0, true)).contact, 'thin')
  assert.ok(assess('7 Iron', 0.75, record(240, 90, -20)).curve < 0)
  assert.ok(assess('7 Iron', 0.75, record(10, 90)).push < 0)
  // A small creep followed by a rest still counts as the pause at the top.
  const g = gesture(160, 0)
  track(g, 0, 120, 200, false)
  track(g, 0, 115, 220, true)
  for (let i = 1; i <= 6; i++) track(g, 0, 115 - i * 10, 440 + i * 14, true)
  assert.ok(read(g).hold > 200 && assess('7 Iron', 0.75, read(g)).pure)
})

test('pure strikes are tallied per round and the range has its markers', () => {
  const shot = simulate(rangeHole, rangeHole.tee, 'SW', { x: 0, y: -1 }, 0.5)
  const played = replay([{ ...shot, pure: true }, { ...shot, pure: false }])
  const sum = tally([{ ...shot, pure: true }, shot], [played, replay([shot])])
  assert.deepEqual(sum, { pure: 2, total: 3 })
  assert.equal(percent(sum), '67%')
  assert.equal(percent(tally([])), '–')
  assert.deepEqual(rangeHole.markers, [50, 100, 150, 200, 230])
  assert.equal(lie(rangeHole, rangeHole.tee), 'Tee')
  for (const m of rangeHole.markers!) assert.equal(lie(rangeHole, { x: 0, y: rangeHole.tee.y - m }), 'Fairway')
})

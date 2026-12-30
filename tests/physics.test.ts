import assert from 'node:assert/strict'
import test from 'node:test'
import { dailyHole, distance, lie, pin, practiceHole, stateMines, type Hole } from '../golf/course.ts'
import { clubs, heading, judge, puttRange, range, scatter, simulate, suggest, swing } from '../golf/physics.ts'
import { bestOf, complete, readRecords, replay, scoreName, shareResult, streak } from '../golf/records.ts'

const flat: Hole = { ...practiceHole, wind: pin, slope: pin, water: [], sand: [], trees: [], tee: { x: 0, y: 128 }, firmness: 'Medium' }
const up = { x: 0, y: -1 }
const right = { x: 1, y: 0 }

test('all State Mines tees and a year of repeatable UTC dailies have playable endpoints', () => {
  const days = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10))
  const daily = days.map(dailyHole)
  assert.deepEqual(dailyHole(days[24]), daily[24])
  assert.notDeepEqual(daily[0], daily[1])
  assert.equal(new Set(stateMines.map(h => h.name)).size, 18)
  assert.equal(stateMines.reduce((sum, h) => sum + h.par, 0), 72)
  for (const h of [...stateMines, ...daily]) {
    assert.equal(lie(h, h.tee), 'Tee')
    assert.equal(lie(h, pin), 'Green')
    assert.ok(distance(h.slope) > 0 && distance(h.slope) < 1.65)
    assert.ok([3, 4, 5].includes(h.par))
  }
})

test('swing uses downward travel for power, sideways aim, and an upswing to strike', () => {
  const tee = { x: 0, y: 128 }
  assert.equal(swing(null, 3, 6, 160, 'Iron', tee), null)
  const loaded = swing(null, 0, 164, 160, 'Wood', tee)!
  assert.equal(loaded.power, 1)
  assert.equal(loaded.strike, false)
  assert.ok(Math.abs(loaded.direction.x) < 1e-9 && loaded.direction.y === -1)
  assert.equal(swing(null, 0, 84, 160, 'Putter', tee)?.power, 0.25)
  assert.equal(swing(null, 0, 84, 160, 'Iron', tee)?.power, 0.5)
  const aimed = swing(null, 80, 84, 160, 'Iron', tee)!
  assert.ok(aimed.direction.x > 0.2)
  const held = swing(loaded, 0, 164, 160, 'Wood', tee)!
  assert.equal(held.strike, false)
  const struck = swing(loaded, 0, 110, 160, 'Wood', tee)!
  assert.equal(struck.strike, true)
  assert.equal(struck.power, 1)
  assert.ok(Math.abs(heading(tee)) < 1e-9)
  assert.equal(suggest('Rough', 140), 'Wood')
  assert.equal(suggest('Fairway', 130), 'Iron')
  assert.equal(suggest('Sand', 180), 'Wedge')
  assert.equal(suggest('Green', 12), 'Putter')
  assert.ok(range('Wedge', 'Sand') > range('Iron', 'Sand'))
})

test('flight clears water and sand; impact bounces and runs past initial carry', () => {
  const carry = 85
  const h: Hole = { ...flat, water: [[0, 103, 20, 8, 0]], sand: [[0, 68, 20, 8, 0]] }
  const shot = simulate(h, h.tee, 'Iron', up, carry / clubs.Iron.range)
  assert.equal(shot.penalty, false)
  for (const surface of ['Water', 'Sand']) {
    assert.ok(shot.frames.some(f => lie(h, f) === surface && f.z > 2))
  }
  const impact = shot.events[0].index
  assert.equal(shot.events[0].type, 'bounce')
  assert.ok(Math.abs(h.tee.y - shot.frames[impact].y - carry) < 0.5)
  assert.ok(shot.frames[impact + 2].z > 0)
  assert.ok(shot.end.y < h.tee.y - carry - 1)
  assert.equal(shot.frames.at(-1)?.z, 0)
  const bunker = simulate(h, h.tee, 'Wedge', up, 60 / clubs.Wedge.range)
  assert.equal(bunker.events[0].type, 'sand')
  assert.equal(lie(h, bunker.end), 'Sand')
})

test('water drops on the bank and OB replays the shot, each costing one extra stroke', () => {
  const lake: Hole = { ...flat, water: [[0, 90, 30, 10, 0]] }
  const splash = simulate(lake, flat.tee, 'Wedge', up, 38 / clubs.Wedge.range)
  assert.equal(splash.events.at(-1)?.type, 'water')
  assert.ok(splash.end.y > 100 && splash.end.y < 101)
  assert.notEqual(lie(lake, splash.end), 'Water')
  const out = simulate(flat, flat.tee, 'Wood', right, 1)
  assert.equal(out.events.at(-1)?.type, 'out')
  assert.deepEqual(out.end, flat.tee)
  assert.equal(replay([splash, out]).strokes, 4)
})

test('wind moves only airborne balls, green slope breaks a putt and surfaces slow it differently', () => {
  const windy = { ...flat, wind: { x: 5, y: 0 } }
  const { end } = simulate(windy, flat.tee, 'Iron', up, 0.6)
  assert.ok(end.x > 5)
  const start = { x: -4, y: 6 }
  const putt = 8 / puttRange(distance(start))
  const roll = simulate(flat, start, 'Putter', up, putt)
  assert.deepEqual(simulate(windy, start, 'Putter', up, putt), roll)
  assert.ok(roll.frames.every(p => p.z === 0))
  assert.ok(Math.abs(distance(start, roll.end) - 8) < 0.1)
  const breaking = simulate({ ...flat, slope: { x: 0.31, y: 0 } }, start, 'Putter', up, putt)
  assert.ok(breaking.end.x > start.x + 0.4)
  const travel = (h: Hole, x: number) => {
    const p = { x, y: 70 }
    return distance(simulate(h, p, 'Putter', up, 0.25).end, p)
  }
  assert.ok(travel(flat, 0) > travel(flat, 44))
  assert.ok(travel(flat, 44) > travel({ ...flat, sand: [[0, 70, 10, 10, 0]] }, 0))
})

test('slow putts drop, hard ones lip out, and the result omits locations', () => {
  const start = { x: 0, y: 4 }
  const tap = simulate(flat, start, 'Putter', up, 4.4 / puttRange(4))
  assert.ok(tap.sunk)
  assert.equal(tap.events.at(-1)?.type, 'cup')
  const hard = simulate(flat, start, 'Putter', up, 1)
  assert.equal(hard.events[0].type, 'lip')
  assert.equal(hard.sunk, false)
  assert.equal(scoreName(2, 4), 'Eagle')
  assert.equal(scoreName(2, 3), 'Birdie')
  assert.equal(scoreName(3, 3), 'Par')
  assert.equal(scoreName(4, 3), 'Bogey')
  assert.ok(!shareResult(flat, '2026-12-28', [tap]).includes(flat.name))
})

test('best per-hole replay and best whole round are independent; streak advances once and expires', () => {
  const one = replay([simulate(flat, { x: 0, y: 4 }, 'Putter', up, 4.4 / puttRange(4))])
  const two = { ...one, strokes: 2 }
  const best = complete(readRecords(), Array(9).fill(two), '')
  const betterHole = complete(best, [one], '')
  assert.equal(betterHole.best, 18)
  assert.equal(betterHole.holes['1'].strokes, 1)
  assert.equal(betterHole.round[0].strokes, 2)
  const first = complete(betterHole, [one], '2026-12-31')
  const repeat = complete(first, [two], '2026-12-31')
  assert.equal(repeat.streak, 1)
  assert.equal(repeat.holes['2026-12-31'].strokes, 1)
  const next = complete(repeat, [two], '2027-01-01')
  assert.equal(next.streak, 2)
  assert.equal(streak(next, '2027-01-03'), 0)
  assert.equal(complete(next, [one], '2027-01-03').streak, 1)
})

test('mapped holes aim down the fairway and keep back nine records apart', () => {
  const h = stateMines[14]
  assert.ok(Math.abs(heading(h.tee, h)) > 0.1)
  assert.equal(heading({ x: 0, y: 100 }, h), 0)
  const one = replay([simulate(flat, { x: 0, y: 4 }, 'Putter', up, 4.4 / puttRange(4))])
  const saved = complete(readRecords(), Array(9).fill(one), '', 'back')
  assert.equal(saved.backBest, 9)
  assert.equal(saved.best, null)
  assert.equal(saved.holes['18'].strokes, 1)
})

test('trees stop shots, a drifting upswing curves them and wind shifts the landing', () => {
  const wooded: Hole = { ...flat, trees: [{ x: 0, y: 110, r: 4, kind: 'oak' }] }
  const blocked = simulate(wooded, flat.tee, 'Wood', up, 0.5)
  assert.equal(blocked.events[0].type, 'tree')
  assert.ok(blocked.end.y > 90)
  const loaded = swing(null, 0, 164, 160, 'Iron', flat.tee)!
  assert.equal(swing(loaded, 0, 100, 160, 'Iron', flat.tee)!.quality.label, 'Pure')
  const sliced = swing(loaded, 60, 100, 160, 'Iron', flat.tee)!.quality
  assert.equal(sliced.label, 'Sliced')
  assert.equal(judge([{ x: -20, y: 0 }], 0, 160, 'Iron').label, 'Slight draw')
  assert.equal(judge([{ x: -60, y: 0 }], 0, 160, 'Iron').label, 'Hooked')
  assert.equal(judge([0, 1, 2].map(y => ({ x: -40, y })), 0, 160, 'Iron').label, 'Pulled')
  const bend = (club: 'Wood' | 'Wedge') => simulate(flat, flat.tee, club, up, 60 / clubs[club].range, { curve: 1 }).end.x
  assert.ok(bend('Wood') > bend('Wedge'))
  const windy = { ...flat, wind: { x: 5, y: 0 } }
  const high = simulate(windy, flat.tee, 'Wedge', up, 60 / clubs.Wedge.range)
  const low = simulate(windy, flat.tee, 'Wood', up, 60 / clubs.Wood.range)
  assert.ok(high.frames[high.events[0].index].x > low.frames[low.events[0].index].x)
  assert.equal(suggest('Fairway', 100), '9 Iron')
  const one = replay([simulate(flat, { x: 0, y: 4 }, 'Putter', up, 4.4 / puttRange(4))])
  assert.equal(bestOf(complete(readRecords(), Array(18).fill(one), '', 'full'), 'full').score, 18)
})

test('max power scatters, spin and firmness shape rollout, and chips differ', () => {
  assert.deepEqual(scatter(0.8, () => 1), { distance: 1, angle: 0 })
  assert.ok(scatter(1, () => 1).distance > scatter(0.9, () => 1).distance)
  const roll = (club: 'Wood' | 'Iron' | 'Wedge', firmness: Hole['firmness'] = 'Medium') => {
    const start = { x: 4, y: 68 }
    const shot = simulate({ ...flat, firmness }, start, club, up, 60 / range(club, lie(flat, start)))
    return 8 - shot.end.y
  }
  assert.ok(roll('Wood') > roll('Iron') && roll('Iron') > roll('Wedge'))
  assert.ok(roll('Iron', 'Firm') > roll('Iron', 'Soft'))
  const start = { x: 4, y: 30 }
  const chip = (mode: 'Pitch' | 'Bump & run') => distance(start, simulate(flat, start, 'Wedge', up, 12 / range('Wedge', lie(flat, start), start, mode), { chip: mode }).end)
  assert.ok(chip('Bump & run') > chip('Pitch') + 3)
})

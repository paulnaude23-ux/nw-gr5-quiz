import assert from 'node:assert/strict'
import test from 'node:test'
import { benoniLake, dailyHole, distance, greenGap, lie, pin, practiceHole, stateMines, type Hole } from '../golf/course.ts'
import { clubs, heading, isWedge, puttRange, range, simulate, suggest, swing } from '../golf/physics.ts'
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

test('all Benoni Lake tees have a tee lie and the pin sits on the green', () => {
  assert.equal(benoniLake.length, 18)
  assert.equal(new Set(benoniLake.map(h => h.name)).size, 18)
  assert.equal(benoniLake.reduce((sum, h) => sum + h.par, 0), 72)
  for (const h of benoniLake) {
    assert.equal(lie(h, h.tee), 'Tee', h.name)
    assert.equal(lie(h, pin), 'Green', h.name)
    assert.ok(h.map?.green.length && h.map.trees.length, h.name)
    assert.ok([3, 4, 5].includes(h.par))
  }
})

test('swing uses downward travel for power, sideways aim, and an upswing to strike', () => {
  const tee = { x: 0, y: 128 }
  assert.equal(swing(null, 3, 6, 160, '7 Iron', tee), null)
  const loaded = swing(null, 0, 164, 160, 'Driver', tee)!
  assert.equal(loaded.power, 1)
  assert.equal(loaded.strike, false)
  assert.ok(Math.abs(loaded.direction.x) < 1e-9 && loaded.direction.y === -1)
  assert.equal(swing(null, 0, 84, 160, 'Putter', tee)?.power, 0.25)
  assert.equal(swing(null, 0, 84, 160, '7 Iron', tee)?.power, 0.5)
  const aimed = swing(null, 80, 84, 160, '7 Iron', tee)!
  assert.ok(aimed.direction.x > 0.2)
  const held = swing(loaded, 0, 164, 160, 'Driver', tee)!
  assert.equal(held.strike, false)
  const struck = swing(loaded, 0, 90, 160, 'Driver', tee)!
  assert.equal(struck.strike, true)
  assert.equal(struck.power, 1)
  assert.ok(Math.abs(heading(tee)) < 1e-9)
  assert.equal(suggest('Rough', 140), '4 Iron')
  assert.equal(suggest('Fairway', 130), '8 Iron')
  assert.equal(suggest('Fairway', 180), '4 Iron')
  assert.equal(suggest('Sand', 180), 'SW')
  assert.equal(suggest('Green', 12), 'Putter')
  const fringe = { x: 0, y: 18 }
  assert.ok(greenGap(flat, fringe) <= 10)
  assert.equal(suggest(lie(flat, fringe), distance(fringe), flat, fringe), 'Putter')
  assert.equal(suggest('Rough', 36, flat, { x: 28, y: 28 }), 'LW')
  assert.ok(range('SW', 'Sand') > range('7 Iron', 'Sand'))
  assert.equal(clubs.Driver.spin, 2600)
  assert.ok(clubs.SW.spin > clubs['7 Iron'].spin && clubs['7 Iron'].spin > clubs.Driver.spin)
  assert.ok(isWedge('SW') && !isWedge('7 Iron'))
})

test('flight clears water and sand; impact bounces and runs past initial carry', () => {
  const carry = 85
  const h: Hole = { ...flat, water: [[0, 103, 20, 8, 0]], sand: [[0, 68, 20, 8, 0]] }
  const shot = simulate(h, h.tee, '7 Iron', up, carry / clubs['7 Iron'].range)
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
  const bunker = simulate(h, h.tee, 'SW', up, 60 / clubs.SW.range)
  assert.equal(bunker.events[0].type, 'sand')
  assert.equal(lie(h, bunker.end), 'Sand')
})

test('water drops on the bank and OB replays the shot, each costing one extra stroke', () => {
  const lake: Hole = { ...flat, water: [[0, 90, 30, 10, 0]] }
  const splash = simulate(lake, flat.tee, 'SW', up, 38 / clubs.SW.range)
  assert.equal(splash.events.at(-1)?.type, 'water')
  assert.ok(splash.end.y > 100 && splash.end.y < 101)
  assert.notEqual(lie(lake, splash.end), 'Water')
  const out = simulate(flat, flat.tee, 'Driver', right, 1)
  assert.equal(out.events.at(-1)?.type, 'out')
  assert.deepEqual(out.end, flat.tee)
  assert.equal(replay([splash, out]).strokes, 4)
})

test('wind moves only airborne balls, green slope breaks a putt and surfaces slow it differently', () => {
  const windy = { ...flat, wind: { x: 5, y: 0 } }
  const { end } = simulate(windy, flat.tee, '7 Iron', up, 0.6)
  assert.ok(end.x > 3)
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
  const lake = complete(saved, Array(9).fill(one), '', 'front', 'benoni-lake')
  assert.equal(lake.lakeBest, 9)
  assert.equal(lake.best, null)
  assert.equal(lake.holes['benoni-lake:9'].strokes, 1)
  assert.equal(bestOf(lake, 'front', 'benoni-lake').score, 9)
  assert.equal(bestOf(lake, 'front').score, null)
})

test('trees stop shots, a drifting upswing curves them and wind shifts the landing', () => {
  const wooded: Hole = { ...flat, trees: [{ x: 0, y: 110, r: 4, kind: 'oak' }] }
  const blocked = simulate(wooded, flat.tee, 'Driver', up, 0.5)
  assert.equal(blocked.events[0].type, 'tree')
  assert.ok(blocked.end.y > 90)
  const bend = (club: 'Driver' | 'SW') => simulate(flat, flat.tee, club, up, 60 / clubs[club].range, { curve: 1 }).end.x
  assert.ok(bend('Driver') > bend('SW'))
  const windy = { ...flat, wind: { x: 5, y: 0 } }
  const high = simulate(windy, flat.tee, 'SW', up, 60 / clubs.SW.range)
  const low = simulate(windy, flat.tee, 'Driver', up, 60 / clubs.Driver.range)
  assert.ok(high.frames[high.events[0].index].x > low.frames[low.events[0].index].x)
  assert.equal(suggest('Fairway', 100), 'PW')
  assert.equal(suggest('Fairway', 8), 'LW')
  const one = replay([simulate(flat, { x: 0, y: 4 }, 'Putter', up, 4.4 / puttRange(4))])
  assert.equal(bestOf(complete(readRecords(), Array(18).fill(one), '', 'full'), 'full').score, 18)
})

test('club flights launch, peak and land at clearly different angles', () => {
  const wide: Hole = { ...flat, fairway: [[0, 150, 220]], tee: { x: 0, y: 300 }, bounds: 140 }
  const flight = (club: 'Driver' | '7 Iron' | '9 Iron' | 'SW') => {
    const shot = simulate(wide, wide.tee, club, up, 1)
    const impact = shot.events[0].index
    const land = shot.frames[impact]
    const carry = distance(wide.tee, land)
    let apex = 0, apexAt = 0
    for (const frame of shot.frames.slice(0, impact + 1)) {
      if (frame.z > apex) { apex = frame.z; apexAt = distance(wide.tee, frame) }
    }
    const before = shot.frames[impact - 2], at = shot.frames[impact - 1]
    const launchFrame = shot.frames[1]
    const launch = Math.atan2(launchFrame.z, distance(wide.tee, launchFrame)) * 180 / Math.PI
    const descent = Math.atan2(before.z - at.z, distance(before, at)) * 180 / Math.PI
    let bounce = 0
    for (const frame of shot.frames.slice(impact)) bounce = Math.max(bounce, frame.z)
    return { carry, apex, apexAt: apexAt / carry, launch, descent, bounce, roll: distance(land, shot.end) }
  }
  const wood = flight('Driver'), iron = flight('7 Iron'), nine = flight('9 Iron'), wedge = flight('SW')
  assert.ok(wood.launch > 11.5 && wood.launch < 13.5)
  assert.ok(iron.launch > 18.4 && iron.launch < 20.4)
  assert.ok(Math.abs(nine.launch - 22.6) < 1)
  assert.ok(wedge.launch > 27 && wedge.launch < 29)
  assert.ok(wood.descent > wood.launch && iron.descent > iron.launch && wedge.descent > wedge.launch)
  assert.ok(wood.descent < iron.descent && iron.descent < nine.descent && nine.descent < wedge.descent)
  assert.ok(wood.apexAt > 0.5 && wedge.apex / wedge.carry > wood.apex / wood.carry + 0.05)
  assert.ok(iron.apex > wood.apex + 1 && wedge.descent > wood.descent + 12)
  assert.ok(wood.bounce > iron.bounce && iron.bounce > wedge.bounce)
  assert.ok(wood.bounce < 0.8 && wedge.bounce < 0.35)
  assert.ok(wood.roll > iron.roll && iron.roll > wedge.roll)
  const head = simulate({ ...wide, wind: { x: 0, y: 6 } }, wide.tee, 'Driver', up, 1)
  const tail = simulate({ ...wide, wind: { x: 0, y: -6 } }, wide.tee, 'Driver', up, 1)
  const calmCarry = wood.carry
  assert.ok(distance(wide.tee, head.frames[head.events[0].index]) < calmCarry - 8)
  assert.ok(distance(wide.tee, tail.frames[tail.events[0].index]) > calmCarry + 8)
  const landOn = (hole: Hole, start: { x: number, y: number }, club: '7 Iron' | 'SW', power: number) => {
    const shot = simulate(hole, start, club, up, power)
    const impact = shot.events.find(e => e.type === 'bounce' || e.type === 'sand')!
    let bounce = 0
    for (const frame of shot.frames.slice(impact.index)) bounce = Math.max(bounce, frame.z)
    return { bounce, lie: lie(hole, shot.frames[impact.index]), roll: distance(shot.frames[impact.index], shot.end) }
  }
  const start = { x: 0, y: 78 }
  const fairway = landOn(wide, start, '7 Iron', 36 / clubs['7 Iron'].range)
  const rough = landOn({ ...wide, fairway: [] }, start, '7 Iron', 36 / clubs['7 Iron'].range)
  const sand = landOn({ ...wide, sand: [[0, 42, 20, 16, 0]] }, start, '7 Iron', 36 / clubs['7 Iron'].range)
  const green = landOn(wide, { x: 0, y: 36 }, 'SW', 26 / clubs.SW.range)
  assert.equal(fairway.lie, 'Fairway')
  assert.equal(rough.lie, 'Rough')
  assert.equal(sand.lie, 'Sand')
  assert.equal(green.lie, 'Green')
  assert.ok(fairway.bounce > green.bounce && green.bounce > rough.bounce && rough.bounce >= sand.bounce)
  assert.ok(sand.roll < 0.4 && rough.roll < fairway.roll)
  const steps = simulate(wide, wide.tee, 'Driver', up, 1).frames.slice(-10).map((frame, i, all) => i ? distance(all[i - 1], frame) : 0).slice(1)
  assert.ok(steps.every((step, i) => i === 0 || step <= steps[i - 1] + 1e-6))
  assert.ok(steps.at(-1)! < steps[0] && steps.at(-1)! > 0)
})

test('spin and firmness shape rollout, and chips differ', () => {
  const roll = (club: 'Driver' | '7 Iron' | 'SW', firmness: Hole['firmness'] = 'Medium') => {
    const start = { x: 4, y: 68 }
    const shot = simulate({ ...flat, firmness }, start, club, up, 60 / range(club, lie(flat, start)))
    return 8 - shot.end.y
  }
  assert.ok(roll('Driver') > roll('7 Iron') && roll('7 Iron') > roll('SW'))
  assert.ok(roll('7 Iron', 'Firm') > roll('7 Iron', 'Soft'))
  const start = { x: 4, y: 30 }
  const chip = (mode: 'Pitch' | 'Bump & run') => distance(start, simulate(flat, start, 'SW', up, 12 / range('SW', lie(flat, start), start, mode), { chip: mode }).end)
  assert.ok(chip('Bump & run') > chip('Pitch') + 3)
})

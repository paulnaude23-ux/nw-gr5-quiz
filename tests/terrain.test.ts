import assert from 'node:assert/strict'
import { test } from 'node:test'
import { holes } from '../golf/course.ts'
import { bunkerLip, terrainHeight, waterBank } from '../golf/terrain.ts'
import { lie } from '../golf/course.ts'
import { detectQuality, resolveQuality } from '../golf/quality.ts'

test('the terrain mesh follows the hole layout without moving the pin', () => {
  const hole = holes[0]
  const fairway = terrainHeight(hole, hole.tee.x, hole.tee.y - 40)
  const pin = terrainHeight(hole, 0, 0)
  assert.equal(Number.isFinite(fairway), true)
  assert.equal(Number.isFinite(pin), true)
  assert.ok(Math.abs(pin) < 2)
})

test('bunker lips rise just outside the sand', () => {
  const hole = holes[0]
  const bunker = hole.map?.sand[0]
  assert.ok(bunker)
  const inside = { x: (bunker.box[0] + bunker.box[2]) / 2, y: (bunker.box[1] + bunker.box[3]) / 2 }
  assert.equal(lie(hole, inside), 'Sand')
  let lip = 0
  let leftSand = false
  for (let step = 0; step < 40; step++) {
    const point = { x: inside.x + step * 0.2, y: inside.y }
    if (lie(hole, point) === 'Sand') continue
    leftSand = true
    lip = Math.max(lip, bunkerLip(hole, point.x, point.y))
  }
  assert.equal(leftSand, true)
  assert.ok(lip > 0.2)
})

test('pond banks rise just outside the water', () => {
  const hole = holes[2]
  const pond = hole.map?.water[0]
  assert.ok(pond)
  const inside = {
    x: pond.points.filter((_, i) => i % 2 === 0).reduce((sum, x) => sum + x, 0) / (pond.points.length / 2),
    y: pond.points.filter((_, i) => i % 2 === 1).reduce((sum, y) => sum + y, 0) / (pond.points.length / 2),
  }
  assert.equal(lie(hole, inside), 'Water')
  let bank = 0
  for (let step = 0; step < 50; step++) {
    const point = { x: inside.x, y: inside.y + step * 0.4 }
    if (lie(hole, point) !== 'Water') {
      bank = waterBank(hole, point.x, point.y)
      break
    }
  }
  assert.ok(bank > 0.02)
  assert.ok(terrainHeight(hole, inside.x, inside.y) < terrainHeight(hole, inside.x, inside.y + 22) - 0.2)
})

test('auto quality resolves to a named level', () => {
  assert.equal(['low', 'medium', 'high'].includes(detectQuality()), true)
  assert.equal(resolveQuality('medium'), 'medium')
  assert.equal(resolveQuality('auto'), detectQuality())
})

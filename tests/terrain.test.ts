import assert from 'node:assert/strict'
import { test } from 'node:test'
import { holes } from '../golf/course.ts'
import { terrainHeight } from '../golf/terrain.ts'
import { detectQuality, resolveQuality } from '../golf/quality.ts'

test('the terrain mesh follows the hole layout without moving the pin', () => {
  const hole = holes[0]
  const fairway = terrainHeight(hole, hole.tee.x, hole.tee.y - 40)
  const pin = terrainHeight(hole, 0, 0)
  assert.equal(Number.isFinite(fairway), true)
  assert.equal(Number.isFinite(pin), true)
  assert.ok(Math.abs(pin) < 2)
})

test('auto quality resolves to a named level', () => {
  assert.equal(['low', 'medium', 'high'].includes(detectQuality()), true)
  assert.equal(resolveQuality('medium'), 'medium')
  assert.equal(resolveQuality('auto'), detectQuality())
})

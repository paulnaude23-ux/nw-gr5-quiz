import assert from 'node:assert/strict'
import test from 'node:test'
import { viewportScale, type Viewport } from '../golf/viewport.ts'

const phone: Viewport = { width: 384, height: 700, screenWidth: 384, screenHeight: 832, visualScale: 1, touch: true, mobile: true }

test('enlarges the game only when a phone is given a desktop-width viewport', () => {
  assert.equal(viewportScale(phone), 1)
  assert.equal(viewportScale({ ...phone, width: 960, height: 1750, visualScale: 0.4 }), 2.5)
  assert.equal(viewportScale({ ...phone, width: 960, height: 1750, screenWidth: 960, screenHeight: 2080, visualScale: 0.4 }), 2.5)
  assert.equal(viewportScale({ ...phone, width: 1000, height: 1800, screenWidth: 1000, screenHeight: 2100 }), 2.5)
  assert.equal(viewportScale({ ...phone, width: 800, height: 384 }), 1)
  assert.equal(viewportScale({ ...phone, width: 800, height: 1200, screenWidth: 800, screenHeight: 1280 }), 1)
  assert.equal(viewportScale({ width: 1280, height: 800, screenWidth: 1280, screenHeight: 800, visualScale: 1, touch: false, mobile: false }), 1)
  assert.equal(viewportScale({ width: 1000, height: 1800, screenWidth: 1080, screenHeight: 1920, visualScale: 1, touch: true, mobile: false }), 1)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { distance, practiceHole, stateMines } from '../golf/course.ts'
import { along, flyCamera, flyDuration, flyEase, holePath, swingPath } from '../golf/flyover.ts'
import { simulate } from '../golf/physics.ts'

test('a hole flyover runs from the ball to the green and stays above the fairway', () => {
  const hole = stateMines[0]
  const path = holePath(hole, hole.tee)
  assert.ok(path.length >= 2)
  assert.ok(distance(path[0], hole.tee) < 0.01)
  assert.ok(distance(path[path.length - 1]) < 0.01)
  const mid = flyCamera(path, 0.5, 'hole', hole)
  const start = flyCamera(path, 0, 'hole', hole)
  assert.ok(mid.lift > start.lift)
  assert.ok(mid.back > 20)
  assert.ok(distance(mid, hole.tee) > 20)
  assert.ok(flyDuration('hole', path, false) >= 4.2)
  assert.equal(flyDuration('hole', path, true), 1.1)
})

test('a swing flyover follows the planned flight and keeps the camera near the ball', () => {
  const frames = simulate(practiceHole, practiceHole.tee, 'Driver', { x: 0, y: -1 }, 1).frames
  const path = swingPath(frames)
  assert.ok(path.length > 8)
  assert.ok(path[0].z < 1)
  assert.ok(path.some(frame => frame.z > 8))
  assert.ok(path[path.length - 1].z <= 0.05)
  const apex = path.reduce((best, frame) => frame.z > best.z ? frame : best, path[0])
  const u = path.indexOf(apex) / (path.length - 1)
  const ball = along(path, flyEase(u))
  const camera = flyCamera(path, u, 'swing', practiceHole)
  assert.ok(ball.z > 8)
  assert.ok(camera.lift < ball.z)
  assert.ok(camera.back > 40)
  assert.ok(distance(camera, ball) < 1)
  const alongShot = flyCamera(path, 0, 'swing', practiceHole)
  assert.ok(Math.abs(Math.sin(alongShot.yaw)) > 0.7)
  assert.ok(flyDuration('swing', path, false) >= 2.4)
})

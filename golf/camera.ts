import { distance, lie, type Hole, type Point } from './course.ts'
import { heading, type Frame } from './physics.ts'

export type Camera = Point & { yaw: number; back: number; lift: number; low: number }

export function address(ball: Point, h?: Hole, aim?: Point | null): Camera {
  const putting = !!h && lie(h, ball) === 'Green'
  return {
    ...ball, yaw: heading(ball, h, aim), lift: 0, low: putting ? 1 : 0,
    back: putting ? Math.min(7, Math.max(2.6, distance(ball) * 0.35 + 2.2)) : Math.min(7.4, Math.max(3.2, distance(ball) * 0.12 + 2.7)),
  }
}

export function chase(camera: Camera, target: Camera, amount: number) {
  const turn = target.yaw - camera.yaw
  camera.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * amount
  for (const k of ['x', 'y', 'back', 'lift', 'low'] as const) camera[k] += (target[k] - camera[k]) * amount
}

// One pinhole projection drives the CSS ground plane and Canvas objects.
// Coordinates on the course are metres; a positive z is above the grass.
export function projection(camera: Camera, width: number, height: number, shakeX = 0, shakeY = 0) {
  const { x, y, back, yaw, lift, low } = camera
  const sin = Math.sin(yaw), cos = Math.cos(yaw)
  const focal = Math.max(1, Math.min(height * 1.25, width * 1.12))
  const center = width / 2 + shakeX
  // Lowering the horizon line on screen lowers the camera.
  const skyline = height * (0.27 + 0.08 * low)
  const horizon = skyline + shakeY
  const ground = height < 680 ? height * 0.61 : height * 0.65
  const altitude = (ground - skyline) * back / focal + lift
  function project(p: Point | Frame) {
    const dx = p.x - x, dy = p.y - y
    const depth = back + sin * dx - cos * dy
    const scale = focal / Math.max(0.1, depth)
    return {
      x: center + (cos * dx + sin * dy) * scale,
      y: horizon + (altitude - ('z' in p ? p.z : 0)) * scale,
      scale, depth,
    }
  }
  function matrix(left: number, top: number, density: number) {
    const dx = left - x, dy = top - y
    const offset = back + sin * dx - cos * dy
    const a = sin / density, b = -cos / density
    return [
      center * a + focal * cos / density, horizon * a, 0, a,
      center * b + focal * sin / density, horizon * b, 0, b,
      0, 0, 1, 0,
      center * offset + focal * (cos * dx + sin * dy), horizon * offset + altitude * focal, 0, offset,
    ].map(value => value / back)
  }
  return { project, matrix, horizon }
}

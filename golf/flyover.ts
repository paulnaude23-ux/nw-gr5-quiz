import { distance, type Hole, type Point } from './course.ts'
import type { Camera } from './camera.ts'
import { heading } from './physics.ts'
import type { Frame } from './physics.ts'

export type Flyover = 'hole' | 'swing'

export const flyEase = (u: number) => {
  const t = Math.max(0, Math.min(1, u))
  return t * t * (3 - 2 * t)
}

export function along(path: Frame[], u: number): Frame {
  if (path.length < 2) return path[0] ?? { x: 0, y: 0, z: 0 }
  const at = Math.max(0, Math.min(1, u)) * (path.length - 1)
  const i = Math.min(path.length - 2, Math.floor(at))
  const t = at - i
  const a = path[i], b = path[i + 1]
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }
}

// Fairway centre from the ball to the green, following a dogleg when the hole has one.
export function holePath(h: Hole, start: Point): Frame[] {
  const route = h.map?.route ? [...h.map.route].reverse() : []
  const path: Point[] = [start]
  for (const p of route) {
    if (distance(p, start) < 8) continue
    if (distance(p) > distance(start) + 4) continue
    path.push(p)
  }
  if (distance(path[path.length - 1]) > 1) path.push({ x: 0, y: 0 })
  return path.map(p => ({ ...p, z: 0 }))
}

export function swingPath(frames: Frame[]): Frame[] {
  const land = frames.findIndex((f, i) => i > 2 && f.z <= 0.05)
  const end = land > 0 ? land : frames.length - 1
  const path = frames.slice(0, end + 1)
  return path.length > 1 ? path : [...path, path[0] ?? { x: 0, y: 0, z: 0 }]
}

export function flyDuration(kind: Flyover, path: Frame[], reduced: boolean) {
  if (reduced) return 1.1
  if (kind === 'swing') return Math.max(2.4, Math.min(5.5, path.length / 70))
  const span = path.reduce((sum, p, i) => i ? sum + distance(p, path[i - 1]) : 0, 0)
  return Math.max(4.2, Math.min(8, span / 62))
}

// Camera rides above the path and looks along it, then settles over the green.
export function flyCamera(path: Frame[], u: number, kind: Flyover, h: Hole): Camera {
  const t = flyEase(u)
  const here = along(path, t)
  const ahead = along(path, Math.min(1, t + 0.04))
  const yaw = distance(here, ahead) > 0.4 ? heading(here, h, ahead) : heading(here, h)
  if (kind === 'hole') {
    return {
      x: here.x, y: here.y, yaw,
      back: 26 + Math.sin(t * Math.PI) * 8,
      lift: 8 + Math.sin(t * Math.PI) * 16,
      low: 0,
    }
  }
  // Look across the shot from far enough back that the climb, apex and landing stay in view.
  const span = distance(path[0], path[path.length - 1])
  return {
    x: here.x, y: here.y, yaw: yaw + Math.PI / 2,
    back: Math.max(34, Math.min(74, 28 + span * 0.16)),
    lift: 5 + here.z * 0.18,
    low: 0,
  }
}

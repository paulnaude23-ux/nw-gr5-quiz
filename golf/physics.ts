import { distance, lie, type Hole, type Lie, type Point } from './course.ts'

export const clubs = {
  Wood: { range: 222, loft: 15, bounce: 0.16, retain: 0.24 },
  Iron: { range: 152, loft: 29, bounce: 0.11, retain: 0.19 },
  Wedge: { range: 78, loft: 48, bounce: 0.08, retain: 0.15 },
  Putter: { range: 32, loft: 0, bounce: 0, retain: 1 },
}
export type Club = keyof typeof clubs
export type Frame = Point & { z: number }
export type Impact = 'water' | 'out' | 'sand' | 'pin' | 'cup' | 'bounce'
export type Shot = {
  club: Club
  frames: Frame[]
  events: { index: number; type: Impact }[]
  end: Point
  penalty: boolean
  sunk: boolean
}
export const fps = 60
const gravity = 9.81
const brake: Record<Lie, number> = { Fairway: 2.55, Tee: 2.55, Green: 1.65, Rough: 6.5, Sand: 18, Water: 0, Out: 0 }

export function range(club: Club, surface: Lie) {
  const loss = surface === 'Sand' ? (club === 'Wedge' ? 0.8 : 0.33)
    : surface === 'Rough' ? (club === 'Wedge' ? 0.96 : 0.8) : 1
  return clubs[club].range * loss
}

export function suggest(surface: Lie, metres: number): Club {
  if (surface === 'Green') return 'Putter'
  if (surface === 'Sand' || metres <= range('Wedge', surface)) return 'Wedge'
  return metres <= range('Iron', surface) ? 'Iron' : 'Wood'
}

export function pull(dx: number, dy: number, max: number, club: Club) {
  const size = Math.hypot(dx, dy)
  if (size < 5) return null
  // Give short putts enough finger travel for precise direction and distance.
  const ratio = Math.min(1, (size - 4) / max)
  const power = club === 'Putter' || club === 'Wedge' ? ratio ** 2 : ratio
  return { direction: { x: -dx / size, y: -dy / size }, power }
}

// Power is linear in nominal carry (flat green roll for putter), not velocity.
// Sample before playback so the result is independent of display frame rate.
export function simulate(h: Hole, start: Point, club: Club, direction: Point, power: number): Shot {
  const { loft, bounce, retain } = clubs[club]
  const surface = lie(h, start)
  const carry = range(club, surface) * power
  const speed = loft ? Math.sqrt(carry * gravity / (2 * Math.tan(loft * Math.PI / 180)))
    : Math.sqrt(2 * brake.Green * carry)
  let vx = direction.x * speed, vy = direction.y * speed
  let vz = speed * Math.tan(loft * Math.PI / 180)
  let { x, y } = start, z = 0
  let rolling = loft === 0, struckPin = false, bounced = false
  const frames = [{ x, y, z }]
  const shot: Shot = { club, frames, events: [], end: start, penalty: false, sunk: false }
  const event = (type: Impact) => shot.events.push({ index: frames.length, type })
  const dt = 1 / (fps * 2)
  let drop = start
  for (let step = 1; step <= 18 / dt; step++) {
    const prev = { x, y }
    x += vx * dt
    y += vy * dt
    if (!rolling) {
      z += vz * dt - gravity * dt * dt * 0.5
      vz -= gravity * dt
      vx += h.wind.x * dt * 0.28
      vy += h.wind.y * dt * 0.28
    }
    const ground = lie(h, { x, y })
    if (ground !== 'Water' && ground !== 'Out') drop = { x, y }
    if (z <= 0) {
      z = 0
      if (ground === 'Water' || ground === 'Out') {
        event(ground === 'Out' ? 'out' : 'water')
        shot.penalty = true
        shot.end = ground === 'Out' ? start : drop
        break
      }
      if (!rolling) {
        const softness = ground === 'Sand' ? 0.12 : ground === 'Rough' ? 0.5 : 1
        event(ground === 'Sand' ? 'sand' : 'bounce')
        vz = -vz * bounce * softness
        const horizontal = (bounced ? 0.52 : retain) * softness
        vx *= horizontal
        vy *= horizontal
        bounced = true
        rolling = vz < 0.65
      }
      if (rolling) {
        if (ground === 'Green') {
          vx += h.slope.x * dt
          vy += h.slope.y * dt
        }
        const v = Math.hypot(vx, vy)
        const factor = v ? Math.max(0, 1 - brake[ground] * dt / v) : 0
        vx *= factor
        vy *= factor
      }
    }
    const d = Math.hypot(x, y), v = Math.hypot(vx, vy)
    if (z < 0.12 && d < 0.48 && v < 5.7) {
      shot.sunk = true
      event('cup')
      x = y = z = 0
      break
    }
    if (!struckPin && z < 2.6 && d < 0.23) {
      event('pin')
      struckPin = true
      vx *= -0.27
      vy *= -0.27
      x = prev.x
      y = prev.y
    }
    if (rolling && v === 0) break
    if (step % 2 === 0) frames.push({ x, y, z })
  }
  frames.push({ x, y, z })
  if (!shot.penalty) shot.end = { x, y }
  return shot
}

export function metres(p: Point) {
  const d = distance(p)
  return d < 10 ? d.toFixed(1) : String(Math.round(d))
}

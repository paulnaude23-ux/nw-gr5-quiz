import { canopy, distance, lie, treesOf, type Hole, type Lie, type Point, type Tree } from './course.ts'

export const clubs = {
  Wood: { range: 222, loft: 15, bounce: 0.16, retain: 0.24 },
  Iron: { range: 165, loft: 26, bounce: 0.11, retain: 0.19 },
  '9 Iron': { range: 115, loft: 38, bounce: 0.09, retain: 0.16 },
  Wedge: { range: 70, loft: 50, bounce: 0.08, retain: 0.15 },
  Putter: { range: 32, loft: 0, bounce: 0, retain: 1 },
}
export type Club = keyof typeof clubs
export type Frame = Point & { z: number }
export type Impact = 'water' | 'out' | 'sand' | 'pin' | 'cup' | 'bounce' | 'tree'
export type Shot = {
  club: Club
  frames: Frame[]
  events: { index: number; type: Impact }[]
  end: Point
  penalty: boolean
  sunk: boolean
}
export const fps = 60
export const cupRadius = 0.3
// The ball keeps a real golf ball's proportion to the cup.
export const ballRadius = cupRadius * 0.4
const windPush = 0.42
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
  if (metres <= range('9 Iron', surface)) return '9 Iron'
  return metres <= range('Iron', surface) ? 'Iron' : 'Wood'
}

// Heading is clockwise from the top of the yardage map. Every address
// starts facing the cup, even when playing back from beyond the green.
export const heading = (ball: Point, h?: Hole, aim?: Point | null) => {
  if (aim) return Math.atan2(aim.x - ball.x, ball.y - aim.y)
  const target = h ? aimPoint(h, ball) : { x: 0, y: 0 }
  return Math.atan2(target.x - ball.x, ball.y - target.y)
}

// On mapped holes beyond driving range, line up with the fairway ahead.
function aimPoint(h: Hole, ball: Point): Point {
  const route = h.map?.route
  const reach = clubs.Wood.range
  if (!route || distance(ball) <= reach + 20) return { x: 0, y: 0 }
  let best = { x: 0, y: 0 }, gap = Infinity
  for (const p of route) {
    if (p.y >= ball.y - 40) continue
    const d = Math.abs(distance(p, ball) - reach * 0.95)
    if (d < gap) { gap = d; best = p }
  }
  return best
}

export type Swing = { depth: number; power: number; direction: Point; strike: boolean; dx: number; curve: number }

export function swing(previous: Swing | null, dx: number, dy: number, max: number, club: Club, ball: Point, h?: Hole, aim?: Point | null): Swing | null {
  // Freeze aim and power at the bottom of the backswing. A short reversal
  // absorbs touch jitter; lifting without a forward stroke cancels.
  if (previous && dy < previous.depth - 3) {
    const threshold = Math.max(7, Math.min(44, previous.depth * 0.45))
    // Drifting sideways on the upswing bends the shot.
    const drift = (dx - previous.dx) / max
    const curve = club === 'Putter' || Math.abs(drift) < 0.12 ? 0 : Math.max(-1, Math.min(1, (drift - Math.sign(drift) * 0.12) * 2.5))
    return { ...previous, curve, strike: previous.depth - dy >= threshold }
  }
  const depth = Math.max(previous?.depth ?? 0, dy)
  if (depth < 10) return null
  const ratio = Math.min(1, (depth - 4) / max)
  const power = club === 'Putter' || club === 'Wedge' ? ratio ** 2 : ratio
  const angle = heading(ball, h, aim) + Math.max(-1.25, Math.min(1.25, dx / max * 0.7))
  return { depth, power, direction: { x: Math.sin(angle), y: -Math.cos(angle) }, strike: false, dx, curve: 0 }
}

// Power is linear in nominal carry (flat green roll for putter), not velocity.
// Sample before playback so the result is independent of display frame rate.
// Trees bucketed on a 16 m grid so each step only checks nearby ones.
const grids = new WeakMap<Tree[], Map<number, Tree[]>>()
const cell = (x: number, y: number) => (Math.floor(x / 16) + 512) * 1024 + Math.floor(y / 16) + 512
function treesNear(trees: Tree[], x: number, y: number) {
  let grid = grids.get(trees)
  if (!grid) {
    grid = new Map()
    for (const t of trees) {
      const r = canopy(t).r
      for (let gx = Math.floor((t.x - r) / 16); gx <= Math.floor((t.x + r) / 16); gx++)
        for (let gy = Math.floor((t.y - r) / 16); gy <= Math.floor((t.y + r) / 16); gy++) {
          const key = (gx + 512) * 1024 + gy + 512
          const list = grid.get(key)
          if (list) list.push(t)
          else grid.set(key, [t])
        }
    }
    grids.set(trees, grid)
  }
  return grid.get(cell(x, y)) ?? []
}

export function simulate(h: Hole, start: Point, club: Club, direction: Point, power: number, curve = 0): Shot {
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
  const hit = new Set<Tree>()
  const trees = treesOf(h)
  const side = { x: -direction.y, y: direction.x }
  for (let step = 1; step <= 18 / dt; step++) {
    const prev = { x, y }
    x += vx * dt
    y += vy * dt
    if (!rolling) {
      z += vz * dt - gravity * dt * dt * 0.5
      vz -= gravity * dt
      vx += h.wind.x * dt * windPush
      vy += h.wind.y * dt * windPush
      if (!bounced && curve) {
        vx += side.x * curve * 4 * dt
        vy += side.y * curve * 4 * dt
      }
    }
    for (const t of treesNear(trees, x, y)) {
      if (hit.has(t) || distance(t, start) < canopy(t).r + 1) continue
      const shape = canopy(t)
      const d = Math.hypot(x - t.x, y - t.y)
      const trunk = t.kind !== 'bush' && d < 0.35 && z < shape.low + 0.5
      if (!trunk && (d > shape.r || z < shape.low || z > shape.high)) continue
      hit.add(t)
      event('tree')
      const nx = (x - t.x) / (d || 1), ny = (y - t.y) / (d || 1)
      const along = vx * nx + vy * ny
      vx = (vx - 1.4 * along * nx) * 0.3
      vy = (vy - 1.4 * along * ny) * 0.3
      vz = Math.min(vz, 0) * 0.3
      if (rolling) { x = prev.x; y = prev.y }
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
    if (z < 0.12 && d < cupRadius && v < 4.6) {
      shot.sunk = true
      event('cup')
      x = y = z = 0
      break
    }
    if (!struckPin && z < 2.6 && d < 0.12) {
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

// Where a shot would land with wind, before bounce and roll.
export function landing(h: Hole, start: Point, club: Club, direction: Point, power: number): Point {
  const carry = range(club, lie(h, start)) * power
  const { loft } = clubs[club]
  if (!loft) return { x: start.x + direction.x * carry, y: start.y + direction.y * carry }
  const time = 2 * Math.sqrt(carry * gravity / (2 * Math.tan(loft * Math.PI / 180))) * Math.tan(loft * Math.PI / 180) / gravity
  const push = 0.5 * windPush * time * time
  return { x: start.x + direction.x * carry + h.wind.x * push, y: start.y + direction.y * carry + h.wind.y * push }
}

import { canopy, distance, greenGap, lie, treesOf, type Firmness, type Hole, type Lie, type Point, type Tree } from './course.ts'

export const clubs = {
  Wood: { range: 222, loft: 12, bounce: 0.22, retain: 0.38, spin: 0.28, curve: 1, drag: 0.0028, lift: 0.006 },
  Iron: { range: 165, loft: 17, bounce: 0.18, retain: 0.32, spin: 0.58, curve: 0.45, drag: 0.0041, lift: 0.0072 },
  '9 Iron': { range: 115, loft: 22, bounce: 0.16, retain: 0.28, spin: 0.88, curve: 0.3, drag: 0.0052, lift: 0.0078 },
  Wedge: { range: 70, loft: 31, bounce: 0.14, retain: 0.26, spin: 1.2, curve: 0.15, drag: 0.0076, lift: 0.0112 },
  Putter: { range: 32, loft: 0, bounce: 0, retain: 1, spin: 0, curve: 0, drag: 0, lift: 0 },
}
export type Chip = 'Pitch' | 'Bump & run'
export const chipRange = 40
const chips = {
  Pitch: { loft: 34, bounce: 0.07, retain: 0.16, spin: 1.15, drag: 0.0074, lift: 0.0072 },
  'Bump & run': { loft: 11, bounce: 0.13, retain: 0.58, spin: 0.08, drag: 0.0026, lift: 0.0022 },
}
export const firmness: Record<Firmness, { bounce: number; roll: number }> = {
  Soft: { bounce: 0.7, roll: 0.75 },
  Medium: { bounce: 1, roll: 1 },
  Firm: { bounce: 1.3, roll: 1.25 },
}
export const maxPower = 0.85
export type Club = keyof typeof clubs
export type Frame = Point & { z: number }
export type Impact = 'water' | 'out' | 'sand' | 'pin' | 'cup' | 'bounce' | 'tree' | 'lip'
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
const gravity = 9.81
const brake: Record<Lie, number> = { Fairway: 2.55, Tee: 2.55, Green: 1.65, Rough: 6.5, Sand: 18, Water: 0, Out: 0 }

// On the green the putter's full stroke is sized to the putt.
export const puttRange = (metres: number) => Math.min(clubs.Putter.range, Math.max(4, metres * 1.6 + 1))

export function range(club: Club, surface: Lie, at?: Point, chip?: Chip | null) {
  if (club === 'Putter' && surface === 'Green' && at) return puttRange(distance(at))
  if (club === 'Wedge' && chip === 'Bump & run') return 30
  const loss = surface === 'Sand' ? (club === 'Wedge' ? 0.8 : 0.33)
    : surface === 'Rough' ? (club === 'Wedge' ? 0.96 : 0.8) : 1
  return clubs[club].range * loss
}

const bag: Club[] = ['Wedge', '9 Iron', 'Iron', 'Wood']

// Closest carry wins. The putter is only for the green, or the fringe within 10 m.
export function suggest(surface: Lie, metres: number, h?: Hole, at?: Point): Club {
  if (surface === 'Green') return 'Putter'
  if (h && at && surface !== 'Sand' && surface !== 'Water' && surface !== 'Out' && greenGap(h, at) <= 10) return 'Putter'
  if (surface === 'Sand') return 'Wedge'
  let best: Club = 'Wood'
  let gap = Infinity
  for (const club of bag) {
    const carry = range(club, surface, at)
    const miss = Math.abs(carry - metres)
    const reaches = carry + 1e-6 >= metres
    const bestReaches = range(best, surface, at) + 1e-6 >= metres
    if (miss < gap - 0.5 || (Math.abs(miss - gap) <= 0.5 && reaches && !bestReaches)) {
      best = club
      gap = miss
    }
  }
  return best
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

export type Strike = { curve: number; push: number; label: string }
export type Swing = { depth: number; power: number; direction: Point; strike: boolean; dx: number; path: Point[]; quality: Strike }
export const pure: Strike = { curve: 0, push: 0, label: 'Pure' }

// Judge the upswing against the vertical line through the bottom of the backswing.
export function judge(path: Point[], centre: number, max: number, club: Club): Strike {
  if (club === 'Putter' || !path.length) return pure
  const offsets = path.map(p => (p.x - centre) / max)
  const end = offsets[offsets.length - 1]
  const mean = offsets.reduce((a, b) => a + b, 0) / offsets.length
  const wobble = offsets.reduce((a, o) => a + Math.abs(o - mean), 0) / offsets.length
  const dead = 0.06
  const off = Math.abs(end) + wobble * 0.5
  if (off <= dead) return pure
  const sign = Math.sign(end || mean) || 1
  const amount = Math.min(1, (off - dead) / 0.3)
  // A parallel upswing that sits off centre starts the ball off line.
  const parallel = path.length > 2 && wobble < Math.abs(mean) * 0.25 && Math.abs(offsets[0]) > Math.abs(end) * 0.7
  if (parallel) return { curve: 0, push: sign * amount, label: sign < 0 ? 'Pulled' : 'Pushed' }
  const label = amount < 0.5 ? (sign < 0 ? 'Slight draw' : 'Slight fade') : (sign < 0 ? 'Hooked' : 'Sliced')
  return { curve: sign * amount, push: 0, label }
}

// Above 85% power the strike scatters a little more as it nears full power.
export function scatter(power: number, rand: () => number = Math.random) {
  const risk = Math.max(0, (power - maxPower) / (1 - maxPower))
  return { distance: 1 + (rand() * 2 - 1) * 0.06 * risk, angle: (rand() * 2 - 1) * 0.05 * risk }
}

export const turn = (d: Point, angle: number): Point => ({
  x: d.x * Math.cos(angle) - d.y * Math.sin(angle), y: d.x * Math.sin(angle) + d.y * Math.cos(angle),
})

export function swing(previous: Swing | null, dx: number, dy: number, max: number, club: Club, ball: Point, h?: Hole, aim?: Point | null): Swing | null {
  // Freeze aim and power at the bottom of the backswing. A short reversal
  // absorbs touch jitter; lifting without a forward stroke cancels.
  if (previous && dy < previous.depth - 3) {
    const threshold = Math.max(7, Math.min(44, previous.depth * 0.45))
    const path = [...previous.path, { x: dx, y: dy }]
    return { ...previous, path, quality: judge(path, previous.dx, max, club), strike: previous.depth - dy >= threshold }
  }
  const depth = Math.max(previous?.depth ?? 0, dy)
  if (depth < 10) return null
  const ratio = Math.min(1, (depth - 4) / max)
  const power = club === 'Putter' || club === 'Wedge' ? ratio ** 2 : ratio
  const angle = heading(ball, h, aim) + Math.max(-1.25, Math.min(1.25, dx / max * 0.7))
  return { depth, power, direction: { x: Math.sin(angle), y: -Math.cos(angle) }, strike: false, dx, path: [], quality: pure }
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

export type Options = { curve?: number; chip?: Chip | null }
export const loftOf = (club: Club, chip?: Chip | null) => club === 'Wedge' && chip ? chips[chip].loft : clubs[club].loft

const speeds = new Map<string, number>()

// Calm-air launch speed that carries the requested distance at this loft, spin, drag and lift.
function launchSpeed(loft: number, spin: number, carry: number, drag: number, lift: number) {
  const key = `${loft}:${spin}:${drag}:${lift}:${carry.toFixed(2)}`
  const cached = speeds.get(key)
  if (cached !== undefined) return cached
  const loftRad = loft * Math.PI / 180
  let lo = 2, hi = 170
  const dt = 1 / (fps * 2)
  for (let i = 0; i < 22; i++) {
    const speed = (lo + hi) / 2
    let y = 0, z = 0
    let vy = -speed * Math.cos(loftRad), vz = speed * Math.sin(loftRad)
    let landed = 0
    for (let step = 0; step < 16 / dt; step++) {
      const flown = fly(0, vy, vz, 0, spin, drag, lift, dt, pinWind)
      vy = flown.vy
      vz = flown.vz
      y += vy * dt
      z += vz * dt
      if (z <= 0 && step > 2) { landed = -y; break }
    }
    // A flight that never comes down is too strong for this carry.
    if (landed && landed < carry) lo = speed
    else hi = speed
  }
  const speed = (lo + hi) / 2
  speeds.set(key, speed)
  return speed
}

const pinWind = { x: 0, y: 0 }

// Drag follows the air the ball is moving through. Lift from backspin holds the
// climb up, then the ball falls more steeply than it launched.
function fly(vx: number, vy: number, vz: number, z: number, spin: number, drag: number, lift: number, dt: number, wind: Point) {
  const air = 0.9 + Math.min(0.85, Math.max(0, z) / 14)
  const rx = vx - wind.x * air, ry = vy - wind.y * air, rz = vz
  const speed = Math.hypot(rx, ry, rz) || 1e-6
  vx -= rx * drag * speed * dt
  vy -= ry * drag * speed * dt
  vz -= rz * drag * speed * dt
  const flat = Math.hypot(rx, ry) || 1e-6
  // Backspin lifts the ball. The axis is chosen so the force points up while the ball flies forward.
  const ax = ry / flat, ay = -rx / flat
  let lx = ay * rz, ly = -ax * rz, lz = ax * ry - ay * rx
  const length = Math.hypot(lx, ly, lz) || 1
  const magnus = lift * spin * speed * speed
  vx += lx / length * magnus * dt
  vy += ly / length * magnus * dt
  vz += lz / length * magnus * dt
  vz -= gravity * dt
  // Crosswind and headwind also push the ball itself, stronger when it is high.
  const push = 0.13 * air
  vx += wind.x * push * dt
  vy += wind.y * push * dt
  return { vx, vy, vz }
}

export function simulate(h: Hole, start: Point, club: Club, direction: Point, power: number, options: Options = {}): Shot {
  const { curve = 0, chip } = options
  const { loft, bounce, retain, spin, drag, lift } = club === 'Wedge' && chip ? chips[chip] : clubs[club]
  const bend = curve * clubs[club].curve
  const green = firmness[h.firmness]
  const surface = lie(h, start)
  const carry = range(club, surface, start, chip) * power
  const speed = loft ? launchSpeed(loft, spin, Math.max(0.4, carry), drag, lift)
    : Math.sqrt(2 * brake.Green * carry)
  const loftRad = loft * Math.PI / 180
  let vx = direction.x * speed * Math.cos(loftRad), vy = direction.y * speed * Math.cos(loftRad)
  let vz = speed * Math.sin(loftRad)
  let { x, y } = start, z = 0
  let rolling = loft === 0, struckPin = false, bounced = false, lipped = false, bounces = 0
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
    if (!rolling) {
      const flown = fly(vx, vy, vz, z, spin, drag, lift, dt, h.wind)
      vx = flown.vx
      vy = flown.vy
      vz = flown.vz
      if (!bounced && bend) {
        vx += side.x * bend * 6 * dt
        vy += side.y * bend * 6 * dt
      }
    }
    x += vx * dt
    y += vy * dt
    if (!rolling) z += vz * dt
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
        const onGreen = ground === 'Green'
        event(ground === 'Sand' ? 'sand' : 'bounce')
        bounces++
        const descent = Math.atan2(Math.max(0, -vz), Math.hypot(vx, vy))
        const steep = Math.min(1, descent / (Math.PI / 2))
        // Fairway hops stay low. Green is quieter, rough kills the bounce, sand plugs.
        const surface = ground === 'Sand' ? 0.06 : ground === 'Rough' ? 0.18 : onGreen ? 0.62 : 1
        const spinKill = 1 - Math.min(0.5, spin * 0.28)
        const angleKeep = 1 - steep * 0.42
        vz = -vz * bounce * surface * spinKill * angleKeep * (onGreen ? green.bounce : 1)
        let horizontal = (bounced ? 0.62 - spin * 0.22 : retain) * (ground === 'Sand' ? 0.06 : ground === 'Rough' ? 0.38 : 1)
        if (onGreen) {
          // Steep landings and backspin bite into the green.
          const bite = bounced ? 1 : Math.max(0.55, 0.85 - descent * 0.35) * (1 - spin * 0.35)
          horizontal *= bite * green.roll
        }
        vx *= horizontal
        vy *= horizontal
        bounced = true
        rolling = vz < 0.28 || ground === 'Sand' || (spin > 0.9 && bounces >= 2)
      }
      if (rolling) {
        const slope = ground === 'Green' ? 1 : ground === 'Fairway' || ground === 'Tee' ? 2.4 : ground === 'Rough' ? 1.1 : 0.25
        vx += h.slope.x * slope * dt
        vy += h.slope.y * slope * dt
        const v = Math.hypot(vx, vy)
        // Backspin keeps checking a rolling approach; putts roll true.
        const check = club === 'Putter' ? 1 : (1 + spin * 0.6) / (ground === 'Green' ? green.roll : 1)
        if (v > 0) {
          let next = Math.max(0, v - brake[ground] * check * dt)
          // The last of the roll eases out instead of stopping in one step.
          if (next < 0.55) next *= Math.max(0, 1 - 2.4 * dt)
          if (next < 0.012) next = 0
          vx *= next / v
          vy *= next / v
        }
      }
    }
    const d = Math.hypot(x, y), v = Math.hypot(vx, vy)
    if (z < 0.12 && d < cupRadius && !lipped) {
      // A ball crossing the middle of the cup can drop faster than one on the edge.
      const offset = v ? Math.abs(x * vy - y * vx) / v / cupRadius : 0
      const limit = 2.6 * (1 - offset * 0.7)
      if (v < limit) {
        shot.sunk = true
        event('cup')
        x = y = z = 0
        break
      }
      if (rolling) {
        lipped = true
        event('lip')
        const nx = x / (d || 1), ny = y / (d || 1)
        const kick = v * 0.25
        vx = vx * 0.7 + nx * kick
        vy = vy * 0.7 + ny * kick
      }
    }
    if (!struckPin && !rolling && z < 2.6 && d < 0.12) {
      event('pin')
      struckPin = true
      vx *= -0.27
      vy *= -0.27
      x = prev.x
      y = prev.y
    }
    if (rolling && v < 0.012) break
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

import { canopy, distance, greenGap, lie, treesOf, type Firmness, type Hole, type Lie, type Point, type Tree } from './course.ts'

// Carry is a solid amateur full shot, in metres. Loft is the clubface.
// Launch is the ball's start angle, which sits below loft. Spin is backspin in rpm.
export const clubs = {
  Driver: { label: 'Dr', range: 230, loft: 10.5, launch: 12.5, spin: 2600, bounce: 0.26, retain: 0.46, curve: 1, drag: 0.0024, lift: 0.0074, wood: true },
  '3 Wood': { label: '3W', range: 210, loft: 15, launch: 13.2, spin: 3600, bounce: 0.23, retain: 0.42, curve: 0.92, drag: 0.0027, lift: 0.0072, wood: true },
  '5 Wood': { label: '5W', range: 190, loft: 18, launch: 14.5, spin: 4300, bounce: 0.21, retain: 0.39, curve: 0.84, drag: 0.003, lift: 0.0066, wood: true },
  '4 Iron': { label: '4i', range: 175, loft: 24, launch: 16.2, spin: 4800, bounce: 0.19, retain: 0.33, curve: 0.76, drag: 0.0042, lift: 0.0054, wood: false },
  '5 Iron': { label: '5i', range: 165, loft: 27, launch: 17.2, spin: 5400, bounce: 0.18, retain: 0.32, curve: 0.7, drag: 0.0045, lift: 0.0052, wood: false },
  '6 Iron': { label: '6i', range: 155, loft: 30, launch: 18.2, spin: 6000, bounce: 0.175, retain: 0.31, curve: 0.64, drag: 0.0048, lift: 0.005, wood: false },
  '7 Iron': { label: '7i', range: 145, loft: 34, launch: 19.4, spin: 6800, bounce: 0.17, retain: 0.3, curve: 0.58, drag: 0.0051, lift: 0.0054, wood: false },
  '8 Iron': { label: '8i', range: 132, loft: 38, launch: 21, spin: 7600, bounce: 0.16, retain: 0.29, curve: 0.52, drag: 0.0055, lift: 0.0046, wood: false },
  '9 Iron': { label: '9i', range: 120, loft: 42, launch: 22.6, spin: 8400, bounce: 0.155, retain: 0.28, curve: 0.48, drag: 0.0059, lift: 0.0044, wood: false },
  PW: { label: 'PW', range: 105, loft: 46, launch: 24.5, spin: 9200, bounce: 0.15, retain: 0.27, curve: 0.42, drag: 0.0064, lift: 0.0042, wood: false },
  SW: { label: 'SW', range: 82, loft: 56, launch: 28, spin: 10400, bounce: 0.14, retain: 0.25, curve: 0.36, drag: 0.0072, lift: 0.0038, wood: false },
  LW: { label: 'LW', range: 62, loft: 60, launch: 30.5, spin: 11200, bounce: 0.13, retain: 0.23, curve: 0.3, drag: 0.008, lift: 0.0036, wood: false },
  Putter: { label: 'Pt', range: 32, loft: 3, launch: 0, spin: 0, bounce: 0, retain: 1, curve: 0, drag: 0, lift: 0, wood: false },
}
export type Chip = 'Pitch' | 'Bump & run'
export const chipRange = 40
const chips = {
  Pitch: { launch: 32, bounce: 0.07, retain: 0.16, spin: 9800, drag: 0.0074, lift: 0.0072 },
  'Bump & run': { launch: 11, bounce: 0.13, retain: 0.58, spin: 700, drag: 0.0026, lift: 0.0022 },
}
export const isWood = (club: Club) => clubs[club].wood
export const isWedge = (club: Club) => club === 'PW' || club === 'SW' || club === 'LW'
const spinUnit = (rpm: number) => rpm / 8500
export const firmness: Record<Firmness, { bounce: number; roll: number }> = {
  Soft: { bounce: 0.7, roll: 0.75 },
  Medium: { bounce: 1, roll: 1 },
  Firm: { bounce: 1.3, roll: 1.25 },
}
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
  pure?: boolean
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
  if (isWedge(club) && chip === 'Bump & run') return Math.min(34, clubs[club].range * 0.42)
  const wedge = isWedge(club)
  const loss = surface === 'Sand' ? (wedge ? 0.8 : 0.33)
    : surface === 'Rough' ? (wedge ? 0.96 : 0.8) : 1
  return clubs[club].range * loss
}

const bag: Club[] = ['LW', 'SW', 'PW', '9 Iron', '8 Iron', '7 Iron', '6 Iron', '5 Iron', '4 Iron', '5 Wood', '3 Wood', 'Driver']

// Closest carry wins. The putter is only for the green, or the fringe within 10 m.
export function suggest(surface: Lie, metres: number, h?: Hole, at?: Point): Club {
  if (surface === 'Green') return 'Putter'
  if (h && at && surface !== 'Sand' && surface !== 'Water' && surface !== 'Out' && greenGap(h, at) <= 10) return 'Putter'
  if (surface === 'Sand') return metres <= clubs.LW.range * 0.8 ? 'LW' : 'SW'
  let best: Club = 'Driver'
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
  const reach = clubs.Driver.range
  if (!route || distance(ball) <= reach + 20) return { x: 0, y: 0 }
  let best = { x: 0, y: 0 }, gap = Infinity
  for (const p of route) {
    if (p.y >= ball.y - 40) continue
    const d = Math.abs(distance(p, ball) - reach * 0.95)
    if (d < gap) { gap = d; best = p }
  }
  return best
}

export type Swing = { depth: number; power: number; direction: Point; strike: boolean; dx: number }

export const turn = (d: Point, angle: number): Point => ({
  x: d.x * Math.cos(angle) - d.y * Math.sin(angle), y: d.x * Math.sin(angle) + d.y * Math.cos(angle),
})

export function swing(previous: Swing | null, dx: number, dy: number, max: number, club: Club, ball: Point, h?: Hole, aim?: Point | null): Swing | null {
  // Freeze aim and power at the bottom of the backswing. A short reversal
  // absorbs touch jitter; lifting without a forward stroke cancels.
  if (previous && dy < previous.depth - 3) {
    const threshold = Math.max(7, Math.min(64, previous.depth * 0.45))
    return { ...previous, strike: previous.depth - dy >= threshold }
  }
  const depth = Math.max(previous?.depth ?? 0, dy)
  if (depth < 10) return null
  const ratio = Math.min(1, (depth - 4) / max)
  const power = club === 'Putter' || isWedge(club) ? ratio ** 2 : ratio
  const angle = heading(ball, h, aim) + Math.max(-1.25, Math.min(1.25, dx / max * 0.7))
  return { depth, power, direction: { x: Math.sin(angle), y: -Math.cos(angle) }, strike: false, dx }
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

export type Options = { curve?: number; chip?: Chip | null; contact?: 'clean' | 'thin' | 'fat'; mishit?: number }
export const loftOf = (club: Club, chip?: Chip | null) => isWedge(club) && chip ? chips[chip].launch : clubs[club].launch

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

function hangTime(loft: number, spin: number, speed: number, drag: number, lift: number) {
  const loftRad = loft * Math.PI / 180, dt = 1 / (fps * 2)
  let z = 0, vy = -speed * Math.cos(loftRad), vz = speed * Math.sin(loftRad)
  for (let step = 0; step < 16 / dt; step++) {
    const flown = fly(0, vy, vz, 0, spin, drag, lift, dt, pinWind)
    vy = flown.vy
    vz = flown.vz
    z += vz * dt
    if (z <= 0 && step > 2) return Math.max(0.3, step * dt)
  }
  return 16
}

// Drag and lift follow the air the ball is moving through. Wind is that air's
// velocity, a little stronger higher up, so a breeze moves a long drive more
// than a short wedge without wiping the short shot out.
function fly(vx: number, vy: number, vz: number, z: number, spin: number, drag: number, lift: number, dt: number, wind: Point) {
  const air = 0.82 + Math.min(0.18, Math.max(0, z) / 46)
  const rx = vx - wind.x * air, ry = vy - wind.y * air, rz = vz
  const speed = Math.hypot(rx, ry, rz) || 1e-6
  vx -= rx * drag * speed * dt
  vy -= ry * drag * speed * dt
  vz -= rz * drag * speed * dt
  // Backspin lift follows the ball's own flight, so a tailwind does not steal the climb.
  const pace = Math.hypot(vx, vy, vz) || 1e-6
  const flat = Math.hypot(vx, vy) || 1e-6
  const ax = vy / flat, ay = -vx / flat
  let lx = ay * vz, ly = -ax * vz, lz = ax * vy - ay * vx
  const length = Math.hypot(lx, ly, lz) || 1
  const magnus = lift * spin * pace * pace
  vx += lx / length * magnus * dt
  vy += ly / length * magnus * dt
  vz += lz / length * magnus * dt
  vz -= gravity * dt
  return { vx, vy, vz }
}

export function simulate(h: Hole, start: Point, club: Club, direction: Point, power: number, options: Options = {}): Shot {
  const { curve = 0, chip, contact = 'clean', mishit = 0 } = options
  const base = clubs[club]
  const chipSpec = isWedge(club) && chip ? chips[chip] : null
  const spec = chipSpec ?? base
  const { bounce, drag } = spec
  // A thin strike comes out low with little spin and runs on; a fat one dies.
  const thin = contact === 'thin' ? 0.4 + 0.6 * mishit : 0
  const fat = contact === 'fat' ? 0.4 + 0.6 * mishit : 0
  const loft = (chipSpec ? chipSpec.launch : base.launch) * (1 - 0.5 * thin)
  const spin = spinUnit(chipSpec ? chipSpec.spin : base.spin) * (1 - 0.6 * thin) * (1 - 0.4 * fat)
  const lift = spec.lift * (1 - 0.3 * thin)
  const retain = Math.min(0.8, spec.retain * (1 + 0.5 * thin) * (1 - 0.35 * fat))
  const green = firmness[h.firmness]
  const surface = lie(h, start)
  const carry = range(club, surface, start, chip) * power
  const speed = loft ? launchSpeed(loft, spin, Math.max(0.4, carry), drag, lift)
    : Math.sqrt(2 * brake.Green * carry)
  // Size the curve to the shot so the same miss bends each club predictably.
  const hang = curve && loft ? hangTime(loft, spin, speed, drag, lift) : 1
  const bend = curve * clubs[club].curve * 0.16 * carry * 2 / (hang * hang)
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
        vx += side.x * bend * dt
        vy += side.y * bend * dt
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
        const check = club === 'Putter' ? 1 : (1 + spin * 0.6) * (1 - 0.2 * thin) / (ground === 'Green' ? green.roll : 1)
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

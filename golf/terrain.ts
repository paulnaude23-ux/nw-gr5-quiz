import { area, greenGap, lie, type Hole, type Point } from './course.ts'

// Hole files store the outline, bunkers, water and the green slope.
// They do not include a surveyed elevation grid, so the mesh is built from that
// layout and the slope the putt already uses. Shot results stay on the flat sim.
export function terrainHeight(h: Hole, x: number, y: number) {
  const surface = lie(h, { x, y })
  const green = Math.max(0, 1 - greenGap(h, { x, y }) / 10)
  let z = roll(x, y) * (1 - green * 0.85)
  z += (h.slope.x * x + h.slope.y * y) * 0.07 * green
  const bowl = sandBowl(h, x, y)
  const pond = waterBowl(h, x, y)
  z -= 0.52 * bowl
  z -= 0.58 * pond
  if (surface === 'Green') z += 0.03
  else if (surface === 'Tee') z += 0.05
  z += bunkerLip(h, x, y)
  z += waterBank(h, x, y)
  return z
}

// Soften the drop into sand so the face reads as a slope, not a cut cliff.
function sandBowl(h: Hole, x: number, y: number) {
  if (lie(h, { x, y }) === 'Sand') return 1
  const gap = sandGap(h, { x, y })
  if (gap >= 1.45) return 0
  const t = 1 - gap / 1.45
  return t * t * (3 - 2 * t)
}

function waterBowl(h: Hole, x: number, y: number) {
  if (lie(h, { x, y }) === 'Water') return 1
  const gap = waterGap(h, { x, y })
  if (gap >= 1.1) return 0
  const t = 1 - gap / 1.1
  return t * t * (3 - 2 * t)
}

// Raised grass around a bunker. The sand itself stays down in the bowl.
export function bunkerLip(h: Hole, x: number, y: number) {
  const gap = sandGap(h, { x, y })
  if (gap <= 0 || gap > 2.8) return 0
  const bell = Math.sin(Math.min(1, gap / 2.6) * Math.PI)
  return 0.58 * bell
}

// A low grassy bank so the pond sits below the shoreline.
export function waterBank(h: Hole, x: number, y: number) {
  const gap = waterGap(h, { x, y })
  if (gap <= 0 || gap > 2.6) return 0
  const t = 1 - gap / 2.6
  return 0.16 * t * t * (3 - 2 * t)
}

export function waterGap(h: Hole, p: Point) {
  if (lie(h, p) === 'Water') return 0
  if (h.map) {
    let gap = Infinity
    for (const shape of h.map.water) {
      const pts = shape.points
      for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2)
        gap = Math.min(gap, segmentGap(p, pts[j], pts[j + 1], pts[i], pts[i + 1]))
    }
    return gap
  }
  let gap = Infinity
  for (const [x, y, rx, ry, angle] of h.water) {
    const c = Math.cos(angle), s = Math.sin(angle)
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2
      const lx = Math.cos(a) * rx, ly = Math.sin(a) * ry
      gap = Math.min(gap, Math.hypot(p.x - (x + lx * c - ly * s), p.y - (y + lx * s + ly * c)))
    }
  }
  return gap
}

export function sandGap(h: Hole, p: Point) {
  if (lie(h, p) === 'Sand') return 0
  if (h.map) {
    let gap = Infinity
    for (const shape of h.map.sand) {
      const pts = shape.points
      for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2)
        gap = Math.min(gap, segmentGap(p, pts[j], pts[j + 1], pts[i], pts[i + 1]))
    }
    return gap
  }
  let gap = Infinity
  for (const [x, y, rx, ry, angle] of h.sand) {
    const c = Math.cos(angle), s = Math.sin(angle)
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2
      const lx = Math.cos(a) * rx, ly = Math.sin(a) * ry
      gap = Math.min(gap, Math.hypot(p.x - (x + lx * c - ly * s), p.y - (y + lx * s + ly * c)))
    }
  }
  return gap
}

function segmentGap(p: Point, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / len)) : 0
  return Math.hypot(p.x - (ax + dx * t), p.y - (ay + dy * t))
}

function roll(x: number, y: number) {
  return Math.sin(x * 0.031 + y * 0.017) * 0.22
    + Math.sin(x * 0.011 - y * 0.023) * 0.16
    + Math.cos((x + y) * 0.007) * 0.1
}

export function courseBounds(h: Hole) {
  const [l, t, r, b] = area(h)
  const pad = 48
  return { left: l - pad, top: t - pad, right: r + pad, bottom: b + pad }
}

import { course as lakeCourse } from './benoni-lake.ts'
import { course as minesCourse } from './state-mines.ts'

export type Point = { x: number; y: number }
export type Lie = 'Tee' | 'Fairway' | 'Rough' | 'Sand' | 'Green' | 'Water' | 'Out'
export type Oval = [x: number, y: number, rx: number, ry: number, rotation: number]
type Bend = [x: number, y: number, width: number]
export type Hole = {
  name: string
  par: number
  tee: Point
  wind: Point
  slope: Point
  fairway: Bend[]
  water: Oval[]
  sand: Oval[]
  bounds: number
  firmness: Firmness
  trees?: Tree[]
  map?: CourseMap
  markers?: number[]
}

export type Firmness = 'Soft' | 'Medium' | 'Firm'
const firmnesses: Firmness[] = ['Soft', 'Medium', 'Firm']

export type Box = [left: number, top: number, right: number, bottom: number]
export type Ring = { points: number[]; box: Box }
export type Tree = { x: number; y: number; r: number; kind: string }

// Collision shape of a tree, matching the sprite drawn for it.
export function canopy(t: Tree) {
  if (t.kind === 'pine') return { r: t.r * 0.6, low: 0, high: t.r * 3 }
  if (t.kind === 'bush') return { r: t.r * 0.75, low: 0, high: t.r * 0.8 }
  return { r: t.r * 0.7, low: t.r * 0.45, high: t.r * 1.8 }
}
export type CourseMap = {
  number: number
  green: Ring[]
  fairway: Ring[]
  sand: Ring[]
  water: Ring[]
  tees: Ring[]
  trees: Tree[]
  area: Box
  route: Point[]
}
export type MappedCourse = {
  name: string
  holes: {
    hole: number; par: number; tee: number[]
    green: number[][]; fairway: number[][]; bunker: number[][]; water: number[][]
    tees: number[][]
    trees: [number, number, number, string][]
  }[]
}

export const pin = { x: 0, y: 0 }
export const green: Oval = [0, 1, 15, 12, -0.25]
export const distance = (a: Point, b: Point = pin) => Math.hypot(a.x - b.x, a.y - b.y)
export const polar = (degrees: number, length = 1) => ({
  x: Math.cos(degrees * Math.PI / 180) * length,
  y: Math.sin(degrees * Math.PI / 180) * length,
})

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function hole(name: string, length: number, teeX: number, speed: number, wind: number,
  slope: number, bends: Bend[], water: Oval[], sand: Oval[]): Hole {
  // Densely spaced discs define both the painted cut and the playable lie.
  const path: Bend[] = [[0, 2, 21], ...bends, [teeX, length - 21, 10]]
  const fairway: Bend[] = []
  for (let i = 1; i < path.length; i++) {
    const [x, y, r] = path[i - 1]
    const [dx, dy, dr] = path[i].map((v, j) => v - path[i - 1][j])
    const steps = Math.ceil(Math.hypot(dx, dy) / 1.5)
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      fairway.push([x + dx * t, y + dy * t, r + dr * t])
    }
  }
  const bounds = Math.max(59, ...path.map(([x]) => Math.abs(x) + 36))
  const tee = { x: teeX, y: length }
  return {
    name, par: length > 200 ? 4 : 3, tee,
    wind: polar(wind, speed), slope: polar(slope, 0.45), fairway, water, sand, bounds,
    firmness: firmnesses[Math.abs(Math.round(wind)) % 3],
  }
}

const planted = new WeakMap<Bend[], Tree[]>()
export function treesOf(h: Hole): Tree[] {
  if (h.trees) return h.trees
  let trees = planted.get(h.fairway)
  if (trees) return trees
  trees = []
  const { bounds, tee, fairway } = h
  const rand = randomSource(Math.floor(tee.y * 97 + tee.x * 13))
  const left = -bounds - 45, top = -81, width = -2 * left, height = tee.y + 156
  for (let i = 0; i < 920; i++) {
    const x = left + rand() * width, y = top + rand() * height
    const r = 2 + rand() * 4.2
    if (distance({ x, y }, tee) < 11 + r || Math.abs(Math.abs(x) - bounds) < r) continue
    if (fairway.some(([fx, fy, fr]) => Math.hypot(x - fx, y - fy) < fr + 5 + r)) continue
    if ([...h.water, ...h.sand].some(([cx, cy, rx, ry, a]) => inside({ x, y }, [cx, cy, rx + r, ry + r, a]))) continue
    trees.push({ x, y, r, kind: 'pine' })
  }
  planted.set(fairway, trees)
  return trees
}

export const practiceHole = hole('Practice', 128, -6, 2, -25, 30,
  [[-7, 37, 15], [4, 77, 22]], [], [])

// One tee and a wide, calm fairway with distance markers.
export const rangeHole: Hole = {
  ...hole('Range', 270, 0, 0, 0, 0, [[0, 40, 46], [0, 200, 46], [0, 236, 24]], [], []),
  wind: { x: 0, y: 0 }, slope: { x: 0, y: 0 }, bounds: 90, firmness: 'Medium', markers: [50, 100, 150, 200, 230],
}

export function dailyHole(day: string) {
  const rand = randomSource(Number(day.replaceAll('-', '')))
  // Skip the highly correlated first outputs for consecutive date seeds.
  for (let i = 0; i < 4; i++) rand()
  const length = Math.round(105 + rand() * 170)
  const side = rand() > 0.5 ? 1 : -1
  const bend = (10 + rand() * 26) * side
  return hole('Daily Hole', length, Math.round(rand() * 36 - 18), 2 + Math.floor(rand() * 5),
    rand() * 360, rand() * 360,
    [[bend * 0.45, length * 0.26, 17], [bend, length * 0.52, 24], [bend * 0.65, length * 0.72, 18]],
    [[-side * 23, length * (0.41 + rand() * 0.18), 26, length * 0.22, side * 0.23]],
    [[-side * 16, 10, 6, 10, -side * 0.6], [side * 17, -4, 5, 10, -side * 0.35],
      [bend + side * 18, length * 0.51, 7, 9 + rand() * 9, side * 0.4]])
}

export function inside(p: Point, [x, y, rx, ry, angle]: Oval) {
  const c = Math.cos(angle), s = Math.sin(angle)
  return (((p.x - x) * c + (p.y - y) * s) / rx) ** 2 +
    (((p.y - y) * c - (p.x - x) * s) / ry) ** 2 <= 1
}

export function ring(points: number[]): Ring {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i += 2) {
    box[0] = Math.min(box[0], points[i]); box[2] = Math.max(box[2], points[i])
    box[1] = Math.min(box[1], points[i + 1]); box[3] = Math.max(box[3], points[i + 1])
  }
  return { points, box }
}

export function within(p: Point, { points: r, box }: Ring) {
  if (p.x < box[0] || p.x > box[2] || p.y < box[1] || p.y > box[3]) return false
  let hit = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1]
    if ((yi > p.y) !== (yj > p.y) && p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

export const onGreen = (h: Hole, p: Point) => h.map ? h.map.green.some(r => within(p, r)) : inside(p, green)
export const greenBox = (h: Hole): Box => h.map ? h.map.green[0].box : [-15, -12, 15, 13]
export const area = (h: Hole): Box => h.map?.area ?? [-h.bounds, -36, h.bounds, h.tee.y + 30]

// Sample the middle of the fairway so long shots can follow a dogleg.
function fairwayRoute(fairway: Ring[], tee: Point) {
  const route: Point[] = [pin]
  for (let y = 20; y < tee.y - 20; y += 10) {
    let sum = 0, count = 0
    for (const r of fairway) {
      if (y < r.box[1] || y > r.box[3]) continue
      for (let x = r.box[0]; x <= r.box[2]; x += 1) if (within({ x, y }, r)) { sum += x; count++ }
    }
    if (count) route.push({ x: sum / count, y })
  }
  route.push(tee)
  return route
}

export type CourseId = 'state-mines' | 'benoni-lake'
export type Course = { id: CourseId; name: string; short: string; holes: Hole[] }

function mappedHoles(course: MappedCourse, short: string): Hole[] {
  return course.holes.map(m => {
    const tee = { x: m.tee[0], y: m.tee[1] }
    const green = m.green.map(ring), fairway = m.fairway.map(ring), sand = m.bunker.map(ring)
    const water = m.water.map(ring), tees = m.tees.map(ring)
    const trees = m.trees.map(([x, y, r, kind]) => ({ x, y, r: Math.min(r, 6) * 0.75, kind }))
    const boxes = [...green, ...fairway, ...sand, ...tees].map(r => r.box)
    const box: Box = [
      Math.min(-30, ...boxes.map(b => b[0])) - 32,
      Math.min(-20, ...boxes.map(b => b[1])) - 24,
      Math.max(30, ...boxes.map(b => b[2])) + 32,
      Math.max(tee.y, ...boxes.map(b => b[3])) + 20,
    ]
    const rand = randomSource(m.hole * 7919)
    rand()
    return {
      name: `${short} ${m.hole}`, par: m.par, tee, firmness: firmnesses[(m.hole * 2) % 3],
      wind: polar(rand() * 360, 3 + Math.floor(rand() * 4)), slope: polar(rand() * 360, 0.45),
      fairway: [], water: [], sand: [], trees, bounds: Math.max(-box[0], box[2]),
      map: { number: m.hole, green, fairway, sand, water, tees, trees, area: box, route: fairwayRoute(fairway, tee) },
    }
  })
}

export const courses: Record<CourseId, Course> = {
  'state-mines': { id: 'state-mines', name: minesCourse.name, short: 'State Mines', holes: mappedHoles(minesCourse, 'State Mines') },
  'benoni-lake': { id: 'benoni-lake', name: lakeCourse.name, short: 'Benoni Lake', holes: mappedHoles(lakeCourse, 'Benoni Lake') },
}
export const courseIds = Object.keys(courses) as CourseId[]
export const courseName = courses['state-mines'].name
export const stateMines = courses['state-mines'].holes
export const benoniLake = courses['benoni-lake'].holes
export const holes = stateMines.slice(0, 9)
export const backNine = stateMines.slice(9)
export type Round = 'front' | 'back' | 'full'
export const roundsOf = (id: CourseId): Record<Round, Hole[]> => {
  const all = courses[id].holes
  return { front: all.slice(0, 9), back: all.slice(9), full: all }
}
export const rounds: Record<Round, Hole[]> = roundsOf('state-mines')

function segmentGap(p: Point, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / len)) : 0
  return Math.hypot(p.x - (ax + dx * t), p.y - (ay + dy * t))
}

// Distance to the green edge. On the green this is 0.
export function greenGap(h: Hole, p: Point) {
  if (onGreen(h, p)) return 0
  if (h.map) {
    let gap = Infinity
    for (const shape of h.map.green) {
      const pts = shape.points
      for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2)
        gap = Math.min(gap, segmentGap(p, pts[j], pts[j + 1], pts[i], pts[i + 1]))
    }
    return gap
  }
  const [x, y, rx, ry, angle] = green
  const c = Math.cos(angle), s = Math.sin(angle)
  let gap = Infinity
  for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2
    const lx = Math.cos(a) * rx, ly = Math.sin(a) * ry
    gap = Math.min(gap, Math.hypot(p.x - (x + lx * c - ly * s), p.y - (y + lx * s + ly * c)))
  }
  return gap
}

export function lie(h: Hole, p: Point): Lie {
  const m = h.map
  if (m) {
    const [l, t, r, b] = m.area
    if (p.x < l || p.x > r || p.y < t || p.y > b) return 'Out'
    if (m.sand.some(s => within(p, s))) return 'Sand'
    if (m.tees.some(s => within(p, s))) return 'Tee'
    if (m.green.some(s => within(p, s))) return 'Green'
    if (m.fairway.some(s => within(p, s))) return 'Fairway'
    if (m.water.some(s => within(p, s))) return 'Water'
    return 'Rough'
  }
  if (Math.abs(p.x) > h.bounds || p.y < -36 || p.y > h.tee.y + 30) return 'Out'
  if (inside(p, green)) return 'Green'
  if (h.water.some(o => inside(p, o))) return 'Water'
  if (h.sand.some(o => inside(p, o))) return 'Sand'
  if (inside(p, [h.tee.x, h.tee.y, 7, 4, 0])) return 'Tee'
  if (h.fairway.some(([x, y, r]) => (p.x - x) ** 2 + (p.y - y) ** 2 <= r * r)) return 'Fairway'
  return 'Rough'
}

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
  return {
    name, par: length > 200 ? 4 : 3, tee: { x: teeX, y: length },
    wind: polar(wind, speed), slope: polar(slope, 0.31), fairway, water, sand,
    bounds: Math.max(59, ...path.map(([x]) => Math.abs(x) + 36)),
  }
}

export const holes = [
  hole('Pine Hollow', 128, -6, 2, -25, 30,
    [[-7, 37, 15], [4, 77, 22]], [[34, 48, 23, 32, 0.45]],
    [[-16, 10, 6, 10, -0.5], [16, -7, 5, 8, -0.6], [-19, 68, 6, 12, 0.2]]),
  hole('Crescent Bay', 241, 12, 4, 165, 132,
    [[-12, 46, 19], [-39, 114, 23], [-17, 166, 20]], [[16, 110, 34, 61, 0.08]],
    [[14, 12, 9, 5, -0.65], [-49, 82, 6, 14, 0.4], [-16, -8, 5, 9, -0.6]]),
  hole('Skipstone', 91, 14, 3, 70, -76,
    [[0, 27, 18], [12, 61, 14]], [[-14, 41, 49, 13, 0.2]],
    [[17, 7, 5, 10, 0.65], [-17, 8, 6, 7, 0.3]]),
  hole('Highland Bend', 282, -22, 5, -114, 174,
    [[27, 60, 17], [42, 114, 26], [7, 194, 18]], [[-23, 115, 39, 60, 0.4]],
    [[-3, 16, 10, 4, -0.3], [56, 131, 8, 16, 0.4], [5, 167, 9, 15, -0.3]]),
  hole('Sand Dollar', 156, 0, 3, 12, -30,
    [[14, 54, 22], [-12, 100, 23]], [],
    [[-19, 1, 6, 14, -0.4], [12, 14, 12, 6, -0.55], [-5, 54, 9, 19, 0.4], [8, 108, 8, 14, 0.4]]),
  hole('Twin Lakes', 256, -15, 6, -45, 80,
    [[-26, 65, 22], [9, 146, 24], [-10, 210, 18]], [[26, 57, 33, 46, -0.35], [-32, 162, 27, 44, 0.3]],
    [[-14, 13, 7, 6, 0.6], [27, 135, 7, 16, 0.25]]),
  hole('The Island', 118, -9, 4, 135, 218,
    [[1, 34, 18], [-12, 79, 23]], [[0, 42, 62, 18, -0.12], [-36, 4, 16, 45, 0.18], [36, 0, 17, 48, -0.2]],
    [[7, 16, 9, 4, -0.27]]),
  hole('Switchback', 304, 17, 5, 56, -155,
    [[27, 68, 21], [-28, 159, 25], [-8, 232, 21]], [[37, 172, 44, 67, -0.22]],
    [[-16, 10, 6, 12, -0.6], [18, -3, 6, 9, 0.4], [-4, 92, 9, 13, 0.75], [-39, 183, 8, 14, -0.25]]),
  hole('Sunset Ridge', 185, 18, 4, -165, 61,
    [[-15, 48, 20], [18, 118, 23]], [[36, 42, 32, 39, 0.32], [-31, 128, 24, 42, -0.3]],
    [[-12, 14, 10, 5, 0.6], [14, -11, 6, 9, -0.75], [0, 107, 7, 14, -0.3]]),
]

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

export function lie(h: Hole, p: Point): Lie {
  if (Math.abs(p.x) > h.bounds || p.y < -36 || p.y > h.tee.y + 30) return 'Out'
  if (inside(p, green)) return 'Green'
  if (h.water.some(o => inside(p, o))) return 'Water'
  if (h.sand.some(o => inside(p, o))) return 'Sand'
  if (inside(p, [h.tee.x, h.tee.y, 7, 4, 0])) return 'Tee'
  if (h.fairway.some(([x, y, r]) => (p.x - x) ** 2 + (p.y - y) ** 2 <= r * r)) return 'Fairway'
  return 'Rough'
}

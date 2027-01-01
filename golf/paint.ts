import { area, distance, green, greenBox, inside, lie, onGreen, randomSource, treesOf, within, type CourseMap, type Hole, type Oval, type Point, type Ring } from './course'
import { ballRadius, cupRadius, heading, metres, simulate, type Chip, type Frame, type Impact, type Swing, type Club, range } from './physics'
import { projection, type Camera } from './camera'
import { drawBall, drawClub, jacarandaSprite, leafSprite, pineSprite, rockSprite, shaded } from './sprites'
import { lightOf, type Light } from './lighting'
import { sweet } from './skill'

type Context = CanvasRenderingContext2D
const tau = Math.PI * 2

function oval(c: Context, color: string, x: number, y: number, rx: number, ry = rx, rotation = 0) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, rotation, 0, tau)
  c.fillStyle = color
  c.fill()
}

function line(c: Context, color: string, width: number, ...points: number[]) {
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function clipOval(c: Context, o: Oval) {
  c.beginPath()
  c.ellipse(...o, 0, tau)
  c.clip()
}

function trace(c: Context, rings: Ring[]) {
  c.beginPath()
  for (const { points: r } of rings) {
    c.moveTo(r[0], r[1])
    for (let i = 2; i < r.length; i += 2) c.lineTo(r[i], r[i + 1])
    c.closePath()
  }
}

function fillRings(c: Context, rings: Ring[], color: string, edge?: string, width = 0) {
  if (!rings.length) return
  trace(c, rings)
  if (edge) {
    c.lineJoin = 'round'
    c.strokeStyle = edge
    c.lineWidth = width
    c.stroke()
  }
  c.fillStyle = color
  c.fill()
}

// Shade the inside of a ring by stroking inward under a clip.
function inset(c: Context, r: Ring, color: string, width: number) {
  c.save()
  trace(c, [r])
  c.clip()
  c.lineJoin = 'round'
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
  c.restore()
}


function paintMap(c: Context, m: CourseMap, rand: () => number) {
  const [l, t, r, b] = m.area
  for (const w of m.water) {
    fillRings(c, [w], '#2a6d84', '#6d8a4e', 2.8)
    inset(c, w, '#1d556c', 12)
    inset(c, w, '#2f7f96', 6.5)
    inset(c, w, '#4aa3ad', 2.4)
    c.save()
    trace(c, [w])
    c.clip()
    c.globalAlpha = 0.18
    c.fillStyle = '#d5f4f2'
    const [x0, y0, x1, y1] = w.box
    for (let i = 0; i < 18; i++) oval(c, '#e7fbff', x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0), 0.4 + rand() * 1.6, 0.12)
    c.globalAlpha = 1
    c.restore()
  }
  // A longer first cut sits between the fairway and the rough.
  for (const f of m.fairway) {
    trace(c, [f])
    c.lineJoin = 'round'
    c.strokeStyle = '#5a8c40'
    c.lineWidth = 9
    c.stroke()
  }
  fillRings(c, m.fairway, '#86b84e', '#6e9a40', 1.6)
  if (m.fairway.length) {
    c.save()
    trace(c, m.fairway)
    c.clip()
    for (let y = t, band = 0; y < b; y += 8, band++) {
      c.fillStyle = band % 2 ? '#c6e27a4a' : '#457a3468'
      c.fillRect(l, y, r - l, 8)
      c.fillStyle = band % 2 ? '#f4ffc828' : '#2a522018'
      c.fillRect(l, y + 1.4, r - l, 1.2)
    }
    c.restore()
    for (const f of m.fairway) inset(c, f, '#97c85c', 1.1)
  }
  for (const g of m.green) {
    trace(c, [g])
    c.lineJoin = 'round'
    c.strokeStyle = '#6aa344'
    c.lineWidth = 5.2
    c.stroke()
  }
  fillRings(c, m.green, '#b7dc70', '#7fb24c', 1.4)
  for (const g of m.green) {
    inset(c, g, '#c8e888', 1.4)
    c.save()
    trace(c, [g])
    c.clip()
    const [x0, y0, x1, y1] = g.box
    for (let i = 0; i < 80; i++) oval(c, i % 2 ? '#e4f6a228' : '#5a9a3820', x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0), 0.35 + rand() * 0.8, 0.18)
    c.restore()
  }
  fillRings(c, m.tees, '#7db552', '#5e9440', 1.6)
  for (const s of m.sand) paintBunker(c, s, rand)
}

function paintBunker(c: Context, s: Ring, rand: () => number) {
  // Pale sand, a grassy lip, a shaded inner wall, and fine rake marks.
  fillRings(c, [s], '#d8c49a', '#8eab58', 3.4)
  inset(c, s, '#c4a878', 2.1)
  inset(c, s, '#8a684288', 0.85)
  c.save()
  trace(c, [s])
  c.clip()
  const [x0, y0, x1, y1] = s.box
  c.fillStyle = '#e4d2aa'
  c.fillRect(x0, y0, x1 - x0, y1 - y0)
  c.strokeStyle = '#cbb892'
  c.lineWidth = 0.16
  for (let y = y0; y < y1; y += 0.48) {
    c.beginPath()
    c.moveTo(x0, y)
    for (let x = x0; x <= x1; x += 1.1) c.lineTo(x, y + Math.sin(x * 0.85 + y * 1.4) * 0.1)
    c.stroke()
  }
  const grains = Math.max(70, Math.round((x1 - x0) * (y1 - y0) * 1.4))
  for (let i = 0; i < grains; i++) {
    oval(c, i % 3 ? '#f4e8cc66' : '#a8885848', x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0), 0.05 + rand() * 0.07)
  }
  c.restore()
}

function scatter(c: Context, h: Hole, rand: () => number, left: number, top: number, width: number, height: number, count: number, fine: boolean) {
  c.lineCap = 'round'
  for (let i = 0; i < count; i++) {
    const x = left + rand() * width, y = top + rand() * height
    const ground = lie(h, { x, y })
    if (ground === 'Out' || ground === 'Water') continue
    if (ground === 'Sand') {
      oval(c, i % 2 ? '#f3e6c45a' : '#9d7a4c40', x, y, 0.04 + rand() * 0.06)
      continue
    }
    const rough = ground === 'Rough'
    const tight = ground === 'Green' || ground === 'Tee'
    const blade = tight ? 0.07 + rand() * 0.12 : rough ? (fine ? 0.42 : 0.34) + rand() * (fine ? 0.5 : 0.4) : (fine ? 0.15 : 0.13) + rand() * 0.2
    const lean = (rand() - 0.5) * (rough ? 0.38 : 0.12)
    c.strokeStyle = rough ? (i % 3 ? '#e4f7a06a' : '#14382055') : tight ? (i % 2 ? '#f7ffd878' : '#35683055') : (i % 3 ? '#f0ffbc78' : '#1f4a2a4e')
    c.lineWidth = rough ? (fine ? 0.055 : 0.07) : 0.04
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + lean * 0.45, y - blade * 0.55, x + lean, y - blade)
    c.stroke()
  }
}

// A compact rounded tee box with a feathered edge.
function teeBox(c: Context, h: Hole) {
  const { x, y } = h.tee
  for (let i = 6; i >= 0; i--) {
    const grow = i * 0.18
    c.fillStyle = i ? '#7fbf4f40' : '#8fd05a'
    c.beginPath()
    c.roundRect(x - 3.2 - grow, y - 2.4 - grow, 6.4 + grow * 2, 4.8 + grow * 2, 1.4 + grow)
    c.fill()
  }
}

function treeShadow(c: Context, light: Light, x: number, y: number, r: number) {
  const len = r * light.shadow
  const dir = light.sun.x < 0.5 ? 1 : -1
  for (const [k, a] of [[1.15, '22'], [1, '33'], [0.8, '33']] as const) {
    oval(c, '#0b3a2a' + a, x + dir * len * 0.45, y + len * 0.3, (r * 0.8 + len * 0.4) * k, r * 0.65 * k, dir * 0.6)
  }
}

type Prop = { x: number; y: number; r: number; sprite: HTMLCanvasElement; dark: HTMLCanvasElement; tall: number; tree: boolean }
export type Bank = Point & { kind: 'reed' | 'rock'; phase: number }
export type Mark = Point & { kind: 'crater' | 'scuff' }

function surface(c: Context, h: Hole, rand: () => number, width: number, height: number) {
  if (h.map) paintMap(c, h.map, rand)
  else paintDaily(c, h, rand, width, height)
  for (const m of h.markers ?? []) {
    const y = h.tee.y - m
    line(c, '#fffbe7b0', 0.9, -44, y, 44, y)
    c.save()
    c.translate(0, y + 7)
    c.scale(1, 2.2)
    c.font = "400 9px 'Lilita One', sans-serif"
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#fffbe7c0'
    c.fillText(String(m), 0, 0)
    c.restore()
  }
  teeBox(c, h)
}

// Rasterize the surface once. The ground plane and overhead map share it.
export function makeCourse(h: Hole) {
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')!
  const rand = randomSource(Math.floor(251 * h.tee.y + h.wind.y * 10))
  const light = lightOf(h)
  const pad = 45
  const [l, t, r, b] = area(h)
  const left = l - pad, top = t - pad
  const width = r - l + 2 * pad, height = b - t + 2 * pad
  const density = Math.min(8, Math.floor(2800 / Math.max(width, height)))
  canvas.width = width * density
  canvas.height = height * density
  c.scale(density, density)
  c.translate(-left, -top)
  c.fillStyle = '#3a6840'
  c.fillRect(left, top, width, height)
  c.fillStyle = '#46763e'
  c.fillRect(l, t, r - l, b - t)
  for (let i = 0; i < 420; i++) {
    const x = left + rand() * width, y = top + rand() * height
    oval(c, i % 2 ? '#5a8c4630' : '#2f5a3030', x, y, 1.4 + rand() * 3.2, 0.7 + rand() * 1.6)
  }
  c.strokeStyle = '#f8f6cc96'
  c.lineWidth = 0.42
  c.setLineDash([1.3, 1.3])
  c.strokeRect(l, t, r - l, b - t)
  c.setLineDash([])
  const spread = Math.min(2, Math.max(1, width * height / 90000))
  surface(c, h, rand, width, height)
  const cache = new Map<string, [HTMLCanvasElement, HTMLCanvasElement]>()
  const sprite = (key: string, make: () => HTMLCanvasElement) => {
    let pair = cache.get(key)
    if (!pair) { const s = make(); pair = [s, shaded(s, 0.28)]; cache.set(key, pair) }
    return pair
  }
  const props: Prop[] = []
  treesOf(h).forEach((tree, i) => {
    const { x, y, r } = tree
    const v = i % 3
    let pair: [HTMLCanvasElement, HTMLCanvasElement], tall = 2
    if (tree.kind === 'pine') { pair = sprite(`pine${v}`, () => pineSprite(v)); tall = 4 }
    else if (tree.kind === 'bush') pair = sprite(`bush${v}`, () => leafSprite('bush', v))
    else if (i % 11 === 0) pair = sprite(`jac${v}`, () => jacarandaSprite(v))
    else pair = sprite(`${tree.kind === 'pine' ? 'oak' : tree.kind}${v}`, () => leafSprite(tree.kind === 'pine' ? 'oak' : tree.kind, v))
    const tallDraw = tree.kind === 'bush' ? 1.5 : tall === 4 ? 4.8 : tree.kind === 'clump' || tree.kind === 'wide' ? 2.8 : 3.4
    props.push({ x, y, r: r * 1.18, sprite: pair[0], dark: pair[1], tall: tallDraw, tree: true })
    treeShadow(c, light, x, y, r)
  })
  // Extra trees just off the fairway make a corridor without changing where a shot can land.
  if (h.map?.route) {
    for (const p of h.map.route) {
      if (p.y < 18 || p.y > h.tee.y - 16) continue
      for (const side of [-1, 1]) {
        const at = { x: p.x + side * (15 + rand() * 5), y: p.y + (rand() - 0.5) * 4 }
        if (lie(h, at) !== 'Rough') continue
        const v = Math.floor(rand() * 3)
        const flower = rand() > 0.82
        const pair = flower ? sprite(`jac${v}`, () => jacarandaSprite(v)) : sprite(`oak${v}`, () => leafSprite('oak', v))
        const size = 3.6 + rand() * 1.5
        props.push({ ...at, r: size, sprite: pair[0], dark: pair[1], tall: flower ? 3.2 : 3.5, tree: true })
        treeShadow(c, light, at.x, at.y, size)
      }
    }
  }
  // Decorative bushes and rocks in the rough.
  for (let i = 0; i < 160 && props.length < treesOf(h).length + 60; i++) {
    const p = { x: l + rand() * (r - l), y: t + rand() * (b - t) }
    if (lie(h, p) !== 'Rough' || distance(p, h.tee) < 14 || distance(p) < 22) continue
    if ([[4, 0], [-4, 0], [0, 4], [0, -4]].some(([dx, dy]) => lie(h, { x: p.x + dx, y: p.y + dy }) !== 'Rough')) continue
    const rock = i % 3 === 0
    const pair = rock ? sprite('rock', rockSprite) : sprite(`bush${i % 2}`, () => leafSprite('bush', i % 2))
    const size = rock ? 0.6 + rand() * 0.7 : 0.8 + rand() * 0.9
    props.push({ ...p, r: size, sprite: pair[0], dark: pair[1], tall: rock ? 1.33 : 2, tree: false })
    oval(c, '#0b3a2a33', p.x + size * 0.4, p.y + size * 0.2, size, size * 0.5)
  }
  scatter(c, h, rand, l, t, r - l, b - t, Math.round(26000 * spread), false)
  c.fillStyle = light.tint
  c.fillRect(left, top, width, height)
  c.globalCompositeOperation = 'destination-out'
  for (const vertical of [true, false]) {
    const length = vertical ? height : width
    const fade = c.createLinearGradient(left, top, vertical ? left : left + width, vertical ? top + height : top)
    fade.addColorStop(0, '#000')
    fade.addColorStop(pad / length, '#0000')
    fade.addColorStop(1 - pad / length, '#0000')
    fade.addColorStop(1, '#000')
    c.fillStyle = fade
    c.fillRect(left, top, width, height)
  }
  // Hadedas wander on the fairway. A bank bird sits by the water when the hole has some.
  const birds: Point[] = []
  for (let i = 0; i < 400 && birds.length < 3; i++) {
    const p = { x: l + rand() * (r - l), y: 30 + rand() * Math.max(1, h.tee.y - 60) }
    if (lie(h, p) === 'Fairway' && birds.every(q => distance(p, q) > 25)) birds.push(p)
  }
  const banks = bankLife(h, rand)
  const shore = banks.find(b => b.kind === 'reed')
  if (shore) birds.push({ x: shore.x + 1.4, y: shore.y + 0.6 })
  return { canvas, props, birds, banks, light, density, left, top, width, height }
}

function bankLife(h: Hole, rand: () => number) {
  const banks: Bank[] = []
  const rings = h.map ? h.map.water : h.water.map(([x, y, rx, ry, a]) => {
    const points: number[] = []
    for (let i = 0; i < 28; i++) {
      const t = i / 28 * tau
      points.push(x + Math.cos(t) * rx * Math.cos(a) - Math.sin(t) * ry * Math.sin(a), y + Math.cos(t) * rx * Math.sin(a) + Math.sin(t) * ry * Math.cos(a))
    }
    return { points, box: [x - rx, y - ry, x + rx, y + ry] as [number, number, number, number] }
  })
  for (const ring of rings) {
    const pts = ring.points
    let since = 8
    for (let i = 0; i < pts.length && banks.length < 22; i += 2) {
      const a = { x: pts[i], y: pts[i + 1] }
      const b = { x: pts[(i + 2) % pts.length], y: pts[(i + 3) % pts.length] }
      const len = distance(a, b) || 1
      since += len
      if (since < 7) continue
      const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const side = lie(h, { x: mid.x + nx * 1.6, y: mid.y + ny * 1.6 }) !== 'Water' ? 1 : -1
      const p = { x: mid.x + nx * side * 1.5, y: mid.y + ny * side * 1.5 }
      const ground = lie(h, p)
      // Lakes can run far past the hole. Only dress the bank the player can see.
      if (ground !== 'Rough' && ground !== 'Fairway' && ground !== 'Tee') continue
      if (p.y < -8 || p.y > h.tee.y + 8 || Math.abs(p.x) > 55) continue
      since = 0
      banks.push({ ...p, kind: rand() > 0.72 ? 'rock' : 'reed', phase: rand() * tau })
    }
  }
  return banks
}

function paintDaily(c: Context, h: Hole, rand: () => number, width: number, height: number) {
  for (const [color, growth] of [['#5f8f42', 6.2], ['#74a848', 3.4], ['#86b84e', 0]] as const) {
    for (const [x, y, r] of h.fairway) oval(c, color, x, y, r + growth)
  }
  c.save()
  c.beginPath()
  for (const [x, y, r] of h.fairway) {
    c.moveTo(x + r, y)
    c.arc(x, y, r, 0, tau)
  }
  c.clip()
  for (let i = -100, band = 0; i < height; i += 8, band++) {
    c.fillStyle = band % 2 ? '#c6e27a4a' : '#457a3468'
    c.fillRect(-width, i, width * 2, 8)
  }
  c.restore()
  for (const [x, y, rx, ry, a] of h.sand) {
    oval(c, '#8eab58', x, y, rx + 1.15, ry + 1.15, a)
    oval(c, '#c4a878', x, y, rx + 0.45, ry + 0.45, a)
    oval(c, '#e4d2aa', x, y, rx, ry, a)
    oval(c, '#f0e2c0', x, y + 0.2, rx - 0.7, ry - 0.8, a)
    c.save()
    clipOval(c, [x, y, rx - 0.35, ry - 0.35, a])
    c.strokeStyle = '#cbb892'
    c.lineWidth = 0.16
    for (let i = -ry; i < ry; i += 0.48) {
      c.beginPath()
      c.moveTo(x - rx, y + i)
      for (let t = -rx; t <= rx; t += 1.1) c.lineTo(x + t, y + i + Math.sin(t * 0.8 + i) * 0.1)
      c.stroke()
    }
    for (let i = 0; i < 160; i++) oval(c, i % 2 ? '#f4e8cc66' : '#a8885848', x + (rand() - 0.5) * rx * 1.8, y + (rand() - 0.5) * ry * 1.8, 0.06)
    c.restore()
  }
  for (const [x, y, rx, ry, a] of h.water) {
    oval(c, '#6d8a4e', x, y, rx + 1.2, ry + 1.2, a)
    oval(c, '#1d556c', x, y, rx, ry, a)
    oval(c, '#2f7f96', x, y, rx - 1.5, ry - 1.5, a)
    oval(c, '#3d92a4', x, y, rx - 4.2, ry - 4.2, a)
  }
  oval(c, '#6aa344', 0, 1, 18.2, 15.2, green[4])
  oval(c, '#b7dc70', ...green)
  oval(c, '#c8e888', 0, 1, 14.4, 11.4, green[4])
}

// A sharper patch of the course around the ball, laid over the atlas.
export function makeDetail(h: Hole, atlas: ReturnType<typeof makeCourse>, at: Point, canvas: HTMLCanvasElement) {
  const size = 56, density = 14
  const left = at.x - size / 2, top = at.y - size * 0.7
  canvas.width = canvas.height = size * density
  const c = canvas.getContext('2d')!
  const rand = randomSource(Math.floor(at.x * 31 + at.y * 17))
  c.scale(density, density)
  c.translate(-left, -top)
  const [l, t, r, b] = area(h)
  c.fillStyle = '#3a6840'
  c.fillRect(left, top, size, size)
  c.fillStyle = '#46763e'
  c.fillRect(l, t, r - l, b - t)
  c.strokeStyle = '#f8f6cc96'
  c.lineWidth = 0.42
  c.setLineDash([1.3, 1.3])
  c.strokeRect(l, t, r - l, b - t)
  c.setLineDash([])
  surface(c, h, rand, atlas.width, atlas.height)
  for (const p of atlas.props) {
    if (Math.abs(p.x - at.x) > size || Math.abs(p.y - at.y) > size) continue
    if (p.tree) treeShadow(c, atlas.light, p.x, p.y, p.r)
    else oval(c, '#0b3a2a33', p.x + p.r * 0.4, p.y + p.r * 0.2, p.r, p.r * 0.5)
  }
  scatter(c, h, rand, left, top, size, size, 32000, true)
  c.fillStyle = atlas.light.tint
  c.fillRect(left, top, size, size)
  c.globalCompositeOperation = 'destination-in'
  const fade = c.createRadialGradient(at.x, at.y - 10, 6, at.x, at.y - 10, 26)
  fade.addColorStop(0, '#000')
  fade.addColorStop(0.55, '#000')
  fade.addColorStop(1, '#0000')
  c.fillStyle = fade
  c.fillRect(left, top, size, size)
  return { canvas, left, top, density }
}

export type Burst = { at: Point; type: Impact | 'grass'; time: number }
export type Bird = Point & { flown: number | null }

type View = {
  h: Hole
  atlas: ReturnType<typeof makeCourse>
  detail: ReturnType<typeof makeDetail> | null
  ball: Frame
  camera: Camera
  aim: Swing | null
  club: Club | null
  chip: Chip | null
  travel: number
  pose: { lag: number; alpha: number; blur: number; short: boolean }
  tempo: number | null
  origin: Point
  target: Point | null
  ghost: Frame[] | null
  trail: Frame[]
  tracer: Frame[] | null
  time: number
  shake: number
  bursts: Burst[]
  birds: Bird[]
  marks: Mark[]
  spray: number
  read: Frame[] | null
  drop: number | null
  quality: number
}

function flag(c: Context, zoom: number, time: number, cup: number, wind: number, light: Light) {
  c.save()
  oval(c, '#f0ffb9', 0, 0, cup + 1.2, cup * 0.64 + 1.2)
  oval(c, '#153f2e', 0, 0, cup, cup * 0.64)
  const scale = Math.min(1.6, Math.max(0.6, cup * 0.07, zoom * 0.04))
  c.scale(scale, scale)
  const dir = light.sun.x < 0.5 ? 1 : -1
  line(c, '#18402633', 5, 0, 0, dir * 22 * light.shadow, 8 * light.shadow)
  line(c, '#18402644', 2.5, 0, 0, dir * 22 * light.shadow, 8 * light.shadow)
  line(c, '#284b38', 3.8, 0, 0, 0, -51)
  line(c, '#ffffff', 2, -0.5, -2, -0.5, -51)
  // The pennant streams downwind and droops in a light breeze.
  const strength = Math.min(1, Math.abs(wind) / 6)
  const reach = (wind < 0 ? -1 : 1) * (10 + 22 * strength)
  const droop = (1 - strength) * 14
  const flutter = Math.sin(time * (3 + strength * 8)) * (1 + strength * 2.5)
  c.beginPath()
  c.moveTo(0, -51)
  c.quadraticCurveTo(reach * 0.4, -57 + droop * 0.4, reach, -43 + droop + flutter)
  c.quadraticCurveTo(reach * 0.4, -42 + droop * 0.4, 0, -32)
  c.closePath()
  c.fillStyle = '#ff4936'
  c.fill()
  c.strokeStyle = '#be3327'
  c.lineWidth = 1.4
  c.stroke()
  oval(c, '#ffed7c', 0, -52, 2.8)
  c.restore()
}

function hadeda(c: Context, x: number, y: number, s: number, time: number, flying: boolean, seed: number) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  if (flying) {
    const flap = Math.sin(time * 14 + seed) * 0.6
    c.fillStyle = '#5d5a4c'
    c.beginPath(); c.ellipse(0, 0, 0.5, 0.2, 0, 0, tau); c.fill()
    c.beginPath(); c.moveTo(-0.1, 0); c.lineTo(-0.9, -flap); c.lineTo(0.2, 0); c.fill()
    c.beginPath(); c.moveTo(0.1, 0); c.lineTo(0.9, -flap); c.lineTo(-0.2, 0); c.fill()
  } else {
    const peck = Math.max(0, Math.sin(time * 1.3 + seed)) * 0.25
    line(c, '#2b2a26', 0.06, -0.1, 0, -0.08, -0.4, -0.08, -0.4)
    line(c, '#2b2a26', 0.06, 0.12, 0, 0.1, -0.4)
    oval(c, '#6b6756', 0, -0.55, 0.45, 0.26)
    oval(c, '#5f7a5a', -0.08, -0.58, 0.28, 0.14)
    line(c, '#6b6756', 0.14, 0.3, -0.65, 0.5, -0.95 + peck)
    oval(c, '#6b6756', 0.52, -0.98 + peck, 0.12)
    c.strokeStyle = '#3a2a22'
    c.lineWidth = 0.06
    c.beginPath(); c.moveTo(0.6, -0.98 + peck); c.quadraticCurveTo(0.95, -0.95 + peck, 1.0, -0.65 + peck); c.stroke()
  }
  c.restore()
}

function pill(c: Context, text: string, x: number, y: number, width: number, color = '#fffbe7') {
  c.font = "850 13px 'Nunito Variable', sans-serif"
  const w = c.measureText(text).width + 18
  const lx = Math.max(w / 2 + 6, Math.min(width - w / 2 - 6, x))
  c.fillStyle = '#0f3e34e6'
  c.beginPath()
  c.roundRect(lx - w / 2, y - 12, w, 24, 12)
  c.fill()
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, lx, y + 1)
}

// Tempo gauge: the needle sweeps with the pause at the top, and the green
// zone at the top of the arc is the ideal moment to swipe up.
function tempoArc(c: Context, x: number, y: number, r: number, ms: number, time: number) {
  const span = 0.78 * Math.PI
  const at = (t: number) => {
    // Each third of the arc covers one phase, so the sweet zone sits on top.
    const k = t < sweet.from ? t / sweet.from : t < sweet.to ? 1 + (t - sweet.from) / (sweet.to - sweet.from) : 2 + Math.min(1, (t - sweet.to) / 800)
    return -Math.PI / 2 + (k / 3 - 0.5) * span
  }
  const arc = (from: number, to: number, color: string, w: number) => {
    c.strokeStyle = color
    c.lineWidth = w
    c.beginPath(); c.arc(x, y, r, at(from), at(to)); c.stroke()
  }
  const inside = ms >= sweet.from && ms <= sweet.to
  const pulse = 0.5 + 0.5 * Math.sin(time * (inside ? 22 : 9))
  c.save()
  c.lineCap = 'round'
  arc(0, 9999, '#0f3e34d9', 11)
  c.lineCap = 'butt'
  arc(0, sweet.from, '#ffb347', 6)
  arc(sweet.to, 9999, '#e8735a', 6)
  arc(sweet.from, sweet.to, `rgba(120,255,150,${(inside ? 0.35 : 0.15) + pulse * 0.3})`, 10 + pulse * (inside ? 8 : 4))
  arc(sweet.from, sweet.to, inside ? '#8dffa6' : '#3fdc72', 7)
  const a = at(ms)
  line(c, '#0f3e34', 4, x, y, x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5))
  line(c, '#fffbe7', 2, x, y, x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5))
  oval(c, '#fffbe7', x, y, 3.5)
  c.font = "900 11px 'Nunito Variable', sans-serif"
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.strokeStyle = '#0f3e34'
  c.lineWidth = 3.5
  const text = inside ? 'NOW' : ms > sweet.to ? 'LATE' : 'TEMPO'
  c.strokeText(text, x, y + 13)
  c.fillStyle = inside ? '#8dffa6' : '#fffbe7'
  c.fillText(text, x, y + 13)
  c.restore()
}

const markerColors = ['#e8553d', '#f2b51d', '#3aa860', '#2f6fd6']

export function draw(c: Context, view: View, width: number, height: number) {
  if (!width || !height) return
  const { h, atlas, detail, ball, camera, aim, club, chip, travel, pose, tempo, origin, target, ghost, trail, tracer, time, shake,
    bursts, birds, marks, spray, read, drop, quality } = view
  const light = atlas.light
  const { project, matrix, horizon } = projection(camera, width, height, shake * Math.sin(time * 170), shake * Math.cos(time * 201))
  for (const layer of detail ? [atlas, detail] : [atlas]) {
    const transform = `matrix3d(${matrix(layer.left, layer.top, layer.density).join(',')})`
    if (layer.canvas.style.transform !== transform) layer.canvas.style.transform = transform
  }
  c.clearRect(0, 0, width, height)
  const surface = lie(h, ball)
  const cup = project({ x: 0, y: 0 })
  const ground = project({ x: ball.x, y: ball.y })
  const center = project(ball)
  const cutoff = Math.max(0.30 * height, horizon + height * 0.01)
  const screen = (p: ReturnType<typeof project>) => p.depth > 0 && p.y > cutoff && p.y < height
  const wx = Math.cos(camera.yaw) * h.wind.x + Math.sin(camera.yaw) * h.wind.y
  const wy = -Math.sin(camera.yaw) * h.wind.x + Math.cos(camera.yaw) * h.wind.y
  const breeze = distance(h.wind)
  // One shared enlargement keeps the ball and the cup in proportion.
  const stance = project(origin)
  const natural = ballRadius * Math.max(0.01, project(camera).scale)
  const size = Math.min(height * 0.016, width * 0.032, Math.max(6.5, natural))
  const enlarge = size / natural

  const lakes: Oval[] = h.map
    ? h.map.water.map(({ box: [x0, y0, x1, y1] }) => [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0])
    : h.water
  const ripples = Math.max(6, Math.round(18 * quality))
  const sun = light.sun.x < 0.5 ? -1 : 1
  for (const [n, o] of lakes.entries()) {
    for (let i = 1; i <= ripples; i++) {
      const drift = Math.sin(time * 0.7 + i) * 1.4
      const x = o[0] + Math.sin(19 * i + time * 0.4) * o[2] * 0.72 + drift
      const y = o[1] + Math.cos(13 * i + time * 0.35) * o[3] * 0.72
      if (h.map ? !within({ x, y }, h.map.water[n]) : !inside({ x, y }, o)) continue
      const p = project({ x, y })
      if (!screen(p)) continue
      c.globalAlpha = 0.18 + 0.16 * Math.sin(i + time * 1.6)
      c.strokeStyle = '#d7fbff'
      c.lineWidth = 1.1
      c.beginPath()
      c.ellipse(p.x, p.y, Math.max(2, p.scale * (1.1 + 0.3 * Math.sin(time + i))), Math.max(0.6, p.scale * 0.28), 0.2, 0, tau)
      c.stroke()
      // Sparkle sits toward the sun.
      const glint = project({ x: x + sun * 0.8, y: y - 0.4 })
      c.globalAlpha = 0.25 + 0.35 * Math.max(0, Math.sin(time * 3 + i * 1.7))
      oval(c, '#f4ffff', glint.x, glint.y, Math.max(0.8, p.scale * 0.18))
    }
    c.globalAlpha = 1
  }
  const reeds = quality < 0.55 ? atlas.banks.filter((_, i) => i % 2 === 0) : atlas.banks
  for (const bank of reeds) {
    const p = project(bank)
    if (!screen(p) || p.depth > 160) continue
    const s = Math.max(8, Math.min(26, p.scale * 1.7))
    const sway = (wx * 0.05 + Math.sin(time * 2.2 + bank.phase) * 0.12) * (0.5 + breeze * 0.15)
    if (bank.kind === 'rock') {
      oval(c, '#7d786c', p.x, p.y - s * 0.12, s * 0.42, s * 0.24)
      oval(c, '#c4bbaa', p.x - s * 0.1, p.y - s * 0.22, s * 0.22, s * 0.12)
    } else {
      c.strokeStyle = '#2f6b32'
      c.lineWidth = Math.max(1.4, s * 0.09)
      c.lineCap = 'round'
      for (const k of [-0.35, 0, 0.4]) {
        c.beginPath()
        c.moveTo(p.x + k * s, p.y)
        c.quadraticCurveTo(p.x + k * s + sway * s, p.y - s * 0.7, p.x + k * s + sway * s * 1.6, p.y - s * (1.1 + (k + 0.4) * 0.3))
        c.stroke()
      }
    }
  }
  for (const mark of marks) {
    const p = project(mark)
    if (!screen(p)) continue
    const s = Math.max(5, p.scale * (mark.kind === 'crater' ? 0.85 : 1.1))
    oval(c, mark.kind === 'crater' ? '#b8884acc' : '#8d6230aa', p.x, p.y, s, s * 0.48)
    if (mark.kind === 'crater') oval(c, '#6e4a22aa', p.x, p.y + 1, s * 0.5, s * 0.24)
  }

  // Atmospheric haze toward the green.
  const haze = c.createLinearGradient(0, cutoff, 0, cutoff + height * 0.2)
  haze.addColorStop(0, light.haze + '78')
  haze.addColorStop(1, light.haze + '00')
  c.fillStyle = haze
  c.fillRect(0, cutoff, width, height * 0.2)

  // Sort billboards by camera depth. Fade foliage between the ball and
  // the target so a ball in the rough is still playable.
  const visible: { p: ReturnType<typeof project>; prop: Prop }[] = []
  for (const prop of atlas.props) {
    if (!prop.tree && quality < 0.6) continue
    const p = project(prop)
    if (p.depth <= 0 || p.y < cutoff || p.y > height * 1.25) continue
    if (Math.abs(p.x - width / 2) > width / 2 + prop.r * p.scale) continue
    if (!prop.tree && p.depth > 140) continue
    visible.push({ p, prop })
  }
  visible.sort((a, b) => b.p.depth - a.p.depth)
  for (const { p, prop } of visible) {
    const near = Math.max(0, 1 - p.depth / 60)
    const r = prop.r * p.scale * (prop.tall > 4 ? 0.9 : 1) * (1 + near * 0.15)
    const tall = prop.tall * r
    const top = p.y - tall
    const inLane = prop.tree && Math.abs(p.x - width / 2) < r + 56 && top < ground.y + 12 && p.y > cup.y - 8
    const nearBall = p.depth < camera.back + 8 && Math.abs(p.x - ground.x) < r + 28
    const fog = Math.min(1, Math.max(0, (p.y - cutoff) / (height * 0.08)))
    c.globalAlpha = inLane || nearBall ? 0.12 : 0.35 + fog * 0.65
    const img = near > 0.4 ? prop.dark : prop.sprite
    if (prop.tree && r > 12 && quality > 0.5) {
      const sway = wx * 0.01 + Math.sin(time * 1.8 + prop.x) * 0.005 * breeze
      c.save()
      c.translate(p.x, p.y)
      c.transform(1, 0, -sway, 1, 0, 0)
      c.drawImage(img, -r, -tall, r * 2, tall)
      c.restore()
    } else c.drawImage(img, p.x - r, top, r * 2, tall)
  }
  c.globalAlpha = 1

  birds.forEach((bird, i) => {
    const age = bird.flown === null ? 0 : time - bird.flown
    if (age > 4) return
    const at = bird.flown === null ? { ...bird, z: 0 } : { x: bird.x + age * 6, y: bird.y - age * 4, z: age * 3 }
    const p = project(at)
    if (p.depth <= 0 || (bird.flown === null && !screen(p))) return
    const s = Math.max(5, Math.min(40, p.scale * 1.4))
    hadeda(c, p.x, p.y, s, time, bird.flown !== null, i * 2.1)
  })

  if (surface === 'Green' && !trail.length) {
    const [x0, y0, x1, y1] = greenBox(h)
    const step = quality < 0.6 ? 3 : 2
    const sl = distance(h.slope) || 1
    const ux = h.slope.x / sl, uy = h.slope.y / sl
    // Contour lines run across the slope.
    c.strokeStyle = '#ffffff2a'
    c.lineWidth = 1.2
    for (let k = -20; k <= 20; k += 3) {
      c.beginPath()
      let pen = false
      for (let j = -22; j <= 22; j += 1.5) {
        const wob = Math.sin(j * 0.35 + k) * 0.6
        const pos = { x: ux * (k + wob) - uy * j, y: uy * (k + wob) + ux * j }
        if (!onGreen(h, pos)) { pen = false; continue }
        const p = project(pos)
        if (p.depth <= 0) { pen = false; continue }
        if (pen) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y)
        pen = true
      }
      c.stroke()
    }
    const t = (time * 0.5) % 1
    for (let x = x0; x <= x1; x += step) for (let y = y0; y <= y1; y += step) {
      const pos = { x: x + ux * t * step, y: y + uy * t * step }
      if (!onGreen(h, pos)) continue
      const p = project(pos)
      if (!screen(p)) continue
      c.globalAlpha = Math.sin(t * Math.PI) * 0.55
      oval(c, '#ffffff', p.x, p.y, Math.min(3, Math.max(1.2, p.scale * 0.05)))
    }
    c.globalAlpha = 1
    if (read) {
      c.setLineDash([6, 5])
      c.strokeStyle = '#ffdb42'
      c.lineWidth = 3
      c.beginPath()
      for (const f of read) { const p = project(f); if (p.depth > 0) c.lineTo(p.x, p.y) }
      c.stroke()
      c.setLineDash([])
      const end = project(read[read.length - 1])
      oval(c, '#ffdb42', end.x, end.y, 5)
    }
  }

  for (const side of [-1, 1]) {
    const marker = project({ x: h.tee.x + side * 2.2, y: h.tee.y - 0.4 })
    if (!screen(marker)) continue
    const mr = Math.max(1.5, ballRadius * 0.9 * enlarge * marker.scale)
    oval(c, '#123a2655', marker.x + mr * 0.6, marker.y, mr * 1.3, mr * 0.4)
    c.fillStyle = '#2f6fd6'
    c.beginPath(); c.roundRect(marker.x - mr, marker.y - mr * 1.8, mr * 2, mr * 1.8, mr * 0.4); c.fill()
    c.fillStyle = '#8fb8ff'
    c.fillRect(marker.x - mr * 0.7, marker.y - mr * 1.6, mr * 0.5, mr * 1.3)
  }
  const markers = h.markers ?? []
  for (let i = markers.length - 1; i >= 0; i--) {
    const m = markers[i], side = i % 2 ? 1 : -1
    const p = project({ x: h.tee.x + side * (i === 3 ? 24 : 9 + m * 0.13), y: h.tee.y - m })
    if (!screen(p)) continue
    const s = Math.max(0.75, Math.min(1.3, p.scale / 5))
    // The farthest sign stands taller so it clears the one in front.
    const w = 46 * s, hh = 20 * s, post = (i === 3 ? 30 : 12) * s
    oval(c, '#123a2644', p.x + 4, p.y, w * 0.4, 3 * s)
    line(c, '#fffbe7', 2.5 * s, p.x - w * 0.3, p.y, p.x - w * 0.3, p.y - post)
    line(c, '#fffbe7', 2.5 * s, p.x + w * 0.3, p.y, p.x + w * 0.3, p.y - post)
    c.fillStyle = markerColors[i % 4]
    c.strokeStyle = '#fffbe7'
    c.lineWidth = 2
    c.beginPath(); c.roundRect(p.x - w / 2, p.y - post - hh, w, hh, 5 * s); c.fill(); c.stroke()
    c.font = `400 ${Math.round(14 * s)}px 'Lilita One', sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#fff'
    c.fillText(`${m} m`, p.x, p.y - post - hh / 2 + 1)
  }
  if (screen(cup)) {
    c.save()
    c.translate(cup.x, cup.y)
    flag(c, cup.scale, time, Math.max(3, cupRadius * enlarge * cup.scale), wx, light)
    c.restore()
  }
  if (ghost?.length) {
    c.save()
    c.globalAlpha = 0.37
    c.beginPath()
    for (const f of ghost) {
      const p = project(f)
      if (p.depth > 0) c.lineTo(p.x, p.y)
    }
    c.strokeStyle = '#e4ffff'
    c.lineWidth = 2.6
    c.stroke()
    const f = project(ghost[Math.floor(time * 24) % ghost.length])
    if (f.depth > 0) oval(c, '#ffffff', f.x, f.y, Math.min(size, Math.max(3, ballRadius * enlarge * f.scale)))
    c.restore()
  }
  if (target && !aim && !trail.length) {
    const p = project(target)
    if (p.depth > 0) {
      oval(c, '#ffdb4273', p.x, p.y, 11, 5)
      c.strokeStyle = '#fff'
      c.lineWidth = 2
      c.stroke()
    }
  }
  if (aim && club) {
    const length = range(club, surface, ball, chip) * aim.power
    const { x, y } = aim.direction
    if (club === 'Putter') {
      // Short straight guide plus the flat-ground stopping point.
      const guide = Math.min(length, Math.max(1, distance(ball) * 0.3))
      for (let i = 1; i <= 8; i++) {
        const p = project({ x: ball.x + guide * i / 8 * x, y: ball.y + guide * i / 8 * y })
        if (p.depth > 0) oval(c, '#fffefa', p.x, p.y, 2.4)
      }
      const stop = project({ x: ball.x + length * x, y: ball.y + length * y })
      if (stop.depth > 0) {
        c.strokeStyle = '#ffdb42'
        c.lineWidth = 2.5
        c.beginPath(); c.ellipse(stop.x, stop.y, 8, 4, 0, 0, tau); c.stroke()
        oval(c, '#ffdb42', stop.x, stop.y, 2.5)
      }
      pill(c, `${metres(ball)} m to hole`, cup.x + 80, cup.y + 4, width)
    } else {
      // Only the first 70% of a perfect, windless flight.
      const calm = simulate({ ...h, wind: { x: 0, y: 0 }, trees: [] }, ball, club, aim.direction, aim.power, { chip })
      const land = calm.events.find(e => e.type === 'bounce' || e.type === 'sand' || e.type === 'water' || e.type === 'out')?.index ?? calm.frames.length - 1
      const shown = Math.max(1, Math.floor(land * 0.7))
      let prev: Point = ground
      for (let i = 1; i <= shown; i++) {
        const frame = calm.frames[Math.min(i, calm.frames.length - 1)]
        const p = project(frame)
        if (p.depth < 0 || distance(p, prev) < 12) continue
        oval(c, '#25522b88', p.x, p.y + 1.3, 3.2)
        oval(c, '#fffefa', p.x, p.y, 2.9)
        prev = p
      }
    }
  }
  if (tracer && tracer.length > 1) {
    c.save()
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    for (const f of tracer) { const p = project(f); if (p.depth > 0 && p.y < height * 0.8) c.lineTo(p.x, p.y) }
    c.strokeStyle = '#ffffff44'; c.lineWidth = 5; c.stroke()
    c.strokeStyle = '#f7fbffee'; c.lineWidth = 1.8; c.stroke()
    c.restore()
  }
  for (let i = 0; i < trail.length; i++) {
    const p = project(trail[i])
    if (p.depth > 0) oval(c, '#ffffff66', p.x, p.y, (i + 1) / trail.length * 4)
  }
  for (const burst of bursts) {
    const age = time - burst.time
    if (age < 0 || age > (burst.type === 'water' ? 1.6 : 1)) continue
    const p = project(burst.at)
    if (p.depth <= 0) continue
    const s = Math.max(6, Math.min(40, p.scale * 1.5))
    const count = Math.max(4, Math.round((burst.type === 'water' ? 16 : 12) * quality))
    c.globalAlpha = 1 - age / (burst.type === 'water' ? 1.6 : 1)
    if (burst.type === 'water') {
      c.strokeStyle = '#e8ffff'
      c.lineWidth = 2
      for (const k of [0, 0.18, 0.4]) {
        const a = Math.max(0, age - k)
        c.beginPath(); c.ellipse(p.x, p.y, s * (0.4 + a * 3.4), s * (0.16 + a * 1.2), 0, 0, tau); c.stroke()
      }
      for (let i = 0; i < count; i++) {
        const a = i / count * tau
        oval(c, i % 2 ? '#ffffff' : '#d7f6ff', p.x + Math.cos(a) * s * age * 1.7, p.y - s * 3.2 * age * (1 - age) * (1 + (i % 3) * 0.35), 2.8)
      }
    } else {
      const spread = burst.type === 'sand' ? 2.6 : 1.2
      for (let i = 0; i < count; i++) {
        const a = i / count * tau
        const color = burst.type === 'sand' ? (i % 2 ? '#fff6dc' : '#a87438') : '#cfe88a'
        oval(c, color, p.x + Math.cos(a) * s * age * spread, p.y - s * spread * 1.5 * age * (1 - age) - (i % 2) * 2, burst.type === 'sand' ? 3.1 : 2)
      }
      if (burst.type === 'sand') oval(c, '#c4924a88', p.x, p.y, s * (0.5 + age * 0.9), s * (0.22 + age * 0.34))
      else oval(c, '#e9f5c844', p.x, p.y - s * 0.3, s * (0.6 + age), s * (0.3 + age * 0.4))
    }
    c.globalAlpha = 1
  }
  let radius = trail.length ? Math.min(size * 1.7, Math.max(5.5, ballRadius * enlarge * center.scale * 1.35)) : Math.min(size * 1.55, ballRadius * enlarge * center.scale)
  const tee = surface === 'Tee' && !trail.length
  const dir = light.sun.x < 0.5 ? 1 : -1
  let ballY = center.y - radius * (tee ? 1.45 : 0.95)
  if (drop !== null) {
    // A little hop on the rim before the ball disappears.
    const hop = Math.abs(Math.sin(drop * Math.PI * 2)) * (1 - drop) * radius * 1.5
    ballY = cup.y - radius * 0.6 - hop + drop * radius
    radius *= 1 - drop * 0.6
  } else {
    const height = Math.max(0, ball.z)
    const fade = Math.max(0.34, 1 / (1 + height * 0.05))
    const shrink = Math.max(0.62, 1 / (1 + height * 0.02))
    c.globalAlpha = fade
    oval(c, '#123a2644', ground.x + dir * radius * 0.8 * light.shadow, ground.y, radius * (1 + light.shadow * 0.6) * shrink, radius * 0.4 * shrink)
    oval(c, '#123a2666', ground.x + dir * radius * 0.4, ground.y, radius * 1.1 * shrink, radius * 0.35 * shrink)
    c.globalAlpha = 1
  }
  const clubSize = Math.min(size * 2.7, ballRadius * enlarge * stance.scale * 2.05)
  const stanceY = stance.y - clubSize * (lie(h, origin) === 'Tee' ? 0.42 : 0.28)
  const showClub = club && pose.alpha > 0.01 && stance.depth > 0
  const swingX = stance.x - clubSize * 1.18
  if (showClub && travel < -0.02) drawClub(c, club, swingX, stanceY, clubSize, travel, pose)
  if (drop === null || drop < 1) drawBall(c, drop === null ? center.x : cup.x, ballY, radius, tee)
  for (const mark of marks) {
    if (mark.kind !== 'crater') continue
    const p = project(mark)
    if (!screen(p)) continue
    const s = Math.max(5, p.scale * 0.85)
    c.strokeStyle = '#6e4a22'
    c.lineWidth = 1.4
    c.beginPath()
    c.ellipse(p.x, p.y + radius * 0.7, s, s * 0.42, 0, 0, tau)
    c.stroke()
  }
  if (showClub && travel >= -0.02) drawClub(c, club, swingX, stanceY, clubSize, travel, pose)
  if (spray > 0 && spray < 1) {
    const p = project(origin)
    const count = Math.max(8, Math.round(18 * quality))
    const lead = Math.max(0, -travel) * 36
    c.globalAlpha = Math.max(0.35, 1 - spray * 0.7)
    for (let i = 0; i < count; i++) {
      const a = -0.55 + i / count * 2.5
      const rise = Math.sin(Math.min(1, spray * 1.35)) * (22 + (i % 5) * 6)
      oval(c, i % 3 === 0 ? '#8d6230' : i % 3 === 1 ? '#fff8e4' : '#d7a85a',
        p.x + 10 + lead * 0.55 + Math.cos(a) * 36 * spray + wx * 14 * spray,
        p.y - 12 - rise + spray * spray * 22,
        i % 2 ? 4.2 : 3.2)
    }
    c.globalAlpha = 1
  }
  if (tempo !== null) tempoArc(c, Math.min(width - 44, stance.x + 92), stance.y + 6, 30, tempo, time)

  const streaks = Math.round((10 + breeze * 4) * quality)
  c.strokeStyle = '#ffffe0'
  c.lineWidth = 1.4
  c.globalAlpha = 0.35
  c.beginPath()
  for (let i = 0; i < streaks; i++) {
    const speed = 18 + (i % 4) * 6
    const x = (i * 238.4 + time * wx * speed + width * 9999) % width
    const y = (i * 107.8 + time * wy * speed + height * 9999) % height
    const len = 3 + (i % 3)
    c.moveTo(x, y)
    c.lineTo(x + wx * len, y + wy * len)
  }
  c.stroke()
  c.globalAlpha = 1
  if (breeze >= 3) for (let i = 0; i < Math.round(breeze * quality); i++) {
    const x = (i * 151.3 + time * wx * 22 + width * 9999) % width
    const y = height * 0.3 + (i * 83.1 + time * wy * 22 + height * 9999) % (height * 0.6)
    oval(c, i % 2 ? '#c9d65a' : '#7fb444', x, y + Math.sin(time * 3 + i) * 6, 3.2, 1.6, time * 4 + i)
  }
  if (breeze >= 5) {
    const spots = h.map
      ? h.map.sand.map(s => ({ x: (s.box[0] + s.box[2]) / 2, y: (s.box[1] + s.box[3]) / 2 }))
      : h.sand.map(([x, y]) => ({ x, y }))
    const grains = Math.round(breeze * quality)
    for (let i = 0; spots.length && i < grains; i++) {
      const spot = spots[i % spots.length]
      const at = project({ x: spot.x + Math.sin(i * 2.1) * 3, y: spot.y + Math.cos(i * 1.7) * 2 })
      if (!screen(at)) continue
      oval(c, '#f6e7c4', at.x + ((time * wx * 14 + i * 9) % 18), at.y - 3 - (i % 3), 1.3)
    }
  }
}

export function mapFrame(h: Hole, width: number, height: number) {
  const [l, t, r, b] = area(h)
  const z = Math.min(width / (r - l), height / (b - t))
  return { z, x: width / 2 - (l + r) / 2 * z, y: height / 2 - (t + b) / 2 * z }
}

export function minimap(c: Context, { h, ball, atlas, aim, club, chip, target }: View, large = false) {
  const { width, height } = c.canvas
  const { z, x: ox, y: oy } = mapFrame(h, width, height)
  const k = 1.6
  c.save()
  c.fillStyle = '#35834d'
  c.fillRect(0, 0, width, height)
  c.translate(ox, oy)
  c.scale(z, z)
  c.drawImage(atlas.canvas, atlas.left, atlas.top, atlas.width, atlas.height)
  for (const tree of atlas.props) if (tree.tree) oval(c, '#2f7a35', tree.x, tree.y, tree.r)
  if (large && club) {
    const reach = range(club, lie(h, ball), ball, chip)
    c.strokeStyle = '#ffffffaa'
    c.lineWidth = 2 / z
    c.setLineDash([8 / z, 8 / z])
    c.beginPath()
    c.arc(ball.x, ball.y, reach, 0, tau)
    c.stroke()
    c.setLineDash([])
  }
  if (aim && club) {
    const length = range(club, lie(h, ball), ball, chip) * aim.power * 0.7
    line(c, '#fffefa', 3 * k / z, ball.x, ball.y, ball.x + aim.direction.x * length, ball.y + aim.direction.y * length)
  } else if (target) {
    line(c, '#fffefa', 3 * k / z, ball.x, ball.y, target.x, target.y)
    oval(c, '#ffdb42', target.x, target.y, 10 * k / z)
  } else if (large) {
    const a = heading(ball, h)
    const reach = club ? range(club, lie(h, ball), ball, chip) * 0.5 : 30
    line(c, '#ffffff88', 2 / z, ball.x, ball.y, ball.x + Math.sin(a) * reach, ball.y - Math.cos(a) * reach)
  }
  if (h.markers && large) {
    c.font = `900 ${22 / z}px 'Nunito Variable', sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'bottom'
    c.fillStyle = '#fff'
    for (const m of h.markers) c.fillText(`${m} m`, 0, h.tee.y - m - 3 / z)
  }
  oval(c, '#fff', 0, 0, 9 * k / z)
  oval(c, '#ff4b2e', 0, 0, 6 * k / z)
  oval(c, '#123a30', ball.x, ball.y, 10 * k / z)
  oval(c, '#fff', ball.x, ball.y, 7 * k / z)
  c.restore()
  // Wind arrow in the hole's own frame.
  const r = width * 0.12
  c.save()
  c.translate(ox > width / 2 ? r + 8 : width - r - 8, r + 8)
  oval(c, '#0f3e34cc', 0, 0, r)
  c.rotate(Math.atan2(h.wind.y, h.wind.x))
  c.fillStyle = '#ffdb42'
  c.beginPath()
  c.moveTo(r * 0.75, 0); c.lineTo(-r * 0.1, -r * 0.55); c.lineTo(-r * 0.1, -r * 0.2); c.lineTo(-r * 0.7, -r * 0.2)
  c.lineTo(-r * 0.7, r * 0.2); c.lineTo(-r * 0.1, r * 0.2); c.lineTo(-r * 0.1, r * 0.55); c.closePath()
  c.fill()
  c.restore()
}

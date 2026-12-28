import { distance, green, inside, lie, randomSource, type Hole, type Oval } from './course'
import { type Frame, type Shot, type pull, type Club, range } from './physics'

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

function tree(c: Context, x: number, y: number, r: number, rand: () => number) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  c.shadowColor = '#083d2b80'
  c.shadowBlur = 6
  oval(c, '#093c297d', 0.6, 0.93, 1, 1.43, -0.63)
  c.shadowBlur = 0
  const hue = 111 + Math.floor(rand() * 42)
  for (let i = 0; i < 3; i++) {
    const radius = 0.68 - i * 0.23
    for (let j = 0; j < 9; j++) {
      const a = j * tau / 9 + i
      const px = radius * Math.cos(a) - 0.09 * i
      const py = radius * Math.sin(a) - 0.12 * i
      const size = 0.28 + rand() * 0.19
      const light = 19 + i * 6 - py * 5 + rand() * 5
      oval(c, `hsl(${hue},51%,${light}%)`, px, py, size)
      oval(c, `hsl(${hue - 10},49%,${light + 6}%)`, px - 0.05, py - 0.08, size * 0.8)
    }
  }
  c.restore()
}

// Rasterize expensive grass, edges and foliage once per hole. The same atlas
// is used by the camera and the mini-map.
export function makeCourse(h: Hole) {
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')!
  const rand = randomSource(Math.floor(251 * h.tee.y + h.wind.y * 10))
  const pad = 45
  const left = -h.bounds - pad, top = -36 - pad
  const width = -2 * left, height = h.tee.y + 66 + 2 * pad
  const density = Math.min(10, Math.floor(3400 / height))
  canvas.width = width * density
  canvas.height = height * density
  c.scale(density, density)
  c.translate(-left, -top)
  c.fillStyle = '#35834d'
  c.fillRect(left, top, width, height)
  c.fillStyle = '#4a9b50'
  c.fillRect(-h.bounds, -36, h.bounds * 2, h.tee.y + 66)
  c.strokeStyle = '#f8f6cc96'
  c.lineWidth = 0.42
  c.setLineDash([1.3, 1.3])
  c.strokeRect(-h.bounds, -36, h.bounds * 2, h.tee.y + 66)
  c.setLineDash([])
  for (let i = 0; i < 16000; i++) {
    const x = left + rand() * width, y = top + rand() * height
    line(c, i % 2 ? '#cff37733' : '#154e3630', 0.16, x, y, x + 0.27, y - 0.44)
  }
  for (const [color, growth] of [['#41944d', 5], ['#65b451', 3], ['#91ce54', 0.6], ['#82c650', 0]] as const) {
    for (const [x, y, r] of h.fairway) oval(c, color, x, y, r + growth)
  }
  c.save()
  c.beginPath()
  for (const [x, y, r] of h.fairway) {
    c.moveTo(x + r, y)
    c.arc(x, y, r, 0, tau)
  }
  c.clip()
  c.fillStyle = '#bbdf5966'
  c.rotate(-0.38)
  for (let i = -100; i < height; i += 16) c.fillRect(-width, i, width * 2, 8)
  c.restore()
  for (const [x, y, rx, ry, a] of h.sand) {
    oval(c, '#659437', x, y, rx + 0.65, ry + 0.65, a)
    oval(c, '#c3924e', x, y, rx, ry, a)
    oval(c, '#ffe09a', x, y + 0.38, rx - 0.35, ry - 0.55, a)
    oval(c, '#ffeaac', x, y + 0.5, rx - 1.5, ry - 1.8, a)
    c.save()
    clipOval(c, [x, y, rx, ry, a])
    for (let i = 0; i < 340; i++) oval(c, '#b7773459', x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 37, 0.085)
    c.restore()
  }
  for (const [x, y, rx, ry, a] of h.water) {
    oval(c, '#447e38', x, y, rx + 1.1, ry + 1.1, a)
    oval(c, '#91e4ca', x, y, rx, ry, a)
    oval(c, '#43c7c3', x, y, rx - 0.7, ry - 0.7, a)
    oval(c, '#24adbb', x, y, rx - 2.4, ry - 2.4, a)
    oval(c, '#219eb4', x, y, rx - 5.5, ry - 5.5, a)
  }
  oval(c, '#69b84a', 0, 1, 17.4, 14.4, green[4])
  oval(c, '#aadd62', ...green)
  oval(c, '#bae66f', 0, 1, 14.6, 11.6, green[4])
  const { x, y } = h.tee
  oval(c, '#367940', x, y + 0.5, 8, 5)
  oval(c, '#82c850', x, y, 7, 4)
  for (const side of [-1, 1]) {
    oval(c, '#275047', x + side * 4, y + 0.3, 0.87)
    oval(c, '#fffbe7', x + side * 4, y, 0.82)
  }
  for (let i = 0; i < 780; i++) {
    const x = left + rand() * width, y = top + rand() * height
    const r = 2 + rand() * 4.2
    if (distance({ x, y }, h.tee) < 11 + r || Math.abs(Math.abs(x) - h.bounds) < r) continue
    if (h.fairway.some(([fx, fy, fr]) => Math.hypot(x - fx, y - fy) < fr + 5 + r)) continue
    if ([...h.water, ...h.sand].some(([cx, cy, rx, ry, a]) => inside({ x, y }, [cx, cy, rx + r, ry + r, a]))) continue
    tree(c, x, y, r, rand)
  }
  // Fade the edges into a seamless, subdued forest beyond the ropes.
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
  const tile = document.createElement('canvas')
  tile.width = tile.height = 640
  const fc = tile.getContext('2d')!
  fc.fillStyle = '#35834d'
  fc.fillRect(0, 0, 640, 640)
  for (let i = 0; i < 86; i++) {
    const x = rand() * 640, y = rand() * 640, r = 16 + rand() * 31
    const seed = rand() * 10000
    for (const dx of [-640, 0, 640]) for (const dy of [-640, 0, 640]) {
      if (x + dx > -120 && x + dx < 760 && y + dy > -120 && y + dy < 760)
        tree(fc, x + dx, y + dy, r, randomSource(seed))
    }
  }
  fc.fillStyle = '#0b4436b8'
  fc.fillRect(0, 0, 640, 640)
  const forest = c.createPattern(tile, 'repeat')!
  forest.setTransform(new DOMMatrix().scale(0.125))
  return { canvas, forest, left, top, width, height }
}

export type Camera = { x: number; y: number; zoom: number }
export function targetCamera(h: Hole, ball: Frame, width: number, height: number, flying: boolean): Camera {
  const putting = lie(h, ball) === 'Green' && !flying
  const usable = Math.max(height * 0.42, height - 315)
  const zoom = Math.min(width * 0.75 / (Math.abs(ball.x) + 11),
    usable / (Math.abs(ball.y) + (putting ? 9 : 14)), putting ? 31 : 14)
  return { x: ball.x / 2, y: ball.y / 2 + (height <= 560 ? 0 : 15) / zoom, zoom: flying ? Math.min(zoom, 8) : zoom }
}

type View = {
  h: Hole
  atlas: ReturnType<typeof makeCourse>
  ball: Frame
  camera: Camera
  aim: ReturnType<typeof pull>
  club: Club
  ghost: Frame[] | null
  trail: Shot['frames']
  time: number
  shake: number
}

function contours(c: Context, h: Hole, time: number) {
  c.save()
  clipOval(c, green)
  c.rotate(Math.atan2(h.slope.y, h.slope.x))
  for (let y = -16; y <= 16; y += 3.5) {
    line(c, '#34783726', 0.058, -18, y, 18, y)
    for (let x = -20; x < 18; x += 4) {
      const p = x + time * 1.25 % 4
      line(c, '#2b72367a', 0.105, p - 0.31, y - 0.22, p, y, p - 0.31, y + 0.22)
      oval(c, '#36763445', p - 0.54, y, 0.075)
    }
  }
  c.restore()
}

function flag(c: Context, zoom: number, time: number) {
  c.save()
  c.scale(1 / zoom, 1 / zoom)
  const radius = Math.max(5, 0.48 * zoom)
  oval(c, '#f0ffb9', 0, 0, radius + 2, radius * 0.64 + 2)
  oval(c, '#153f2e', 0, 0, radius, radius * 0.64)
  line(c, '#1840264d', 3, 0, 0, 27, 14)
  line(c, '#284b38', 3.8, 0, 0, 0, -51)
  line(c, '#ffffff', 2, -0.5, -2, -0.5, -51)
  c.beginPath()
  c.moveTo(0, -51)
  c.quadraticCurveTo(11, -57, 28, -43 + Math.sin(time * 4) * 2)
  c.quadraticCurveTo(11, -42, 0, -32)
  c.closePath()
  c.fillStyle = '#ff4936'
  c.fill()
  c.strokeStyle = '#be3327'
  c.lineWidth = 1.4
  c.stroke()
  oval(c, '#ffed7c', 0, -52, 2.8)
  c.restore()
}

export function draw(c: Context, view: View, width: number, height: number) {
  if (!width || !height) return
  const { h, atlas, ball, camera, aim, club, ghost, trail, time, shake } = view
  const { zoom } = camera
  c.save()
  c.translate(width / 2 + shake * Math.sin(time * 170), height / 2 + shake * Math.cos(time * 201))
  c.scale(zoom, zoom)
  c.translate(-camera.x, -camera.y)
  c.fillStyle = atlas.forest
  c.fillRect(camera.x - (width / 2 + 6) / zoom, camera.y - (height / 2 + 6) / zoom, (width + 12) / zoom, (height + 12) / zoom)
  c.drawImage(atlas.canvas, atlas.left, atlas.top, atlas.width, atlas.height)
  for (const o of h.water) {
    c.save()
    clipOval(c, o)
    for (let i = 1; i <= 72; i++) {
      const x = o[0] + Math.sin(23 * i) * o[2] + Math.sin(i + time) * 1.7
      const y = o[1] + Math.cos(17 * i) * o[3]
      c.globalAlpha = 0.3 + 0.22 * Math.sin(i + time * 2.5)
      oval(c, '#dffff5', x, y, 1.3 + Math.cos(i + time), 0.16)
    }
    c.restore()
  }
  if (lie(h, ball) === 'Green' && !trail.length) contours(c, h, time)
  flag(c, zoom, time)
  if (ghost?.length) {
    c.save()
    c.globalAlpha = 0.37
    c.beginPath()
    for (const f of ghost) c.lineTo(f.x, f.y - f.z * 0.32)
    c.strokeStyle = '#e4ffff'
    c.lineWidth = 2.6 / zoom
    c.stroke()
    const f = ghost[Math.floor(time * 24) % ghost.length]
    oval(c, '#ffffff', f.x, f.y - f.z * 0.32, 8 / zoom)
    c.restore()
  }
  if (aim) {
    const length = range(club, lie(h, ball)) * aim.power
    const { x, y } = aim.direction
    for (let i = 12 / zoom; i < length; i += 11 / zoom) {
      oval(c, '#25522b88', ball.x + i * x, ball.y + i * y + 1.3 / zoom, 2.7 / zoom)
      oval(c, '#fffefa', ball.x + i * x, ball.y + i * y, 2.45 / zoom)
    }
    c.beginPath()
    c.arc(ball.x + length * x, ball.y + length * y, 8 / zoom, 0, tau)
    c.strokeStyle = '#fff'
    c.lineWidth = 2 / zoom
    c.stroke()
  }
  for (let i = 0; i < trail.length; i++) {
    const p = trail[i]
    oval(c, '#ffffff77', p.x, p.y - p.z * 0.32, (i + 1) / trail.length * 4 / zoom)
  }
  c.translate(ball.x, ball.y)
  c.scale(1 / zoom, 1 / zoom)
  const r = 7.7 + Math.min(4, ball.z * 0.19)
  oval(c, '#10372068', 2 + ball.z * 0.5, 4, 8, 5)
  c.translate(0, -ball.z * zoom * 0.32)
  if (!trail.length && !aim) {
    c.beginPath()
    c.arc(0, 0, r + 7 + Math.sin(time * 3) * 2, 0, tau)
    c.lineWidth = 1.7
    c.strokeStyle = '#ffffffb0'
    c.stroke()
  }
  oval(c, '#14462e85', 0, 0.6, r + 1.3)
  oval(c, '#c1d6df', 0, 0, r)
  oval(c, '#fff', -1.1, -1.6, r * 0.85)
  c.restore()
  for (let i = 0; i < 23; i++) {
    const x = (i * 238.4 + time * h.wind.x * 11 + width * 999) % width
    const y = (i * 107.8 + time * h.wind.y * 11 + height * 999) % height
    line(c, '#ffffcd57', 1.45, x, y, x + h.wind.x * 2, y + h.wind.y * 2)
  }
}

export function minimap(c: Context, { h, ball, atlas }: View) {
  const { width, height } = c.canvas
  const z = Math.min(width / (2 * h.bounds), height / (h.tee.y + 48))
  c.save()
  c.fillStyle = '#35834d'
  c.fillRect(0, 0, width, height)
  c.translate(width / 2, (height - h.tee.y * z) / 2)
  c.scale(z, z)
  c.drawImage(atlas.canvas, atlas.left, atlas.top, atlas.width, atlas.height)
  oval(c, '#fff', 0, 0, 9 / z)
  oval(c, '#ff4b2e', 0, 0, 6 / z)
  oval(c, '#123a30', ball.x, ball.y, 10 / z)
  oval(c, '#fff', ball.x, ball.y, 7 / z)
  c.restore()
}

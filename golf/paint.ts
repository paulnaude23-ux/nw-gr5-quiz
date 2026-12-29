import { distance, green, inside, lie, randomSource, type Hole, type Oval, type Point } from './course'
import { clubs, type Frame, type Swing, type Club, range } from './physics'
import { projection, type Camera } from './camera'
import { drawBall, drawClub, pineSprite } from './sprites'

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

// Rasterize the surface once. The ground plane and overhead map share it.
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
  c.fillStyle = '#519e40'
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
  const trees = []
  const sprites = [0, 1, 2].map(pineSprite)
  for (let i = 0; i < 920; i++) {
    const x = left + rand() * width, y = top + rand() * height
    const r = 2 + rand() * 4.2
    if (distance({ x, y }, h.tee) < 11 + r || Math.abs(Math.abs(x) - h.bounds) < r) continue
    if (h.fairway.some(([fx, fy, fr]) => Math.hypot(x - fx, y - fy) < fr + 5 + r)) continue
    if ([...h.water, ...h.sand].some(([cx, cy, rx, ry, a]) => inside({ x, y }, [cx, cy, rx + r, ry + r, a]))) continue
    trees.push({ x, y, r, sprite: sprites[i % 3] })
    c.shadowColor = '#083d2b77'
    c.shadowBlur = 8
    oval(c, '#0b452f66', x + r * 0.85, y + r * 0.6, r * 1.65, r * 0.82, 0.65)
    c.shadowBlur = 0
  }
  // Fine turf gives the foreground texture as it approaches the camera.
  for (let i = 0; i < 28000; i++) {
    const x = (rand() - 0.5) * h.bounds * 2, y = rand() * (h.tee.y + 66) - 36
    c.fillStyle = i % 2 ? '#f9ffb540' : '#1248292b'
    c.fillRect(x, y, rand() * 0.44, 0.12)
  }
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
  return { canvas, trees, density, left, top, width, height }
}

type View = {
  h: Hole
  atlas: ReturnType<typeof makeCourse>
  ball: Frame
  camera: Camera
  aim: Swing | null
  club: Club | null
  travel: number
  origin: Point
  ghost: Frame[] | null
  trail: Frame[]
  time: number
  shake: number
}

function flag(c: Context, zoom: number, time: number) {
  c.save()
  const radius = Math.min(26, Math.max(5, 0.48 * zoom))
  oval(c, '#f0ffb9', 0, 0, radius + 2, radius * 0.64 + 2)
  oval(c, '#153f2e', 0, 0, radius, radius * 0.64)
  const scale = Math.min(2, Math.max(0.95, zoom * 0.05))
  c.scale(scale, scale)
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
  const { h, atlas, ball, camera, aim, club, travel, origin, ghost, trail, time, shake } = view
  const { project, matrix } = projection(camera, width, height, shake * Math.sin(time * 170), shake * Math.cos(time * 201))
  const transform = `matrix3d(${matrix(atlas.left, atlas.top, atlas.density).join(',')})`
  if (atlas.canvas.style.transform !== transform) atlas.canvas.style.transform = transform
  c.clearRect(0, 0, width, height)
  const surface = lie(h, ball)
  const cup = project({ x: 0, y: 0 })
  const ground = project({ x: ball.x, y: ball.y })
  const center = project(ball)
  const screen = (p: ReturnType<typeof project>) => p.depth > 0 && p.y > 0.235 * height && p.y < height

  for (const o of h.water) {
    for (let i = 1; i <= 72; i++) {
      const x = o[0] + Math.sin(23 * i) * o[2] + Math.sin(i + time) * 1.7
      const y = o[1] + Math.cos(17 * i) * o[3]
      if (!inside({ x, y }, o)) continue
      const p = project({ x, y })
      if (!screen(p)) continue
      c.globalAlpha = 0.3 + 0.22 * Math.sin(i + time * 2.5)
      oval(c, '#dffff5', p.x, p.y, p.scale * (0.86 + 0.6 * Math.cos(i + time)), 0.85)
    }
    c.globalAlpha = 1
  }
  // Sort billboards by camera depth. Fade foliage between the golfer and
  // the target so a ball in the rough is still playable.
  const trees = atlas.trees.map(tree => ({ ...project(tree), tree }))
    .filter(p => p.depth > 0 && p.y >= height * 0.234 && p.y < height * 1.25
      && Math.abs(p.x - width / 2) < width / 2 + p.tree.r * p.scale)
    .sort((a, b) => b.depth - a.depth)
  for (const p of trees) {
    const r = p.tree.r * p.scale * 0.86
    const top = p.y - 4 * r
    const inLane = Math.abs(p.x - width / 2) < r + 56 && top < ground.y + 12 && p.y > cup.y - 8
    const nearBall = p.depth < camera.back + 8 && Math.abs(p.x - ground.x) < r + 28
    c.globalAlpha = inLane || nearBall ? 0.12 : Math.min(1, Math.max(0, (p.y / height - 0.234) * 32))
    c.drawImage(p.tree.sprite, p.x - r, top, r * 2, 4 * r)
  }
  c.globalAlpha = 1
  if (surface === 'Green' && !trail.length) {
    for (let x = -15; x <= 15; x += 2.5) for (let y = -12; y <= 13; y += 2.5) {
      const t = (time * 0.46) % 1
      const pos = { x: x + h.slope.x * t * 3, y: y + h.slope.y * t * 3 }
      if (!inside(pos, green)) continue
      const p = project(pos)
      if (!screen(p)) continue
      const to = project({ x: pos.x + h.slope.x, y: pos.y + h.slope.y })
      c.save()
      c.translate(p.x, p.y)
      c.rotate(Math.atan2(to.y - p.y, to.x - p.x))
      c.globalAlpha = 0.23 + Math.sin(t * Math.PI) * 0.34
      line(c, '#2c6b30', 1.8, -6, -4, 0, 0, -6, 4)
      line(c, '#2c6b30', 1.4, -14, 0, -1, 0)
      c.restore()
    }
  }
  if (screen(cup)) {
    c.save()
    c.translate(cup.x, cup.y)
    flag(c, cup.scale, time)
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
    if (f.depth > 0) oval(c, '#ffffff', f.x, f.y, 8)
    c.restore()
  }
  if (aim && club) {
    const length = range(club, surface) * aim.power
    const { x, y } = aim.direction
    const rise = Math.tan(clubs[club].loft * Math.PI / 180) * length
    let prev: Point = ground
    for (let i = 1; i < 360; i++) {
      const t = i / 360
      const p = project({ x: ball.x + length * t * x, y: ball.y + length * t * y, z: rise * t * (1 - t) })
      if (p.depth < 0 || distance(p, prev) < 12) continue
      oval(c, '#25522b88', p.x, p.y + 1.3, 3.2)
      oval(c, '#fffefa', p.x, p.y, 2.9)
      prev = p
    }
    const target = project({ x: ball.x + length * x, y: ball.y + length * y })
    oval(c, '#ffdb4273', target.x, target.y, 13, 6)
    c.strokeStyle = '#fff'
    c.lineWidth = 2
    c.stroke()
  }
  for (let i = 0; i < trail.length; i++) {
    const p = project(trail[i])
    if (p.depth > 0) oval(c, '#ffffff77', p.x, p.y, (i + 1) / trail.length * 5)
  }
  const size = Math.min(26, height * 0.029, width * 0.057)
  const radius = trail.length ? size * 0.47 : size
  const tee = surface === 'Tee' && !trail.length
  oval(c, '#123a266b', ground.x + radius * 0.45 + ball.z, ground.y, radius * 1.18, radius * 0.38)
  const ballY = center.y - radius * (tee ? 1.86 : 0.95)
  const stance = project(origin)
  const stanceY = stance.y - size * (lie(h, origin) === 'Tee' ? 1.86 : 0.95)
  const showClub = club && travel > -1.25 && stance.depth > 0
  // The club sits between camera and ball until it swings through.
  if (showClub && travel < -0.12) drawClub(c, club, stance.x, stanceY, size, travel)
  drawBall(c, center.x, ballY, radius, tee)
  if (showClub && travel >= -0.12) drawClub(c, club, stance.x, stanceY, size, travel)
  const wx = Math.cos(camera.yaw) * h.wind.x + Math.sin(camera.yaw) * h.wind.y
  const wy = -Math.sin(camera.yaw) * h.wind.x + Math.cos(camera.yaw) * h.wind.y
  for (let i = 0; i < 23; i++) {
    const x = (i * 238.4 + time * wx * 11 + width * 999) % width
    const y = (i * 107.8 + time * wy * 11 + height * 999) % height
    line(c, '#ffffcd57', 1.45, x, y, x + wx * 2, y + wy * 2)
  }
}

export function minimap(c: Context, { h, ball, atlas, aim, club }: View) {
  const { width, height } = c.canvas
  const z = Math.min(width / (2 * h.bounds), height / (h.tee.y + 48))
  c.save()
  c.fillStyle = '#35834d'
  c.fillRect(0, 0, width, height)
  c.translate(width / 2, (height - h.tee.y * z) / 2)
  c.scale(z, z)
  c.drawImage(atlas.canvas, atlas.left, atlas.top, atlas.width, atlas.height)
  if (aim && club) {
    const carry = range(club, lie(h, ball)) * aim.power
    const x = ball.x + aim.direction.x * carry, y = ball.y + aim.direction.y * carry
    line(c, '#fffefa', 3 / z, ball.x, ball.y, x, y)
    oval(c, '#ffdb42', x, y, 10 / z)
  }
  oval(c, '#fff', 0, 0, 9 / z)
  oval(c, '#ff4b2e', 0, 0, 6 / z)
  oval(c, '#123a30', ball.x, ball.y, 10 / z)
  oval(c, '#fff', ball.x, ball.y, 7 / z)
  c.restore()
}

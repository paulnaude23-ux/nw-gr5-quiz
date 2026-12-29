import { area, distance, green, greenBox, inside, lie, onGreen, randomSource, treesOf, within, type CourseMap, type Hole, type Oval, type Point, type Ring } from './course'
import { ballRadius, clubs, cupRadius, landing, type Frame, type Swing, type Club, range } from './physics'
import { projection, type Camera } from './camera'
import { drawBall, drawClub, leafSprite, pineSprite } from './sprites'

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
    fillRings(c, [w], '#219eb4', '#447e38', 2.2)
    inset(c, w, '#24adbb', 9)
    inset(c, w, '#43c7c3', 4)
    inset(c, w, '#91e4ca', 1.2)
  }
  fillRings(c, m.fairway, '#82c650', '#65b451', 5)
  if (m.fairway.length) {
    c.save()
    trace(c, m.fairway)
    c.clip()
    c.fillStyle = '#bbdf5966'
    for (let y = t; y < b; y += 16) c.fillRect(l, y, r - l, 8)
    c.restore()
    for (const f of m.fairway) inset(c, f, '#91ce54', 1.2)
  }
  fillRings(c, m.green, '#bae66f', '#69b84a', 4.5)
  for (const g of m.green) inset(c, g, '#aadd62', 1)
  fillRings(c, m.tees, '#8ccb5a', '#367940', 1.2)
  for (const s of m.sand) {
    fillRings(c, [s], '#ffeaac', '#659437', 1.3)
    inset(c, s, '#ffe09a', 3)
    inset(c, s, '#c3924e', 0.9)
    c.save()
    trace(c, [s])
    c.clip()
    const [x0, y0, x1, y1] = s.box
    for (let i = 0; i < 240; i++) oval(c, '#b7773459', x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0), 0.085)
    c.restore()
  }
}

// Rasterize the surface once. The ground plane and overhead map share it.
export function makeCourse(h: Hole) {
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')!
  const rand = randomSource(Math.floor(251 * h.tee.y + h.wind.y * 10))
  const pad = 45
  const [l, t, r, b] = area(h)
  const left = l - pad, top = t - pad
  const width = r - l + 2 * pad, height = b - t + 2 * pad
  const density = Math.min(10, Math.floor(3400 / Math.max(width, height)))
  canvas.width = width * density
  canvas.height = height * density
  c.scale(density, density)
  c.translate(-left, -top)
  c.fillStyle = '#35834d'
  c.fillRect(left, top, width, height)
  c.fillStyle = '#519e40'
  c.fillRect(l, t, r - l, b - t)
  c.strokeStyle = '#f8f6cc96'
  c.lineWidth = 0.42
  c.setLineDash([1.3, 1.3])
  c.strokeRect(l, t, r - l, b - t)
  c.setLineDash([])
  const spread = Math.max(1, width * height / 90000)
  for (let i = 0; i < 16000 * spread; i++) {
    const x = left + rand() * width, y = top + rand() * height
    line(c, i % 2 ? '#cff37733' : '#154e3630', 0.16, x, y, x + 0.27, y - 0.44)
  }
  const trees: { x: number; y: number; r: number; sprite: HTMLCanvasElement; tall: number }[] = []
  if (h.map) {
    paintMap(c, h.map, rand)
    const sprites = new Map<string, HTMLCanvasElement>()
    treesOf(h).forEach((tree, i) => {
      const key = `${tree.kind}${i % 3}`
      if (!sprites.has(key)) sprites.set(key, leafSprite(tree.kind, i))
      const { x, y, r } = tree
      trees.push({ x, y, r, sprite: sprites.get(key)!, tall: 2 })
      oval(c, '#0b452f66', x + r * 0.5, y + r * 0.35, r * 1.05, r * 0.7, 0.65)
    })
  } else paintDaily(c, h, rand, trees, width, height)
  // Fine turf gives the foreground texture as it approaches the camera.
  for (let i = 0; i < 28000 * spread; i++) {
    const x = l + rand() * (r - l), y = t + rand() * (b - t)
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

function paintDaily(c: Context, h: Hole, rand: () => number, trees: { x: number; y: number; r: number; sprite: HTMLCanvasElement; tall: number }[],
  width: number, height: number) {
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
  const sprites = [0, 1, 2].map(pineSprite)
  treesOf(h).forEach(({ x, y, r }, i) => {
    trees.push({ x, y, r, sprite: sprites[i % 3], tall: 4 })
    c.shadowColor = '#083d2b77'
    c.shadowBlur = 8
    oval(c, '#0b452f66', x + r * 0.85, y + r * 0.6, r * 1.65, r * 0.82, 0.65)
    c.shadowBlur = 0
  })
}

// A sharper patch of the mapped course around the ball, laid over the atlas.
export function makeDetail(h: Hole, m: CourseMap, at: Point, canvas: HTMLCanvasElement) {
  const size = 64, density = 16
  const left = at.x - size / 2, top = at.y - size * 0.7
  canvas.width = canvas.height = size * density
  const c = canvas.getContext('2d')!
  const rand = randomSource(Math.floor(at.x * 31 + at.y * 17))
  c.scale(density, density)
  c.translate(-left, -top)
  const [l, t, r, b] = m.area
  c.fillStyle = '#35834d'
  c.fillRect(left, top, size, size)
  c.fillStyle = '#519e40'
  c.fillRect(l, t, r - l, b - t)
  c.strokeStyle = '#f8f6cc96'
  c.lineWidth = 0.42
  c.setLineDash([1.3, 1.3])
  c.strokeRect(l, t, r - l, b - t)
  c.setLineDash([])
  for (let i = 0; i < 900; i++) {
    const x = left + rand() * size, y = top + rand() * size
    line(c, i % 2 ? '#cff37733' : '#154e3630', 0.16, x, y, x + 0.27, y - 0.44)
  }
  paintMap(c, m, rand)
  for (const { x, y, r: tr } of treesOf(h)) {
    if (Math.abs(x - at.x) < size && Math.abs(y - at.y) < size) oval(c, '#0b452f66', x + tr * 0.5, y + tr * 0.35, tr * 1.05, tr * 0.7, 0.65)
  }
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = i % 2 ? '#f9ffb540' : '#1248292b'
    c.fillRect(left + rand() * size, top + rand() * size, rand() * 0.3, 0.08)
  }
  c.globalCompositeOperation = 'destination-in'
  const fade = c.createRadialGradient(at.x, at.y - 12, 8, at.x, at.y - 12, 30)
  fade.addColorStop(0, '#000')
  fade.addColorStop(0.55, '#000')
  fade.addColorStop(1, '#0000')
  c.fillStyle = fade
  c.fillRect(left, top, size, size)
  return { canvas, left, top, density }
}

type View = {
  h: Hole
  atlas: ReturnType<typeof makeCourse>
  detail: ReturnType<typeof makeDetail> | null
  ball: Frame
  camera: Camera
  aim: Swing | null
  club: Club | null
  travel: number
  origin: Point
  target: Point | null
  ghost: Frame[] | null
  trail: Frame[]
  time: number
  shake: number
}

function flag(c: Context, zoom: number, time: number, cup: number, wind: number) {
  c.save()
  oval(c, '#f0ffb9', 0, 0, cup + 1.2, cup * 0.64 + 1.2)
  oval(c, '#153f2e', 0, 0, cup, cup * 0.64)
  const scale = Math.min(1.6, Math.max(0.6, cup * 0.07, zoom * 0.04))
  c.scale(scale, scale)
  line(c, '#1840264d', 3, 0, 0, 27, 14)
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

export function draw(c: Context, view: View, width: number, height: number) {
  if (!width || !height) return
  const { h, atlas, detail, ball, camera, aim, club, travel, origin, target, ghost, trail, time, shake } = view
  const { project, matrix } = projection(camera, width, height, shake * Math.sin(time * 170), shake * Math.cos(time * 201))
  for (const layer of detail ? [atlas, detail] : [atlas]) {
    const transform = `matrix3d(${matrix(layer.left, layer.top, layer.density).join(',')})`
    if (layer.canvas.style.transform !== transform) layer.canvas.style.transform = transform
  }
  c.clearRect(0, 0, width, height)
  const surface = lie(h, ball)
  const cup = project({ x: 0, y: 0 })
  const ground = project({ x: ball.x, y: ball.y })
  const center = project(ball)
  const screen = (p: ReturnType<typeof project>) => p.depth > 0 && p.y > 0.235 * height && p.y < height
  const wx = Math.cos(camera.yaw) * h.wind.x + Math.sin(camera.yaw) * h.wind.y
  const wy = -Math.sin(camera.yaw) * h.wind.x + Math.cos(camera.yaw) * h.wind.y
  const breeze = distance(h.wind)
  // One shared enlargement keeps the ball and the cup in proportion.
  const stance = project(origin)
  const natural = ballRadius * Math.max(0.01, project(camera).scale)
  const size = Math.min(height * 0.012, width * 0.024, Math.max(5.5, natural))
  const enlarge = size / natural

  const lakes: Oval[] = h.map
    ? h.map.water.map(({ box: [x0, y0, x1, y1] }) => [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0])
    : h.water
  for (const [n, o] of lakes.entries()) {
    for (let i = 1; i <= 72; i++) {
      const x = o[0] + Math.sin(23 * i) * o[2] + Math.sin(i + time) * 1.7
      const y = o[1] + Math.cos(17 * i) * o[3]
      if (h.map ? !within({ x, y }, h.map.water[n]) : !inside({ x, y }, o)) continue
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
    const r = p.tree.r * p.scale * (p.tree.tall === 4 ? 0.86 : 1)
    const top = p.y - p.tree.tall * r
    const inLane = Math.abs(p.x - width / 2) < r + 56 && top < ground.y + 12 && p.y > cup.y - 8
    const nearBall = p.depth < camera.back + 8 && Math.abs(p.x - ground.x) < r + 28
    c.globalAlpha = inLane || nearBall ? 0.12 : Math.min(1, Math.max(0, (p.y / height - 0.234) * 32))
    const sway = (wx * 0.012 + Math.sin(time * 1.8 + p.tree.x) * 0.006 * breeze)
    c.save()
    c.translate(p.x, p.y)
    c.transform(1, 0, -sway, 1, 0, 0)
    c.drawImage(p.tree.sprite, -r, top - p.y, r * 2, p.tree.tall * r)
    c.restore()
  }
  c.globalAlpha = 1
  if (surface === 'Green' && !trail.length) {
    const [x0, y0, x1, y1] = greenBox(h)
    for (let x = x0; x <= x1; x += 2.5) for (let y = y0; y <= y1; y += 2.5) {
      const t = (time * 0.46) % 1
      const pos = { x: x + h.slope.x * t * 3, y: y + h.slope.y * t * 3 }
      if (!onGreen(h, pos)) continue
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
  for (const side of [-1, 1]) {
    const marker = project({ x: h.tee.x + side * 2.6, y: h.tee.y })
    if (!screen(marker)) continue
    const mr = Math.max(1.5, ballRadius * 0.8 * enlarge * marker.scale)
    oval(c, '#123a266b', marker.x + mr * 0.4, marker.y, mr * 1.2, mr * 0.4)
    oval(c, '#fffbe7', marker.x, marker.y - mr * 0.9, mr)
    oval(c, '#c9d6c4', marker.x + mr * 0.25, marker.y - mr * 0.65, mr * 0.55)
    oval(c, '#fffbe7', marker.x - mr * 0.1, marker.y - mr * 1.05, mr * 0.7)
  }
  if (screen(cup)) {
    c.save()
    c.translate(cup.x, cup.y)
    flag(c, cup.scale, time, Math.max(3, cupRadius * enlarge * cup.scale), wx)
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
    const length = range(club, surface) * aim.power
    const { x, y } = aim.direction
    const rise = Math.tan(clubs[club].loft * Math.PI / 180) * length
    const land = landing(h, ball, club, aim.direction, aim.power)
    const drift = { x: land.x - (ball.x + length * x), y: land.y - (ball.y + length * y) }
    let prev: Point = ground
    for (let i = 1; i < 360; i++) {
      const t = i / 360
      const p = project({ x: ball.x + length * t * x + drift.x * t * t, y: ball.y + length * t * y + drift.y * t * t, z: rise * t * (1 - t) })
      if (p.depth < 0 || distance(p, prev) < 12) continue
      oval(c, '#25522b88', p.x, p.y + 1.3, 3.2)
      oval(c, '#fffefa', p.x, p.y, 2.9)
      prev = p
    }
    const mark = project(land)
    const ground2 = lie(h, land)
    oval(c, ground2 === 'Water' || ground2 === 'Out' ? '#ff4b2e99' : '#ffdb4273', mark.x, mark.y, 13, 6)
    c.strokeStyle = '#fff'
    c.lineWidth = 2
    c.stroke()
    const label = `${ground2 === 'Out' ? 'OB' : ground2} · ${Math.round(distance(land))} m left`
    c.font = "850 12px 'Nunito Variable', sans-serif"
    const w = c.measureText(label).width + 16
    const lx = Math.max(w / 2 + 6, Math.min(width - w / 2 - 6, mark.x))
    const ly = Math.min(height - 20, mark.y + 24)
    c.fillStyle = '#0f3e34e6'
    c.beginPath()
    c.roundRect(lx - w / 2, ly - 11, w, 22, 11)
    c.fill()
    c.fillStyle = '#fffbe7'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(label, lx, ly + 1)
  }
  for (let i = 0; i < trail.length; i++) {
    const p = project(trail[i])
    if (p.depth > 0) oval(c, '#ffffff77', p.x, p.y, (i + 1) / trail.length * 5)
  }
  const radius = trail.length ? Math.min(size, Math.max(3.5, ballRadius * enlarge * center.scale)) : Math.min(size * 1.3, ballRadius * enlarge * center.scale)
  const tee = surface === 'Tee' && !trail.length
  oval(c, '#123a266b', ground.x + radius * 0.45 + ball.z, ground.y, radius * 1.18, radius * 0.38)
  const ballY = center.y - radius * (tee ? 1.86 : 0.95)
  const clubSize = Math.min(size * 1.3, ballRadius * enlarge * stance.scale)
  const stanceY = stance.y - clubSize * (lie(h, origin) === 'Tee' ? 1.86 : 0.95)
  const showClub = club && travel > -1.25 && stance.depth > 0
  // The club sits between camera and ball until it swings through.
  if (showClub && travel < -0.12) drawClub(c, club, stance.x, stanceY, clubSize, travel)
  drawBall(c, center.x, ballY, radius, tee)
  if (showClub && travel >= -0.12) drawClub(c, club, stance.x, stanceY, clubSize, travel)
  const streaks = Math.round(12 + breeze * 6)
  for (let i = 0; i < streaks; i++) {
    const speed = 18 + (i % 4) * 6
    const x = (i * 238.4 + time * wx * speed + width * 9999) % width
    const y = (i * 107.8 + time * wy * speed + height * 9999) % height
    const len = 3 + (i % 3)
    c.globalAlpha = 0.25 + 0.25 * Math.sin(time * 2 + i)
    line(c, '#ffffe0', 1.5, x, y, x + wx * len, y + wy * len)
  }
  c.globalAlpha = 1
  // A few leaves blow across the course in stronger wind.
  if (breeze >= 3) for (let i = 0; i < Math.round(breeze * 1.5); i++) {
    const x = (i * 151.3 + time * wx * 22 + width * 9999) % width
    const y = height * 0.3 + (i * 83.1 + time * wy * 22 + height * 9999) % (height * 0.6)
    oval(c, i % 2 ? '#c9d65a' : '#7fb444', x, y + Math.sin(time * 3 + i) * 6, 3.2, 1.6, time * 4 + i)
  }
}

export function mapFrame(h: Hole, width: number, height: number) {
  const [l, t, r, b] = area(h)
  const z = Math.min(width / (r - l), height / (b - t))
  return { z, x: width / 2 - (l + r) / 2 * z, y: height / 2 - (t + b) / 2 * z }
}

export function minimap(c: Context, { h, ball, atlas, aim, club, target }: View, large = false) {
  const { width, height } = c.canvas
  const { z, x: ox, y: oy } = mapFrame(h, width, height)
  const k = large ? 1.6 : 1
  c.save()
  c.fillStyle = '#35834d'
  c.fillRect(0, 0, width, height)
  c.translate(ox, oy)
  c.scale(z, z)
  c.drawImage(atlas.canvas, atlas.left, atlas.top, atlas.width, atlas.height)
  for (const tree of treesOf(h)) oval(c, '#2f7a35', tree.x, tree.y, tree.r)
  if (large && club) {
    const reach = range(club, lie(h, ball))
    c.strokeStyle = '#ffffffaa'
    c.lineWidth = 2 / z
    c.setLineDash([8 / z, 8 / z])
    c.beginPath()
    c.arc(ball.x, ball.y, reach, 0, tau)
    c.stroke()
    c.setLineDash([])
  }
  const mark = aim && club ? landing(h, ball, club, aim.direction, aim.power) : target
  if (mark) {
    line(c, '#fffefa', 3 * k / z, ball.x, ball.y, mark.x, mark.y)
    oval(c, '#ffdb42', mark.x, mark.y, 10 * k / z)
  }
  oval(c, '#fff', 0, 0, 9 * k / z)
  oval(c, '#ff4b2e', 0, 0, 6 * k / z)
  oval(c, '#123a30', ball.x, ball.y, 10 * k / z)
  oval(c, '#fff', ball.x, ball.y, 7 * k / z)
  c.restore()
}

import type { Club } from './physics'

type Context = CanvasRenderingContext2D

function gradient(c: Context, x: number, y: number, w: number, h: number, colors: string[]) {
  const fill = c.createLinearGradient(x, y, x + w, y + h)
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color))
  return fill
}

export function pineSprite(variant: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 160
  canvas.height = 320
  const c = canvas.getContext('2d')!
  c.fillStyle = gradient(c, 72, 0, 16, 0, ['#59412a', '#9f723f', '#352e1f'])
  c.fillRect(72, 210, 16, 110)
  const palettes = [
    ['#73b73d', '#338345', '#14583b', '#0b462e'],
    ['#469e59', '#207452', '#0d5846', '#0a4338'],
    ['#a4c74c', '#519538', '#256633', '#165231'],
  ]
  for (let i = 0; i < 6; i++) {
    const r = 79 - i * 10, base = 286 - i * 38, tip = base - 131 + i * 7
    const path = new Path2D(`M80 ${tip} Q${80 - r * 0.53} ${base - 37} ${80 - r} ${base - 14}
      Q80 ${base + 20} ${80 + r} ${base - 14} Q${80 + r * 0.45} ${base - 46} 80 ${tip}`)
    c.fillStyle = gradient(c, 80 - r, 0, r * 2, 0, palettes[variant])
    c.fill(path)
    c.fillStyle = '#072f2c40'
    c.fill(new Path2D(`M80 ${tip}L${80 + r * 0.08} ${base}L${80 + r * 0.76} ${base - 10}Z`))
    c.fillStyle = '#dcff894a'
    c.fill(new Path2D(`M80 ${tip}L${80 - r * 0.43} ${base - 32}L${80 - r * 0.19} ${base - 41}Z`))
  }
  return canvas
}

// Broadleaf trees for the mapped course. The base sits at the bottom centre.
export function leafSprite(kind: string, variant: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 200
  canvas.height = 200
  const c = canvas.getContext('2d')!
  const palettes = [
    ['#8fc24a', '#4f9a3c', '#24693a', '#164d31'],
    ['#6fb04a', '#3a8a45', '#1d5f3c', '#124630'],
    ['#a8c552', '#6aa23a', '#3b7633', '#23552c'],
  ]
  const [light, mid, dark, deep] = palettes[variant % 3]
  const bush = kind === 'bush'
  const wide = kind === 'wide' || kind === 'clump'
  if (!bush) {
    c.fillStyle = gradient(c, 92, 0, 16, 0, ['#5d4330', '#9a7048', '#3a2e22'])
    c.fillRect(93, 110, 14, 90)
  }
  const cy = bush ? 158 : wide ? 98 : 84
  const rx = wide ? 92 : bush ? 88 : 78
  const ry = bush ? 40 : wide ? 58 : 70
  const blobs = [[0, 0, 1], [-0.45, 0.18, 0.62], [0.45, 0.2, 0.62], [-0.2, -0.4, 0.6], [0.25, -0.35, 0.58]]
  for (const [bx, by, s] of blobs) {
    const x = 100 + bx * rx, y = cy + by * ry
    const fill = c.createRadialGradient(x - rx * s * 0.35, y - ry * s * 0.4, 2, x, y, rx * s)
    fill.addColorStop(0, light)
    fill.addColorStop(0.45, mid)
    fill.addColorStop(0.85, dark)
    fill.addColorStop(1, deep)
    c.fillStyle = fill
    c.beginPath()
    c.ellipse(x, y, Math.min(rx * s, 98 - Math.abs(x - 100)), ry * s, 0, 0, Math.PI * 2)
    c.fill()
  }
  return canvas
}

export function acaciaSprite(variant: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 200
  const c = canvas.getContext('2d')!
  c.strokeStyle = '#5a4330'
  c.lineCap = 'round'
  c.lineWidth = 11
  c.beginPath(); c.moveTo(100, 200); c.lineTo(100, 120); c.stroke()
  c.lineWidth = 6
  c.beginPath(); c.moveTo(100, 125); c.lineTo(62, 72); c.moveTo(100, 125); c.lineTo(140, 70); c.moveTo(100, 122); c.lineTo(104, 66); c.stroke()
  const [light, mid, dark] = variant % 2 ? ['#a9bf4c', '#6f9a3a', '#3f6e32'] : ['#93b84a', '#5f8f3c', '#356432']
  for (const [x, y, rx, ry, color] of [[100, 70, 96, 20, dark], [100, 60, 88, 18, mid], [70, 54, 50, 12, light], [128, 56, 44, 10, light]] as const) {
    c.fillStyle = color
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill()
  }
  return canvas
}

export function jacarandaSprite(variant: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 200
  const c = canvas.getContext('2d')!
  c.fillStyle = gradient(c, 92, 0, 16, 0, ['#4d3a2e', '#8a6a52', '#33281f'])
  c.fillRect(93, 110, 14, 90)
  const palette = variant % 2 ? ['#d7b8ff', '#a77be0', '#6f4aa8'] : ['#c9a6f5', '#9470d0', '#5e3f96']
  for (const [x, y, r] of [[100, 84, 62], [58, 100, 42], [142, 100, 42], [80, 56, 40], [124, 58, 38]]) {
    const fill = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 2, x, y, r)
    fill.addColorStop(0, palette[0]); fill.addColorStop(0.5, palette[1]); fill.addColorStop(1, palette[2])
    c.fillStyle = fill
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill()
  }
  return canvas
}

export function rockSprite() {
  const canvas = document.createElement('canvas')
  canvas.width = 120; canvas.height = 80
  const c = canvas.getContext('2d')!
  c.fillStyle = gradient(c, 0, 10, 0, 70, ['#c9c2b2', '#8f8778', '#5f5a50'])
  c.fill(new Path2D('M6 78Q10 30 44 16Q70 4 92 22Q114 40 114 78Z'))
  c.fillStyle = '#ffffff33'
  c.fill(new Path2D('M30 30Q50 14 74 18Q52 26 40 44Z'))
  return canvas
}

// A darker copy of a sprite for trees near the camera.
export function shaded(sprite: HTMLCanvasElement, amount: number) {
  const canvas = document.createElement('canvas')
  canvas.width = sprite.width; canvas.height = sprite.height
  const c = canvas.getContext('2d')!
  c.drawImage(sprite, 0, 0)
  c.globalCompositeOperation = 'source-atop'
  c.fillStyle = `rgba(10,30,20,${amount})`
  c.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

export function drawBall(c: Context, x: number, y: number, radius: number, tee: boolean) {
  c.save()
  c.translate(x, y)
  c.scale(radius, radius)
  if (tee) {
    c.fillStyle = '#e84629'
    c.fill(new Path2D('M-.42 .85H.42L.11 1.2L.07 1.5H-.07L-.11 1.2Z'))
    c.fillStyle = '#ffb659'
    c.fill(new Path2D('M-.3 .95L-.06 1.15V1.45L-.12 1.25Z'))
  }
  const ball = c.createRadialGradient(-0.42, -0.56, 0.08, -0.28, -0.3, 1.36)
  ball.addColorStop(0, 'white')
  ball.addColorStop(0.42, '#fcfdf8')
  ball.addColorStop(0.7, '#dae7f0')
  ball.addColorStop(1, '#7196ad')
  c.fillStyle = ball
  c.beginPath()
  c.arc(0, 0, 1, 0, 2 * Math.PI)
  c.fill()
  c.strokeStyle = '#36545360'
  c.lineWidth = 0.04
  c.stroke()
  if (radius > 11) {
    for (let row = -4; row <= 4; row++) for (let col = -4; col <= 4; col++) {
      const a = (col + (row % 2) / 2) * 0.34, b = row * 0.32
      const px = Math.sin(a) * Math.cos(b) * 0.95, py = Math.sin(b) * 0.95
      c.beginPath()
      c.ellipse(px, py, 0.09 * Math.cos(a) * Math.cos(b), 0.09, Math.atan2(py, px), 0, 2 * Math.PI)
      c.fillStyle = `rgba(53,96,130,${0.14 + (px + py) * 0.07})`
      c.fill()
    }
  }
  c.restore()
}

type V3 = [x: number, forward: number, up: number]
type Face = { points: V3[]; color: [number, number, number]; shine?: number }

const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

function solid(faces: Face[], rings: V3[][], color: string, shine = 0.3) {
  const base = rgb(color)
  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r], b = rings[r + 1]
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      faces.push({ points: [a[i], a[j], b[j], b[i]], color: base, shine })
    }
  }
  faces.push({ points: rings[0], color: base, shine }, { points: rings[rings.length - 1], color: base, shine })
}

function rod(faces: Face[], from: V3, to: V3, r0: number, r1: number, color: string, shine = 0.5) {
  const d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  const len = Math.hypot(...d)
  const n: V3 = [d[0] / len, d[1] / len, d[2] / len]
  const side: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u = cross(n, side)
  const ul = Math.hypot(...u)
  const uu: V3 = [u[0] / ul, u[1] / ul, u[2] / ul]
  const v = cross(n, uu)
  const ring = (p: V3, r: number) => Array.from({ length: 8 }, (_, i): V3 => {
    const a = i / 8 * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r
    return [p[0] + uu[0] * c + v[0] * s, p[1] + uu[1] * c + v[1] * s, p[2] + uu[2] * c + v[2] * s]
  })
  solid(faces, [ring(from, r0), ring(to, r1)], color, shine)
}

function cross(a: V3, b: V3): V3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

const faceAt = -1.25
const hands: V3 = [-5.4, -1.3, 11]

function clubModel(name: Club): Face[] {
  const faces: Face[] = []
  let heel: V3
  if (name === 'Wood') {
    // Rounded driver head: flat face toward the target, crown bulging back.
    const rings: V3[][] = []
    for (let k = 0; k <= 9; k++) {
      const t = k / 9
      const back = t * 3.1
      const w = 2.3 * Math.sqrt(Math.max(0.05, 1 - t * t * 0.95))
      const h = 0.95 * (1 - t * 0.6)
      rings.push(Array.from({ length: 18 }, (_, i): V3 => {
        const a = i / 18 * Math.PI * 2
        return [0.2 + Math.cos(a) * w, faceAt - back, 0.95 + Math.sin(a) * h]
      }))
    }
    solid(faces, rings, '#2f4c66', 0.6)
    faces.push({ points: rings[0].map(([x, f, u]): V3 => [x, f + 0.02, u]), color: rgb('#c9d6de'), shine: 0.6 })
    faces.push({ points: [[0.08, faceAt - 0.1, 1.93], [0.32, faceAt - 0.1, 1.93], [0.3, faceAt - 1.4, 1.75], [0.1, faceAt - 1.4, 1.75]], color: rgb('#ffffff'), shine: 0 })
    heel = [-1.95, faceAt - 0.35, 1.35]
  } else if (name === 'Putter') {
    const box = (x0: number, x1: number, f0: number, f1: number, u0: number, u1: number, color: string) => {
      const ring = (u: number): V3[] => [[x0, f0, u], [x1, f0, u], [x1, f1, u], [x0, f1, u]]
      solid(faces, [ring(u0), ring(u1)], color, 0.4)
    }
    box(-2.2, 2.4, faceAt - 1.2, faceAt, 0.05, 1.05, '#cfd9e0')
    box(-1.4, 1.6, faceAt - 2.4, faceAt - 1.15, 0.05, 0.65, '#9fb0bc')
    box(-2.1, 2.3, faceAt - 1.23, faceAt - 1.18, 0.28, 0.8, '#e55b36')
    faces.push({ points: [[-0.12, faceAt - 0.05, 1.07], [0.12, faceAt - 0.05, 1.07], [0.12, faceAt - 1.15, 1.07], [-0.12, faceAt - 1.15, 1.07]], color: rgb('#e55b36'), shine: 0 })
    heel = [-1.85, faceAt - 0.45, 1.05]
  } else {
    const loft = name === 'Wedge' ? 1.25 : name === '9 Iron' ? 0.95 : 0.6
    const tall = name === 'Wedge' ? 2.15 : name === '9 Iron' ? 2 : 1.8
    // Blade sections from heel to toe; the face leans back with loft.
    const lean = (u: number) => faceAt - loft * u / tall
    const backAt = (u: number, top: number) => {
      const k = Math.max(0, (u - 0.5) / (top - 0.5))
      return (faceAt - 0.8) + (lean(top) - 0.22 - (faceAt - 0.8)) * k
    }
    const section = (x: number, top: number): V3[] => [
      [x, faceAt, 0.05],
      [x, lean(top), top],
      [x, lean(top) - 0.22, top],
      [x, faceAt - 0.8, 0.5],
      [x, faceAt - 0.9, 0.05],
    ]
    const xs = [-1.9, 2.0, 2.3]
    const tops = [0.58, 1, 0.84].map(t => t * tall)
    solid(faces, xs.map((x, i) => section(x, tops[i])), '#c8d4dc', 0.55)
    // Cavity on the back of the blade, facing the camera.
    const at = (x: number, k: number): V3 => {
      const top = tops[0] + (tops[1] - tops[0]) * (x - xs[0]) / (xs[1] - xs[0])
      const u = 0.5 + (top - 0.5) * k
      return [x, backAt(u, top) - 0.12, u]
    }
    faces.push({ points: [at(-1.4, 0.18), at(1.7, 0.18), at(1.7, 0.75), at(-1.4, 0.75)], color: rgb('#71848f'), shine: 0.2 })
    heel = [-1.95, faceAt - 0.3, 1.0]
  }
  const hosel: V3 = [heel[0] - 0.35, heel[1] + 0.05, heel[2] + 1.1]
  rod(faces, heel, hosel, 0.32, 0.2, '#b8c6d0')
  const gripAt: V3 = [hands[0] + (hosel[0] - hands[0]) * 0.24, hands[1] + (hosel[1] - hands[1]) * 0.24, hands[2] + (hosel[2] - hands[2]) * 0.24]
  rod(faces, hosel, gripAt, 0.15, 0.19, '#d5dee5', 0.7)
  rod(faces, gripAt, hands, 0.28, 0.32, '#1f2c36', 0.15)
  return faces
}

const models = new Map<Club, Face[]>()

const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const turn = (v: V3, axis: V3, angle: number): V3 => {
  const k = unit(axis), c = Math.cos(angle), s = Math.sin(angle), d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2]
  const w = cross(k, v)
  return [v[0] * c + w[0] * s + k[0] * d * (1 - c), v[1] * c + w[1] * s + k[1] * d * (1 - c), v[2] * c + w[2] * s + k[2] * d * (1 - c)]
}
const around = (p: V3, pivot: V3, axis: V3, angle: number): V3 => {
  const q = turn([p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]], axis, angle)
  return [q[0] + pivot[0], q[1] + pivot[1], q[2] + pivot[2]]
}

// One swing angle drives the club. 0 is address, positive is the backswing,
// negative is the follow-through. From behind a right-handed golfer the club
// goes back to the right, then through to the left.
function swingAngle(name: Club, travel: number) {
  const t = Math.max(-1.2, Math.min(1, travel))
  if (name === 'Putter') return t >= 0 ? t * 1.48 : t * 1.62
  if (t >= 0) return t * 1.55 + t * t * 0.5
  return t * 2.55
}
function planeAxis(name: Club): V3 {
  return name === 'Putter' ? unit([0.02, -0.16, -0.99]) : unit([-0.46, -0.76, -0.46])
}
function swingAngles(name: Club, travel: number, lag = 0) {
  const angle = swingAngle(name, travel)
  // Wrists set on the way back, stay loaded into the downswing, then release.
  let hinge = 0
  if (name !== 'Putter') {
    const set = Math.min(1, Math.max(0, (travel - 0.08) / 0.7))
    hinge = (lag > 0 ? Math.max(set, Math.min(1, lag)) : set) * 0.38
    if (travel < 0) hinge = 0
  }
  const hip = name === 'Putter' ? angle * 0.07 : angle * 0.22
  const shoulder = name === 'Putter' ? angle * 0.12 : angle * 0.36
  const weight = name === 'Putter' ? travel * 0.18 : travel >= 0 ? travel * 0.7 : travel * 0.95
  return { angle, hinge, hip, shoulder, weight, axis: planeAxis(name) }
}

const chest: V3 = [-6.2, -2.2, 14.2]
const hipJoint: V3 = [-6.4, -2.35, 8.3]

function swung(p: V3, name: Club, travel: number, lag = 0): V3 {
  const { angle, hinge, shoulder, weight, axis } = swingAngles(name, travel, lag)
  const hinged = around(p, hands, axis, hinge)
  const lifted = around(hinged, chest, axis, angle)
  const turned = around(lifted, [chest[0], chest[1], 0], [0, 0, 1], shoulder)
  return [turned[0] + weight, turned[1], turned[2]]
}

// A right-handed club seen from behind the ball: the face points at the
// target and the shaft rises to the left. Positive travel is the backswing,
// negative travel the follow-through.
export function drawClub(c: Context, name: Club, x: number, y: number, size: number, travel: number, lag = 0) {
  let model = models.get(name)
  if (!model) models.set(name, model = clubModel(name))
  const swing = (p: V3) => swung(p, name, travel, lag)
  const scale = size * 0.78
  const screen = ([px, pf, pu]: V3) => [x + px * scale, y + size * 0.28 - ((pu - 1) * 0.9 + pf * 0.55) * scale]
  const light: V3 = [-0.45, -0.55, 0.7]
  const ll = Math.hypot(...light)
  const drawn = model.map(face => {
    const pts = face.points.map(swing)
    const a: V3 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]]
    const b: V3 = [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]]
    const n = cross(a, b)
    const nl = Math.hypot(...n) || 1
    // Two-sided lighting so winding order does not matter.
    const facing = (n[1] * -0.9 + n[2] * 0.55) / nl
    const s = facing < 0 ? -1 : 1
    const diffuse = Math.max(0, s * (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]) / (nl * ll))
    const spec = Math.pow(diffuse, 8) * (face.shine ?? 0) * 120
    const shade = face.color.map(v => Math.min(255, v * (0.5 + diffuse * 0.65) + spec))
    const depth = pts.reduce((sum, p) => sum + p[1] - p[2] * 0.6, 0) / pts.length
    return { pts: pts.map(screen), depth, fill: `rgb(${shade.map(Math.round).join(',')})` }
  }).sort((p, q) => q.depth - p.depth)
  c.save()
  const [sx, sy] = screen(swing([0.3, faceAt - 1, 0]))
  c.fillStyle = `rgba(18,58,38,${Math.max(0, 0.3 - Math.abs(travel) * 0.25)})`
  c.beginPath()
  c.ellipse(sx + size * 0.3, sy + size * 0.15, size * 1.9, size * 0.55, 0, 0, Math.PI * 2)
  c.fill()
  // Clubhead trail through the downswing and just past impact.
  if ((lag > 0.05 || (travel < 0.05 && travel > -0.8)) && name !== 'Putter') {
    const tip: V3 = [0.2, faceAt - 0.4, 1]
    c.lineCap = 'round'
    c.lineJoin = 'round'
    for (let i = 4; i >= 1; i--) {
      const back = Math.min(1, travel + i * 0.16)
      const from = screen(swung(tip, name, back, Math.max(0, lag - i * 0.12)))
      const to = screen(swung(tip, name, Math.min(1, travel + (i - 1) * 0.16), Math.max(0, lag - (i - 1) * 0.12)))
      c.strokeStyle = `rgba(244,251,255,${0.16 + (4 - i) * 0.12})`
      c.lineWidth = Math.max(2, size * (0.1 + (4 - i) * 0.04))
      c.beginPath()
      c.moveTo(from[0], from[1])
      c.lineTo(to[0], to[1])
      c.stroke()
    }
  }
  c.lineJoin = 'round'
  c.lineWidth = 1
  for (const f of drawn) {
    c.beginPath()
    for (const [px, py] of f.pts) c.lineTo(px, py)
    c.closePath()
    c.fillStyle = f.fill
    c.strokeStyle = f.fill
    c.fill()
    c.stroke()
  }
  c.restore()
}

// Stylised right-handed golfer from behind. Hips, shoulders and arms follow the swing.
export function drawGolfer(c: Context, name: Club, x: number, y: number, size: number, travel: number, lag = 0) {
  const scale = size * 0.78
  const screen = ([px, pf, pu]: V3) => [x + px * scale, y + size * 0.28 - ((pu - 1) * 0.9 + pf * 0.55) * scale]
  const grip = swung(hands, name, travel, lag)
  const { hip, shoulder, weight } = swingAngles(name, travel, lag)
  const shift = (p: V3): V3 => [p[0] + weight, p[1], p[2]]
  const turnHip = (p: V3) => shift(around(p, [hipJoint[0], hipJoint[1], 0], [0, 0, 1], hip))
  const turnShoulder = (p: V3) => shift(around(p, [chest[0], chest[1], 0], [0, 0, 1], shoulder))
  const limb = (a: V3, b: V3, width: number, color: string) => {
    const [x0, y0] = screen(a), [x1, y1] = screen(b)
    c.strokeStyle = color
    c.lineWidth = Math.max(1.5, width * scale)
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x0, y0)
    c.lineTo(x1, y1)
    c.stroke()
  }
  const blob = (p: V3, rx: number, ry: number, color: string) => {
    const [sx, sy] = screen(p)
    c.fillStyle = color
    c.beginPath()
    c.ellipse(sx, sy, Math.max(1, rx * scale), Math.max(1, ry * scale), 0, 0, Math.PI * 2)
    c.fill()
  }
  const pelvis = turnHip(hipJoint)
  const leadHip = turnHip([-7.7, -1.9, 8.1])
  const trailHip = turnHip([-5.1, -2.7, 8.1])
  const leadKnee: V3 = [mix(leadHip, turnHip([-8.4, -1.1, 0.4]), 0.52)[0] - 0.15, mix(leadHip, turnHip([-8.4, -1.1, 0.4]), 0.52)[1], 4.3]
  const trailLift = travel < -0.35 ? Math.min(1.4, (-travel - 0.35) * 1.6) : 0
  const trailFoot = turnHip([-4.5, -2.8, 0.35 + trailLift])
  const leadFoot = turnHip([-8.4, -1.05, 0.3])
  const trailKnee: V3 = [mix(trailHip, trailFoot, 0.5)[0] + 0.2, mix(trailHip, trailFoot, 0.5)[1], 4.1 + trailLift * 0.4]
  const leadShoulder = turnShoulder([-8.35, -1.85, 16.3])
  const trailShoulder = turnShoulder([-4.15, -2.65, 16.15])
  const neck = turnShoulder([-6.25, -2.15, 17.3])
  // The head stays down on the ball while the body turns.
  const head = shift([-6.3, -2.05, 18.7])
  const bend = Math.min(1, Math.abs(travel) + lag * 0.4)
  const leadElbow = mix(leadShoulder, grip, 0.5)
  const trailElbow = mix(mix(trailShoulder, grip, 0.42), turnShoulder([-3.6, -3.3, 12.2]), 0.28 + bend * 0.34)
  c.save()
  blob([-6.2 + weight * 0.4, -2.2, 0.12], 3.6, 1.15, '#123a2638')
  limb(leadHip, leadKnee, 1.35, '#1b3c4c')
  limb(leadKnee, leadFoot, 1.15, '#1b3c4c')
  limb(trailHip, trailKnee, 1.35, '#173642')
  limb(trailKnee, trailFoot, 1.15, '#173642')
  blob(leadFoot, 0.95, 0.4, '#f7fafb')
  blob(trailFoot, 0.95, 0.4, '#e7eef1')
  limb(trailShoulder, trailElbow, 1.05, '#e7b892')
  limb(trailElbow, grip, 0.9, '#e7b892')
  const shirt = [leadShoulder, trailShoulder, trailHip, leadHip].map(screen)
  c.fillStyle = '#f4f0e4'
  c.beginPath()
  c.moveTo(shirt[0][0], shirt[0][1])
  c.lineTo(shirt[1][0], shirt[1][1])
  c.lineTo(shirt[2][0], shirt[2][1])
  c.lineTo(shirt[3][0], shirt[3][1])
  c.closePath()
  c.fill()
  limb(leadShoulder, trailShoulder, 1.55, '#f7f4ea')
  limb(pelvis, neck, 1.7, '#efe8d8')
  limb(leadShoulder, leadElbow, 1.02, '#f0c7a4')
  limb(leadElbow, grip, 0.88, '#f0c7a4')
  blob(grip, 0.7, 0.55, '#f6d7bc')
  blob(head, 1.42, 1.52, '#f0c7a4')
  blob([head[0], head[1] - 0.12, head[2] + 0.9], 1.62, 0.58, '#123e34')
  blob([head[0] + 0.85, head[1] + 0.15, head[2] + 0.72], 0.78, 0.3, '#ffdb42')
  c.restore()
}

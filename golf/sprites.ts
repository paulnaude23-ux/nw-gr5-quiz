import { clubs, type Club } from './physics'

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
  const bush = kind === 'bush'
  canvas.width = 220
  canvas.height = bush ? 170 : 360
  const c = canvas.getContext('2d')!
  const palettes = [
    ['#8fca4e', '#4f9440', '#246338', '#143f28'],
    ['#7bb646', '#3f833c', '#1d5532', '#123828'],
    ['#9dcc52', '#5a9a40', '#2a6a36', '#184830'],
  ]
  const [light, mid, dark, deep] = palettes[variant % 3]
  const wide = kind === 'wide' || kind === 'clump'
  if (!bush) {
    const trunk = c.createLinearGradient(96, 0, 124, 0)
    trunk.addColorStop(0, '#6a4a30')
    trunk.addColorStop(0.45, '#a67a4c')
    trunk.addColorStop(1, '#3d2c1e')
    c.fillStyle = trunk
    c.beginPath()
    c.moveTo(104, 168)
    c.lineTo(116, 168)
    c.lineTo(122, 352)
    c.lineTo(98, 352)
    c.closePath()
    c.fill()
    c.strokeStyle = '#3a2818'
    c.lineWidth = 1.4
    for (let y = 190; y < 340; y += 16) {
      c.beginPath()
      c.moveTo(106, y)
      c.quadraticCurveTo(110, y + 6, 114, y + 2)
      c.stroke()
    }
    c.strokeStyle = '#5a3c24'
    c.lineWidth = 5
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(110, 176)
    c.lineTo(78, 132)
    c.moveTo(110, 168)
    c.lineTo(146, 126)
    c.stroke()
  }
  const cy = bush ? 96 : wide ? 148 : 128
  const rx = wide ? 100 : bush ? 96 : 86
  const ry = bush ? 52 : wide ? 78 : 108
  const clusters = bush ? 16 : 34
  for (let i = 0; i < clusters; i++) {
    const a = i * 2.399 + variant
    const ring = 0.18 + (i % 7) * 0.11
    const x = 110 + Math.cos(a) * rx * ring
    const y = cy + Math.sin(a * 1.3) * ry * ring * 0.85 - (bush ? 0 : 8)
    const s = 0.28 + (i % 5) * 0.05
    const shade = y < cy - ry * 0.15 ? light : y > cy + ry * 0.2 ? dark : mid
    const fill = c.createRadialGradient(x - 8, y - 10, 2, x, y, rx * s)
    fill.addColorStop(0, shade)
    fill.addColorStop(0.55, mid)
    fill.addColorStop(1, i % 3 ? dark : deep)
    c.fillStyle = fill
    c.beginPath()
    c.ellipse(x, y, rx * s, ry * s * 0.72, a * 0.2, 0, Math.PI * 2)
    c.fill()
  }
  // A sunlit crown so the canopy reads as leaves, not a flat blob.
  const crown = c.createRadialGradient(92, cy - ry * 0.45, 4, 110, cy, rx)
  crown.addColorStop(0, light + 'cc')
  crown.addColorStop(0.45, mid + '55')
  crown.addColorStop(1, deep + '00')
  c.fillStyle = crown
  c.beginPath()
  c.ellipse(110, cy, rx * 0.92, ry * 0.9, 0, 0, Math.PI * 2)
  c.fill()
  return canvas
}

export function jacarandaSprite(variant: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 220
  canvas.height = 340
  const c = canvas.getContext('2d')!
  const trunk = c.createLinearGradient(98, 0, 122, 0)
  trunk.addColorStop(0, '#5a4030')
  trunk.addColorStop(0.5, '#8d684c')
  trunk.addColorStop(1, '#33261c')
  c.fillStyle = trunk
  c.fillRect(100, 168, 18, 172)
  const palette = variant % 2 ? ['#e0c4ff', '#b084ea', '#6d48a8'] : ['#d4b0f6', '#9a6fd4', '#5c3c96']
  for (let i = 0; i < 22; i++) {
    const a = i * 2.2 + variant
    const x = 110 + Math.cos(a) * (18 + (i % 5) * 12)
    const y = 118 + Math.sin(a * 1.4) * (16 + (i % 4) * 10)
    const r = 28 + (i % 4) * 6
    const fill = c.createRadialGradient(x - r * 0.3, y - r * 0.35, 2, x, y, r)
    fill.addColorStop(0, palette[0]); fill.addColorStop(0.55, palette[1]); fill.addColorStop(1, palette[2])
    c.fillStyle = fill
    c.beginPath(); c.ellipse(x, y, r, r * 0.78, 0, 0, Math.PI * 2); c.fill()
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
  if (radius > 5) {
    for (let row = -6; row <= 6; row++) for (let col = -6; col <= 6; col++) {
      const a = (col + (row % 2) / 2) * 0.26, b = row * 0.24
      const px = Math.sin(a) * Math.cos(b) * 0.96, py = Math.sin(b) * 0.96
      if (px * px + py * py > 0.86) continue
      const face = Math.max(0.15, Math.cos(a) * Math.cos(b))
      c.beginPath()
      c.ellipse(px, py, 0.07 * face, 0.065, Math.atan2(py, px), 0, 2 * Math.PI)
      c.fillStyle = `rgba(70,110,140,${0.16 + (0.35 - px - py) * 0.12})`
      c.fill()
      c.beginPath()
      c.ellipse(px - 0.015, py - 0.02, 0.028 * face, 0.022, 0, 0, 2 * Math.PI)
      c.fillStyle = 'rgba(255,255,255,0.35)'
      c.fill()
    }
    const shine = c.createRadialGradient(-0.38, -0.48, 0.02, -0.3, -0.4, 0.42)
    shine.addColorStop(0, 'rgba(255,255,255,0.85)')
    shine.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = shine
    c.beginPath()
    c.arc(0, 0, 1, 0, 2 * Math.PI)
    c.fill()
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

const alongShaft = (from: V3, to: V3, t: number): V3 =>
  [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t]

function clubModel(name: Club): Face[] {
  const faces: Face[] = []
  let heel: V3
  if (clubs[name].wood) {
    // Driver stays the biggest head. Fairway woods are shorter and rounder.
    const fairway = name !== 'Driver'
    const depth = fairway ? 2.45 : 3.2
    const wide = fairway ? 1.85 : 2.28
    const tall = fairway ? 0.82 : 1.02
    const rings: V3[][] = []
    for (let k = 0; k <= 16; k++) {
      const t = k / 16
      const back = t * depth
      const w = wide * Math.sqrt(Math.max(0.04, 1 - t * t * 0.9))
      const h = tall * (1 - t * 0.42)
      rings.push(Array.from({ length: 24 }, (_, i): V3 => {
        const a = i / 24 * Math.PI * 2
        // Flatten the sole and keep the crown round.
        const lift = Math.sin(a) < 0 ? Math.sin(a) * h * 0.72 : Math.sin(a) * h
        return [0.15 + Math.cos(a) * w, faceAt - back, 0.78 + lift]
      }))
    }
    solid(faces, rings, '#1a1f26', 0.78)
    // Sole plate reads as a lighter metal edge under the crown.
    faces.push({ points: rings[Math.floor(rings.length * 0.35)].filter((_, i) => i >= 12).map(([x, f, u]): V3 => [x, f, u - 0.02]), color: rgb('#8b97a0'), shine: 0.55 })
    faces.push({ points: rings[0].map(([x, f, u]): V3 => [x * 0.98, f + 0.05, 0.78 + (u - 0.78) * 0.96]), color: rgb('#e8eef2'), shine: 0.95 })
    for (let g = 0; g < 8; g++) {
      const u = 0.28 + g * 0.14
      faces.push({ points: [[-1.15, faceAt + 0.07, u], [1.45, faceAt + 0.07, u], [1.45, faceAt + 0.07, u + 0.03], [-1.15, faceAt + 0.07, u + 0.03]], color: rgb('#7d8b96'), shine: 0.2 })
    }
    faces.push({ points: [[-0.06, faceAt - 0.12, 1.72], [0.14, faceAt - 0.12, 1.72], [0.12, faceAt - 1.35, 1.58], [-0.04, faceAt - 1.35, 1.58]], color: rgb('#f4f7fa'), shine: 0.25 })
    heel = [fairway ? -1.55 : -1.85, faceAt - 0.32, 1.22]
  } else if (name === 'Putter') {
    const box = (x0: number, x1: number, f0: number, f1: number, u0: number, u1: number, color: string, shine = 0.45) => {
      const ring = (u: number): V3[] => [[x0, f0, u], [x1, f0, u], [x1, f1, u], [x0, f1, u]]
      solid(faces, [ring(u0), ring(u1)], color, shine)
    }
    box(-2.15, 2.25, faceAt - 1.15, faceAt, 0.04, 0.98, '#c5d0d8', 0.7)
    box(-1.35, 1.5, faceAt - 2.35, faceAt - 1.1, 0.04, 0.58, '#8ea0ac', 0.4)
    faces.push({ points: [[-1.7, faceAt + 0.03, 0.22], [1.8, faceAt + 0.03, 0.22], [1.8, faceAt + 0.03, 0.78], [-1.7, faceAt + 0.03, 0.78]], color: rgb('#f4f7f8'), shine: 0.35 })
    faces.push({ points: [[-0.08, faceAt - 0.04, 1.0], [0.08, faceAt - 0.04, 1.0], [0.08, faceAt - 1.1, 1.0], [-0.08, faceAt - 1.1, 1.0]], color: rgb('#e23d2a'), shine: 0 })
    heel = [-1.7, faceAt - 0.4, 0.98]
  } else {
    const loft = 0.32 + clubs[name].loft / 46
    const tall = 1.55 + clubs[name].loft / 52
    const wedge = clubs[name].loft >= 46
    // Blade sections from heel to toe. The face leans back with loft.
    const lean = (u: number) => faceAt - loft * u / tall
    const profile = (x: number) => {
      const t = Math.max(0, Math.min(1, (x + 1.85) / 4.15))
      return tall * (0.62 + Math.sin(t * Math.PI) * 0.34)
    }
    const backAt = (u: number, top: number) => {
      const k = Math.max(0, (u - 0.42) / Math.max(0.2, top - 0.42))
      return (faceAt - (wedge ? 1.05 : 0.82)) + (lean(top) - 0.18 - (faceAt - (wedge ? 1.05 : 0.82))) * k
    }
    const section = (x: number): V3[] => {
      const top = profile(x)
      return [
        [x, faceAt, 0.04],
        [x, lean(top), top],
        [x, lean(top) - 0.16, top - 0.02],
        [x, faceAt - (wedge ? 1.02 : 0.78), 0.46],
        [x, faceAt - (wedge ? 1.12 : 0.88), 0.04],
      ]
    }
    const xs = [-1.85, -1.15, -0.35, 0.5, 1.25, 1.9, 2.2]
    solid(faces, xs.map(section), wedge ? '#cfd8de' : '#d7e1e7', 0.72)
    const at = (x: number, k: number): V3 => {
      const top = profile(x)
      const u = 0.46 + (top - 0.46) * k
      return [x, backAt(u, top) - 0.08, u]
    }
    // Cavity, a brighter top line, and a polished sole.
    faces.push({ points: [at(-1.25, 0.18), at(1.7, 0.18), at(1.55, 0.7), at(-1.1, 0.7)], color: rgb(wedge ? '#7d8d98' : '#6a7d8a'), shine: 0.32 })
    faces.push({ points: [at(-1.15, 0.78), at(1.62, 0.82), at(1.55, 0.92), at(-1.05, 0.9)], color: rgb('#f2f6f8'), shine: 0.8 })
    faces.push({ points: [[-1.7, faceAt - 0.02, 0.04], [2.05, faceAt - 0.02, 0.04], [2.0, faceAt - 0.7, 0.02], [-1.65, faceAt - 0.7, 0.02]], color: rgb('#eef3f6'), shine: 0.85 })
    for (let g = 0; g < (wedge ? 9 : 7); g++) {
      const u = 0.28 + g * (wedge ? 0.14 : 0.16)
      const f = lean(u) + 0.03
      faces.push({ points: [[-1.35, f, u], [1.7, f, u], [1.7, f, u + 0.028], [-1.35, f, u + 0.028]], color: rgb('#8b9aa4'), shine: 0.15 })
    }
    heel = [-1.9, faceAt - 0.28, 0.92]
  }
  const hosel: V3 = [heel[0] - 0.28, heel[1] + 0.04, heel[2] + 0.85]
  rod(faces, heel, hosel, 0.26, 0.16, '#c5d2da', 0.7)
  const gripAt = alongShaft(hosel, hands, 0.26)
  const ferrule = alongShaft(hosel, gripAt, 0.07)
  rod(faces, hosel, ferrule, 0.15, 0.145, '#f4f7f8', 0.35)
  rod(faces, ferrule, gripAt, clubs[name].wood ? 0.12 : 0.11, 0.16, clubs[name].wood ? '#c9d4dc' : '#d5dee4', 0.88)
  rod(faces, gripAt, hands, 0.24, 0.28, '#24313a', 0.12)
  for (let i = 1; i <= 4; i++) {
    const a = alongShaft(gripAt, hands, i * 0.16)
    const b = alongShaft(gripAt, hands, i * 0.16 + 0.035)
    rod(faces, a, b, 0.27, 0.27, '#3a4a54', 0.08)
  }
  rod(faces, alongShaft(gripAt, hands, 0.92), hands, 0.3, 0.26, '#1a242c', 0.1)
  return faces
}

const models = new Map<Club, Face[]>()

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
const smooth = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t) }

// One swing angle drives the club. 0 is address, positive is the backswing
// toward the camera, negative is the follow-through toward the target.
const reach = (name: Club) => name === 'Putter' ? 1 : 0.62 + clubs[name].range / 620
const axis = unit([-0.8, -0.5, -0.3])
const pivot: V3 = [hands[0] - 0.6, hands[1], hands[2] + 1.6]

function swung(p: V3, name: Club, travel: number, lag = 0, short = false): V3 {
  const t = Math.max(-1.1, Math.min(1, travel))
  if (name === 'Putter') {
    // A short pendulum stroke straight back and through.
    const top: V3 = [hands[0], hands[1], hands[2] + 3]
    return around(p, top, [-1, 0, 0], t * 0.42)
  }
  const k = reach(name) * (short ? 0.62 : 1)
  const angle = (t >= 0 ? t * 1.9 : t * 1.95) * k
  // The grip hinges on the way back, holds into the downswing and releases through impact.
  const hinge = (smooth(t / 0.8) * 0.45 + lag * smooth(t / 0.5) * 0.3 - smooth(-t / 0.9) * 0.5) * k
  return around(around(p, hands, axis, hinge), pivot, axis, angle)
}

// A right-handed club seen from behind the ball: the face points at the
// target and the shaft rises to the left. Positive travel is the backswing,
// negative travel the follow-through.
export function drawClub(c: Context, name: Club, x: number, y: number, size: number, travel: number,
  { lag = 0, alpha = 1, blur = 0, short = false } = {}) {
  let model = models.get(name)
  if (!model) models.set(name, model = clubModel(name))
  const swing = (p: V3) => swung(p, name, travel, lag, short)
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
  c.globalAlpha = alpha
  // Soft shadow cast on the ground under the head and shaft.
  const tip: V3 = [0.2, faceAt - 0.8, 0.8]
  const head = swing(tip), grip = swing(hands)
  const cast = ([px, pf, pu]: V3) => screen([px + pu * 0.35, pf + pu * 0.15, 0])
  const [hx, hy] = cast(head), [gx, gy] = cast(grip)
  const near = 1 / (1 + Math.max(0, head[2]) * 0.12)
  c.lineCap = 'round'
  for (const [spread, a] of [[1.8, 0.1], [1, 0.16]] as const) {
    c.strokeStyle = `rgba(18,58,38,${a * (0.5 + near * 0.5)})`
    c.lineWidth = Math.max(1.5, size * 0.35 * spread)
    c.beginPath(); c.moveTo(hx, hy); c.lineTo(gx, gy); c.stroke()
    c.fillStyle = `rgba(18,58,38,${a * 1.4 * near})`
    c.beginPath(); c.ellipse(hx, hy, size * (1.3 + spread * 0.35), size * (0.3 + spread * 0.15), 0, 0, Math.PI * 2); c.fill()
  }
  // Clubhead trail through the downswing and just past impact.
  if (blur > 0.02 && name !== 'Putter') {
    c.lineJoin = 'round'
    for (let i = 5; i >= 1; i--) {
      const from = screen(swung(tip, name, travel + i * 0.1, lag, short))
      const to = screen(swung(tip, name, travel + (i - 1) * 0.1, lag, short))
      c.strokeStyle = `rgba(244,251,255,${(0.12 + (5 - i) * 0.1) * blur})`
      c.lineWidth = Math.max(2, size * (0.15 + (5 - i) * 0.08))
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
  // A crown highlight so the driver reads as a glossy head from behind.
  if (clubs[name].wood && travel > -0.55) {
    const [cx, cy] = screen(swing([0.35, faceAt - 1.15, 1.48]))
    const shine = c.createRadialGradient(cx - size * 0.35, cy - size * 0.2, 0.5, cx, cy, size * 0.95)
    shine.addColorStop(0, 'rgba(255,255,255,0.42)')
    shine.addColorStop(0.45, 'rgba(210,220,228,0.12)')
    shine.addColorStop(1, 'rgba(255,255,255,0)')
    c.save()
    c.beginPath()
    c.ellipse(cx, cy, size * 1.05, size * 0.48, -0.35, 0, Math.PI * 2)
    c.clip()
    c.fillStyle = shine
    c.fillRect(cx - size * 1.3, cy - size * 0.8, size * 2.6, size * 1.6)
    c.restore()
  }
  c.restore()
}

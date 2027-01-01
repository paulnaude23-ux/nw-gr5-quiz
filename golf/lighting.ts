import { randomSource, type Hole } from './course'

export type Daytime = 'Morning' | 'Midday' | 'Golden hour' | 'Sunset'
export type Light = {
  name: Daytime
  sky: string[]
  sun: { x: number; y: number; r: number; color: string; glow: string }
  tint: string
  haze: string
  shadow: number
  hills: [string, string]
  cloud: string
}

export const lights: Record<Daytime, Light> = {
  Morning: { name: 'Morning', sky: ['#3d8fd4', '#8ec8ea', '#f4f7e8'], sun: { x: 0.78, y: 0.42, r: 28, color: '#fffef6', glow: '#fff6d2' },
    tint: '#fff8e814', haze: '#e7f3ef', shadow: 1.15, hills: ['#8eafb8', '#3f7a52'], cloud: '#ffffff' },
  Midday: { name: 'Midday', sky: ['#3d96dc', '#86c8f0', '#e7f4ea'], sun: { x: 0.7, y: 0.18, r: 22, color: '#ffffff', glow: '#fffbe8' },
    tint: '#ffffff00', haze: '#dceef2', shadow: 0.75, hills: ['#7eabc0', '#3d7a4c'], cloud: '#ffffff' },
  'Golden hour': { name: 'Golden hour', sky: ['#4f86c4', '#efc27e', '#ffe3a8'], sun: { x: 0.22, y: 0.62, r: 36, color: '#fff4c4', glow: '#ffd27a' },
    tint: '#ffb34722', haze: '#f3dfb4', shadow: 1.7, hills: ['#c4a888', '#5f7a4a'], cloud: '#fff1d4' },
  Sunset: { name: 'Sunset', sky: ['#3a5088', '#d98472', '#ffc07a'], sun: { x: 0.3, y: 0.78, r: 40, color: '#ffd8a0', glow: '#ff9a58' },
    tint: '#ff8a5a18', haze: '#f0b498', shadow: 2.1, hills: ['#8d7388', '#4e5a62'], cloud: '#ffd0bc' },
}

const order: Daytime[] = ['Midday', 'Morning', 'Midday', 'Golden hour']
export const lightOf = (h: Hole) => lights[order[(h.map ? h.map.number - 1 : Math.round(h.tee.y)) % 4]]

export function skyline(canvas: HTMLCanvasElement, h: Hole) {
  const c = canvas.getContext('2d')!
  const dpr = Math.min(1.5, devicePixelRatio)
  canvas.width = canvas.clientWidth * dpr
  canvas.height = canvas.clientHeight * dpr
  const scale = canvas.height / 500
  const w = canvas.width / scale
  const light = lightOf(h)
  const rand = randomSource(Math.round(h.tee.y * 13))
  c.scale(scale, scale)
  const sky = c.createLinearGradient(0, 0, 0, 500)
  light.sky.forEach((color, i) => sky.addColorStop(i / 2, color))
  c.fillStyle = sky
  c.fillRect(0, 0, w, 500)
  const sx = w * light.sun.x, sy = 500 * light.sun.y
  const glow = c.createRadialGradient(sx, sy, light.sun.r * 0.5, sx, sy, 320)
  glow.addColorStop(0, light.sun.glow + 'e0')
  glow.addColorStop(1, light.sun.glow + '00')
  c.fillStyle = glow
  c.fillRect(0, 0, w, 500)
  c.fillStyle = light.sun.color
  c.beginPath()
  c.arc(sx, sy, light.sun.r, 0, Math.PI * 2)
  c.fill()
  for (let i = 0; i < 6; i++) {
    const x = rand() * w, y = 60 + rand() * 170, s = 0.6 + rand() * 0.85
    for (const [dx, dy, r] of [[-58, 10, 28], [-18, -10, 40], [22, -4, 46], [62, 8, 30]] as const) {
      const puff = c.createRadialGradient(x + dx * s, y + dy * s, r * 0.2 * s, x + dx * s, y + dy * s, r * 1.5 * s)
      puff.addColorStop(0, light.cloud + 'f2')
      puff.addColorStop(0.55, light.cloud + '99')
      puff.addColorStop(1, light.cloud + '00')
      c.fillStyle = puff
      c.beginPath()
      c.ellipse(x + dx * s, y + dy * s, r * 1.55 * s, r * 0.7 * s, 0, 0, Math.PI * 2)
      c.fill()
    }
  }
  const ridge = (base: number, amp: number, color: string, phase: number) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 500)
    for (let x = 0; x <= w + 10; x += 10) c.lineTo(x, base + Math.sin(x / 140 + phase) * amp + Math.sin(x / 47 + phase * 2) * amp * 0.3)
    c.lineTo(w, 500)
    c.fill()
  }
  ridge(400, 22, light.hills[0], rand() * 6)
  if (h.map) {
    // Flat-topped mine dump on the horizon.
    const x = w * (0.55 + rand() * 0.25), top = 365, half = Math.min(220, w * 0.26)
    c.fillStyle = '#cdb07a'
    c.beginPath()
    c.moveTo(x - half * 1.45, 470)
    c.lineTo(x - half, top)
    c.lineTo(x + half, top)
    c.lineTo(x + half * 1.45, 470)
    c.fill()
    c.fillStyle = '#b39566'
    c.beginPath()
    c.moveTo(x + half * 0.3, top)
    c.lineTo(x + half, top)
    c.lineTo(x + half * 1.45, 470)
    c.lineTo(x + half * 0.6, 470)
    c.fill()
    c.strokeStyle = '#9c805566'
    c.lineWidth = 3
    for (let y = top + 24; y < 460; y += 26) {
      const k = (y - top) / (470 - top)
      c.beginPath()
      c.moveTo(x - half * (1 + 0.45 * k), y)
      c.lineTo(x + half * (1 + 0.45 * k), y)
      c.stroke()
    }
  }
  ridge(448, 10, light.hills[1], rand() * 6)
  for (let x = -10; x < w + 10; x += 11 + rand() * 16) {
    const y = 456 + rand() * 16, tall = 22 + rand() * 28, wide = 10 + rand() * 12
    c.fillStyle = rand() > 0.45 ? light.hills[1] : '#2f6840'
    c.beginPath()
    c.ellipse(x, y - tall * 0.55, wide, tall * 0.62, 0, 0, Math.PI * 2)
    c.fill()
    c.fillRect(x - 1.4, y - tall * 0.2, 2.8, tall * 0.35)
  }
}

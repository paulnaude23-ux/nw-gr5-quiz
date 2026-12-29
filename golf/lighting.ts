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
  Morning: { name: 'Morning', sky: ['#6fb3e6', '#b9e0f2', '#fff1d6'], sun: { x: 0.78, y: 0.62, r: 34, color: '#fffbe8', glow: '#fff3c8' },
    tint: '#fff4dc1f', haze: '#e8f4f2', shadow: 1.3, hills: ['#8fb3c4', '#4f8a86'], cloud: '#ffffff' },
  Midday: { name: 'Midday', sky: ['#3f9be6', '#86cdf2', '#e6f6e8'], sun: { x: 0.62, y: 0.22, r: 26, color: '#ffffff', glow: '#fffbe0' },
    tint: '#ffffff00', haze: '#d6ecf0', shadow: 0.8, hills: ['#7fa8c4', '#3f7f7a'], cloud: '#ffffff' },
  'Golden hour': { name: 'Golden hour', sky: ['#5d8fc9', '#f0c27a', '#ffe0a0'], sun: { x: 0.22, y: 0.74, r: 44, color: '#fff1b8', glow: '#ffc864' },
    tint: '#ffb3472e', haze: '#f6d9a6', shadow: 2.1, hills: ['#c9a07a', '#7a7a5a'], cloud: '#ffe7c2' },
  Sunset: { name: 'Sunset', sky: ['#3f4f8f', '#d9786a', '#ffb36b'], sun: { x: 0.3, y: 0.86, r: 50, color: '#ffd08a', glow: '#ff8a4a' },
    tint: '#ff8a5a22', haze: '#f0a98a', shadow: 2.5, hills: ['#9a6f86', '#5a4f6a'], cloud: '#ffc2a8' },
}

const order: Daytime[] = ['Golden hour', 'Morning', 'Midday', 'Sunset']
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
  c.fillStyle = light.cloud + 'b0'
  for (let i = 0; i < 5; i++) {
    const x = rand() * w, y = 90 + rand() * 220, s = 0.6 + rand() * 0.8
    for (const [dx, dy, r] of [[-50, 8, 30], [0, -8, 42], [48, 6, 32]]) {
      c.beginPath()
      c.ellipse(x + dx * s, y + dy * s, r * 1.6 * s, r * 0.55 * s, 0, 0, Math.PI * 2)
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
  ridge(450, 12, light.hills[1], rand() * 6)
  c.fillStyle = light.hills[1]
  for (let x = 0; x < w; x += 18 + rand() * 30) {
    const y = 452 + rand() * 20, r = 8 + rand() * 12
    c.beginPath()
    c.ellipse(x, y - r, r * 1.5, r * 0.6, 0, 0, Math.PI * 2)
    c.fill()
    c.fillRect(x - 1.5, y - r, 3, r + 20)
  }
}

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

export function drawBall(c: Context, x: number, y: number, radius: number, tee: boolean) {
  c.save()
  c.translate(x, y)
  c.scale(radius, radius)
  if (tee) {
    c.fillStyle = '#e84629'
    c.fill(new Path2D('M-.48 .82H.48L.12 1.33L.07 1.89H-.07L-.14 1.33Z'))
    c.fillStyle = '#ffb659'
    c.fill(new Path2D('M-.36 1L-.07 1.26V1.83L-.13 1.44Z'))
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

// Head and shaft move together from address to backswing, through impact
// and out of view. Positive travel pulls right; negative is follow-through.
export function drawClub(c: Context, name: Club, x: number, y: number, size: number, travel: number) {
  c.save()
  c.translate(x + (0.95 + travel * 3.4) * size, y + (0.72 - travel * travel * 2.1) * size)
  c.scale(size / 20, size / 20)
  c.rotate(-0.42 - travel * 0.62)
  const metal = gradient(c, 0, -14, 0, 34, ['#586879', '#f5fdff', '#91acbd', '#415064'])
  const shaft = new Path2D('M18 -3L78 -92L86 -86L26 3Z')
  c.fillStyle = gradient(c, 18, -4, 8, 8, ['#334151', '#e9faff', '#94a9be', '#354a60'])
  c.fill(shaft)
  c.strokeStyle = '#253e4b'
  c.lineWidth = 1.4
  c.stroke(shaft)
  c.fillStyle = '#253c52'
  c.fill(new Path2D('M62 -74L82 -102L92 -94L72 -66Z'))
  c.fillStyle = '#1b3144'
  c.fill(new Path2D('M78 -96L86 -108L96 -100L88 -88Z'))
  const head = new Path2D({
    Wood: 'M28 1C20 -22 -22 -22 -30 -6C-42 22 12 34 28 1',
    Iron: 'M27 1L22 11L-16 17Q-28 17 -29 3L-29 -7Q-26 -14 -16 -12Z',
    Wedge: 'M27 0L20 9L-16 18Q-32 14 -27 -10Q-23 -18 -12 -14Z',
    Putter: 'M27 0L25 12L-30 12L-30 0L-24 -8L21 -8Z',
  }[name])
  c.fillStyle = name === 'Wood'
    ? gradient(c, 0, -16, 0, 32, ['#7696b3', '#213749', '#0d1926'])
    : metal
  c.fill(head)
  c.lineWidth = 2
  c.stroke(head)
  c.clip(head)
  if (name === 'Iron' || name === 'Wedge') {
    c.rotate(-0.13)
    c.fillStyle = '#243f54bb'
    for (let i = 0; i < 5; i++) c.fillRect(-22, -3 + i * 3.2, 32, 1.2)
  } else {
    c.fillStyle = name === 'Wood' ? metal : '#d84734'
    c.fillRect(-34, 4, 68, 8)
    c.fillStyle = 'white'
    c.fillRect(-7, -10, 3, 11)
  }
  c.restore()
}

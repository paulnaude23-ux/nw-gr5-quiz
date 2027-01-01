type Context = CanvasRenderingContext2D

const tau = Math.PI * 2

export function drawTempo(c: Context, x: number, y: number, r: number, held: number, time: number) {
  c.save()
  c.lineCap = 'round'
  const arc = (from: number, to: number, color: string, width: number) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.arc(x, y, r, from, to)
    c.stroke()
  }
  const start = Math.PI * 0.75, end = Math.PI * 2.25
  const span = end - start
  const at = (ms: number) => start + Math.min(1, ms / 700) * span
  const sweet = { from: 150, to: 350 }
  arc(start, end, '#0f3e3499', 11)
  arc(start, end, '#fffbe7', 5)
  arc(at(sweet.from), at(sweet.to), '#8dffa6', 7)
  const needle = at(held)
  c.strokeStyle = '#fffbe7'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + Math.cos(needle) * (r + 5), y + Math.sin(needle) * (r + 5))
  c.stroke()
  const inside = held >= sweet.from && held <= sweet.to
  const pulse = inside ? 0.5 + 0.5 * Math.sin(time * 14) : 0
  c.font = "900 11px 'Nunito Variable', sans-serif"
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.strokeStyle = '#0f3e34'
  c.lineWidth = 3.5
  const text = inside ? 'NOW' : held > sweet.to ? 'LATE' : 'TEMPO'
  c.strokeText(text, x, y + 13)
  c.fillStyle = inside ? `rgba(141,255,166,${0.75 + pulse * 0.25})` : '#fffbe7'
  c.fillText(text, x, y + 13)
  c.restore()
}

export function clearOverlay(c: Context, width: number, height: number) {
  c.clearRect(0, 0, width, height)
}

export { tau }

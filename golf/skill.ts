import type { Point } from './course.ts'
import type { Club } from './physics.ts'

// Ideal pause at the top of the backswing, in milliseconds.
export const sweet = { from: 150, to: 350 }
export const riskyPower = 0.9

// Target upswipe speed for a full swing, in full-swipe lengths per second.
export const targetSpeed: Record<Club, number> = {
  Driver: 3.5, '3 Wood': 3.35, '5 Wood': 3.2, '4 Iron': 3.1, '5 Iron': 3, '6 Iron': 2.9,
  '7 Iron': 2.8, '8 Iron': 2.7, '9 Iron': 2.6, PW: 2.4, SW: 2.2, LW: 2.05, Putter: 1.3,
}

export type Sample = Point & { t: number }
export type Gesture = {
  top: Sample
  anchor: Sample
  rest: Sample
  up: Sample[]
  max: number
}
export type Contact = 'clean' | 'thin' | 'fat'
export type Strike = {
  curve: number
  push: number
  power: number
  contact: Contact
  mishit: number
  pure: boolean
  quality: 'pure' | 'ok' | 'poor'
  face: Point
  label: string
  note: string
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const ramp = (v: number, from: number, to: number) => clamp((v - from) / (to - from))

export const risk = (power: number) => ramp(power, riskyPower, 1)

export const gesture = (max: number, t: number): Gesture => {
  const s = { x: 0, y: 0, t }
  return { top: s, anchor: s, rest: s, up: [], max }
}

// Record one pointer sample. `reversing` says whether the swing has started back up.
export function track(g: Gesture, x: number, y: number, t: number, reversing: boolean) {
  const s = { x, y, t }
  if (reversing) {
    // A finger that crept up a few pixels and settled is still resting.
    const prev = g.up.at(-1)
    if (prev && t - prev.t > 120 && g.top.y - prev.y < 10) {
      g.rest = prev
      g.up = []
    }
    g.up.push(s)
    return
  }
  g.up = []
  // Still pulling back or adjusting aim: the pause starts over.
  if (y > g.anchor.y + 2.5 || Math.abs(x - g.anchor.x) > 4) {
    g.anchor = s
    g.top = s
  }
  if (y >= g.anchor.y - 3) g.rest = s
}

// When the finger left the top. A resting finger sends no events, so the
// start is estimated back from the first moving sample.
function onset(g: Gesture) {
  const first = g.up[0]
  if (!first) return g.rest.t
  const gap = first.t - g.rest.t
  if (gap <= 40) return g.rest.t
  const rise = Math.max(0, g.rest.y - first.y)
  const later = g.up.find(s => s.t - first.t >= 12)
  const speed = later ? Math.max(0.05, (first.y - later.y) / (later.t - first.t)) : 1
  return Math.max(g.rest.t, first.t - Math.min(60, rise / speed))
}

export function held(g: Gesture, now: number) {
  const prev = g.up.at(-1)
  const settled = prev && now - prev.t > 120 && g.top.y - prev.y < 10
  return Math.max(0, (prev && !settled ? onset(g) : now) - g.top.t)
}

// Upswipe speed and how uneven it was.
export function measure(g: Gesture) {
  const up = g.up
  const first = up[0], last = up[up.length - 1]
  if (!first) return { speed: null, jerk: 0, angle: 0 }
  const rise = Math.max(1, g.top.y - last.y)
  const side = last.x - g.rest.x
  // Very short strokes magnify touch noise, so measure them over a minimum length.
  const angle = Math.atan2(side, Math.max(rise, g.max * 0.18)) * 180 / Math.PI
  // Sideways wobble around the straight line of the swipe.
  let wobble = 0
  for (const s of up) {
    const k = clamp((g.top.y - s.y) / rise)
    wobble += Math.abs(s.x - g.rest.x - side * k)
  }
  wobble /= up.length * g.max
  const start = first.t - g.rest.t <= 40 ? g.rest : { ...g.rest, t: onset(g) }
  const span = last.t - first.t
  const from = span >= 16 ? first : start
  const ms = last.t - from.t
  const speed = ms >= 8 ? (from.y - last.y) / g.max / (ms / 1000) : null

  // Compare speed across slices of the swipe, wide enough to ignore event jitter.
  let jerk = 0
  const slices: number[] = []
  let a = from
  const width = Math.max(32, ms / 4)
  for (const s of up) {
    if (s.t - a.t < width) continue
    slices.push((a.y - s.y) / (s.t - a.t))
    a = s
  }
  if (slices.length >= 2) {
    const mean = slices.reduce((p, q) => p + q, 0) / slices.length
    // A natural swipe accelerates, so only drops and stalls count fully.
    for (let i = 1; i < slices.length; i++) {
      const change = (slices[i] - slices[i - 1]) / Math.max(0.05, mean)
      jerk = Math.max(jerk, change < 0 ? -change : (change - 0.8) * 0.6)
    }
  }
  return { speed, jerk: Math.max(0, jerk) + Math.max(0, wobble - 0.012) * 14, angle }
}

export type Reading = { hold: number; speed: number | null; jerk: number; angle: number }

export const read = (g: Gesture): Reading => ({ hold: held(g, g.up.at(-1)?.t ?? g.top.t), ...measure(g) })

export function assess(club: Club, power: number, r: Reading): Strike {
  const putt = club === 'Putter'
  const danger = risk(power)
  // Full swings shrink every tolerance and enlarge every error.
  const tight = 1 - 0.4 * danger
  const gain = 1 + 0.7 * danger

  const early = sweet.from - 30 * tight
  const late = sweet.to + (putt ? 350 : 150) * tight
  const rush = ramp(r.hold, early, 20)
  const slowTempo = ramp(r.hold, late, late + 900 * tight)

  const dead = (putt ? 7 : 6) * tight
  const off = Math.sign(r.angle) * ramp(Math.abs(r.angle), dead, dead + 26 * tight)

  const target = targetSpeed[club] * (0.55 + 0.45 * power)
  const floor = target * (1 - 0.45 * tight)
  const slow = r.speed === null ? 0 : ramp(r.speed, floor, floor * 0.3)
  const shaky = ramp(r.jerk, 0.55 * tight, 0.55 * tight + 0.8 * tight)

  let contact: Contact = 'clean', mishit = 0
  if (Math.max(slow, shaky) > 0.12) {
    contact = slow >= shaky ? 'fat' : 'thin'
    mishit = clamp(Math.max(slow, shaky) * gain)
  }
  const rushed = rush > 0.15 ? clamp(rush * gain) : 0
  const delayed = slowTempo > 0.1 ? clamp(slowTempo * gain) : 0
  const shape = clamp(off * gain, -1.3, 1.3)

  let curve = 0, push = 0, keep = 1
  if (putt) {
    // A putt only starts off line.
    push = shape * 0.05 - rushed * 0.012 || 0
    keep = 1 - rushed * 0.03 - delayed * 0.06 - mishit * (contact === 'fat' ? 0.12 : 0.06)
  } else {
    curve = shape - rushed * 0.3
    push = 0 - rushed * 0.022
    keep = 1 - rushed * 0.035 - delayed * 0.12 - mishit * (contact === 'fat' ? 0.3 : 0.22)
  }

  const bend = Math.abs(putt ? shape : curve)
  const clean = contact === 'clean' && !rushed && !delayed
  const pure = clean && bend < 0.55
  const poor = mishit > 0.3 || rushed > 0.6 || delayed > 0.6 || bend >= 0.75

  const words: string[] = []
  if (contact !== 'clean') words.push(contact)
  else if (rushed) words.push('pulled')
  else if (delayed) words.push('late')
  if (putt) {
    if (bend > 0) words.push(shape < 0 ? 'pulled' : 'pushed')
    if (!words.length) words.push('pure')
  } else if (bend > 0) {
    const left = curve < 0
    const mild = left ? 'draw' : 'fade', wild = left ? 'hook' : 'slice'
    if (!words.length) words.push(bend < 0.25 ? `slight ${mild}` : pure ? `pure ${mild}` : wild)
    else if (rushed && contact === 'clean') words.push(bend >= 0.4 ? wild : mild)
    else words.push(bend >= 0.55 ? wild : mild)
  } else if (!words.length) words.push('pure')
  const text = [...new Set(words)].join(' ')
  const label = text[0].toUpperCase() + text.slice(1)

  const note = contact === 'fat' ? 'Swipe up faster'
    : contact === 'thin' ? 'Swipe up smoother'
    : rushed ? 'Rushed · pause in the green'
    : delayed ? 'Held too long · lost power'
    : bend >= 0.55 ? 'Swipe up straighter'
    : 'Good tempo'

  // Where the ball met the face: x runs heel to toe, y runs low to high.
  const across = (putt ? shape : curve) * 0.85 + (contact === 'thin' ? 0.25 : 0)
  const face = {
    x: clamp(across, -1, 1),
    y: contact === 'thin' ? -0.45 - mishit * 0.55 : contact === 'fat' ? 0.45 + mishit * 0.55 : delayed * 0.3,
  }
  return { curve, push, power: keep, contact, mishit, pure, quality: pure ? 'pure' : poor ? 'poor' : 'ok', face, label, note }
}

import { courses, distance, roundsOf, type CourseId, type Hole, type Round } from './course.ts'
import type { Frame, Shot } from './physics.ts'

type Replay = { strokes: number; paths: Frame[][]; strikes?: Tally }
export type Tally = { pure: number; total: number }
export type Records = {
  best: number | null
  streak: number
  day: string
  muted: boolean
  ghost: boolean
  holes: Record<string, Replay>
  round: Replay[]
  backBest: number | null
  backRound: Replay[]
  fullBest: number | null
  fullRound: Replay[]
  // Benoni Lake keeps its own bests so State Mines scores stay where they were saved.
  lakeBest: number | null
  lakeRound: Replay[]
  lakeBackBest: number | null
  lakeBackRound: Replay[]
  lakeFullBest: number | null
  lakeFullRound: Replay[]
}

const storageKey = 'pocket-links.v2'
const empty: Records = {
  best: null, streak: 0, day: '', muted: false, ghost: false, holes: {}, round: [],
  backBest: null, backRound: [], fullBest: null, fullRound: [],
  lakeBest: null, lakeRound: [], lakeBackBest: null, lakeBackRound: [], lakeFullBest: null, lakeFullRound: [],
}

export function readRecords(): Records {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (stored?.holes && Array.isArray(stored.round)) return { ...empty, ...stored }
    // Keep settings and daily progress from the earlier course.
    const old = JSON.parse(localStorage.getItem('pocket-links.v1') ?? 'null')
    if (old?.holes) {
      const { streak, day, muted, ghost } = old
      return { ...empty, streak, day, muted, ghost, holes: old.holes[day] ? { [day]: old.holes[day] } : {} }
    }
  } catch { /* Storage can be disabled in private browsing. */ }
  return empty
}

export function save(records: Records) {
  try { localStorage.setItem(storageKey, JSON.stringify(records)) } catch { /* Session-only play. */ }
}

export const utcDay = () => new Date().toISOString().slice(0, 10)

export function streak(records: Records, day: string) {
  return Date.parse(day) - Date.parse(records.day) <= 86400000 ? records.streak : 0
}

export const total = (scores: Replay[]) => scores.reduce((sum, s) => sum + s.strokes, 0)

const slots = {
  'state-mines': { front: ['best', 'round'], back: ['backBest', 'backRound'], full: ['fullBest', 'fullRound'] },
  'benoni-lake': { front: ['lakeBest', 'lakeRound'], back: ['lakeBackBest', 'lakeBackRound'], full: ['lakeFullBest', 'lakeFullRound'] },
} as const
export const bestOf = (records: Records, kind: Round, course: CourseId = 'state-mines') => {
  const [best, saved] = slots[course][kind]
  return { score: records[best], round: records[saved] }
}
// State Mines hole keys stay "1"…"18". Other courses are prefixed so ghosts do not collide.
export const holeKey = (course: CourseId, number: number) => course === 'state-mines' ? String(number) : `${course}:${number}`

export function complete(records: Records, round: Replay[], day: string, kind: Round = 'front', course: CourseId = 'state-mines'): Records {
  const result = round[round.length - 1]
  const key = day || holeKey(course, round.length + (kind === 'back' ? 9 : 0))
  const next = { ...records, holes: { ...records.holes } }
  if (!next.holes[key] || result.strokes < next.holes[key].strokes) next.holes[key] = result
  if (day && day !== records.day) {
    next.streak = streak(records, day) + 1
    next.day = day
    delete next.holes[records.day]
  }
  const [best, saved] = slots[course][kind]
  const previous = records[best]
  if (!day && round.length === roundsOf(course)[kind].length && (previous === null || total(round) < previous)) {
    next[saved] = round
    next[best] = total(round)
  }
  return next
}

export function replay(shots: Shot[]): Replay {
  // 10 Hz is sufficient for a small ghost; don't accumulate raw simulations.
  const strikes = tally(shots)
  return {
    strokes: shots.length + shots.filter(s => s.penalty).length,
    ...(strikes.total ? { strikes } : {}),
    paths: shots.map(s => s.frames.filter((_, i) => i % 6 === 0 || i === s.frames.length - 1)
      .map(({ x, y, z }) => ({ x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2) }))),
  }
}

// Shots saved before strike tracking carry no rating and are left out.
export function tally(shots: Shot[], round: Replay[] = []): Tally {
  const sum = { pure: 0, total: 0 }
  for (const r of round) if (r.strikes) { sum.pure += r.strikes.pure; sum.total += r.strikes.total }
  for (const s of shots) if (s.pure !== undefined) { sum.total++; if (s.pure) sum.pure++ }
  return sum
}
export const percent = (t: Tally) => t.total ? `${Math.round(t.pure / t.total * 100)}%` : '–'

export function scoreName(strokes: number, par: number) {
  if (strokes === 1) return 'Hole-in-One!'
  return ['Eagle', 'Birdie', 'Par', 'Bogey', 'Double Bogey', 'Triple Bogey'][strokes - par + 2] ?? `+${strokes - par} over par`
}

export function shareResult(h: Hole, day: string, shots: Shot[]) {
  const icons: Record<string, string> = {
    Driver: '🚀', '3 Wood': '🪵', '5 Wood': '🪵', '4 Iron': '🏌️', '5 Iron': '🏌️', '6 Iron': '🏌️',
    '7 Iron': '🏌️', '8 Iron': '🎯', '9 Iron': '🎯', PW: '🌙', SW: '🌙', LW: '🌙', Putter: '⛳',
    Wood: '🚀', Iron: '🏌️', Wedge: '🌙',
  }
  const arrows = ['➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️', '⬆️', '↗️']
  const direction = Math.round(Math.atan2(h.wind.y, h.wind.x) * 4 / Math.PI)
  const { strokes } = replay(shots)
  return `⛳ Pocket Links · ${day}\nPar ${h.par} · ${strokes} stroke${strokes === 1 ? '' : 's'} · ${scoreName(strokes, h.par)}\n` +
    `💨 ${Math.round(distance(h.wind))} m/s ${arrows[(direction + 8) % 8]}\n` +
    shots.map(s => icons[s.club] + (s.penalty ? '➕' : '')).join('')
}

export type Progress = { course?: CourseId; kind: Round; day: string; number: number; round: Replay[]; shots: Shot[] }
const progressKey = 'pocket-links.progress'

export function readProgress(): Progress | null {
  try {
    const p = JSON.parse(localStorage.getItem(progressKey) ?? 'null')
    const course = (p?.course ?? 'state-mines') as CourseId
    if (!p || !courses[course] || !roundsOf(course)[p.kind as Round] || !Array.isArray(p.round) || !Array.isArray(p.shots)) return null
    if (p.day && p.day !== utcDay()) return null
    if (p.number < 0 || p.number >= roundsOf(course)[p.kind as Round].length) return null
    const legacy: Record<string, string> = { Wood: 'Driver', Iron: '7 Iron', Wedge: 'SW' }
    const shots = p.shots.map((shot: Shot) => ({ ...shot, club: (legacy[shot.club] ?? shot.club) as Shot['club'] }))
    return { ...p, course, shots }
  } catch { return null }
}

export function saveProgress(p: Progress | null) {
  try {
    if (p) localStorage.setItem(progressKey, JSON.stringify(p))
    else localStorage.removeItem(progressKey)
  } catch { /* Session-only play. */ }
}

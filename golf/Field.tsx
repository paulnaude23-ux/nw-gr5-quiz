import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { X } from 'lucide-react'
import { distance, lie, type Hole, type Point } from './course'
import { makeCourse, mapFrame, minimap, type Burst, type Mark } from './paint'
import { drawBall, drawClub } from './sprites'
import { address, chase } from './camera'
import { createCourseWorld } from './world'
import { clearOverlay, drawTempo } from './overlay'
import type { Quality } from './quality'
import { along, flyCamera, flyDuration, flyEase, holePath, swingPath, type Flyover } from './flyover'
import { ballRadius, fps, heading, isWood, metres, swing, range, simulate, turn, type Chip, type Club, type Frame, type Shot, type Swing } from './physics'
import { assess, gesture, held, read as readSwing, riskyPower, track, type Gesture, type Strike } from './skill'
import { play, unlock } from './sound'
import { uiScale } from './viewport'

type Props = {
  hole: Hole
  start: Point
  club: Club | null
  chip: Chip | null
  reading: number
  target: Point | null
  onTarget: (target: Point | null) => void
  onNeedClub: () => void
  muted: boolean
  blocked: boolean
  ghost: Frame[] | null
  flyover: Flyover | null
  preview: Frame[] | null
  onDistance: (metres: string) => void
  onStrike: () => void
  onFinish: (shot: Shot) => void
  onFlyoverEnd: () => void
  quality: Quality
}

type Playback = { shot: Shot; index: number; startTime: number; drive: boolean; power: number; strike: Strike; short: boolean; struck: boolean; whooshed: boolean; skip: boolean }
type Drag = { id: number; x: number; y: number; swing: Swing | null; gesture: Gesture; offset: number }

const travelled = (h: Hole, p: Point) => h.markers ? String(Math.round(distance(h.tee, p))) : metres(p)

function drawSwingClub(
  ink: CanvasRenderingContext2D,
  world: ReturnType<typeof createCourseWorld>,
  hole: Hole,
  origin: Point,
  ball: Frame,
  club: Club | null,
  travel: number,
  pose: { lag: number; alpha: number; blur: number; short: boolean },
  trail: Frame[],
  drop: number | null,
  width: number,
  height: number,
) {
  if (!club || pose.alpha < 0.01 || trail.length || drop !== null) return
  const stance = world.project(origin.x, origin.y)
  if (stance.depth < 0 || stance.depth > 1) return
  const natural = ballRadius * Math.max(0.01, stance.scale)
  const size = Math.min(height * 0.016, width * 0.032, Math.max(6.5, natural))
  const enlarge = size / natural
  const clubSize = Math.min(size * 2.7, ballRadius * enlarge * stance.scale * 2.05)
  const stanceY = stance.y - clubSize * (lie(hole, origin) === 'Tee' ? 0.42 : 0.28)
  const swingX = stance.x - clubSize * 1.18
  ink.save()
  ink.globalAlpha = pose.alpha
  if (travel < -0.02) drawClub(ink, club, swingX, stanceY, clubSize, travel, pose)
  if (travel < -0.02) {
    const center = world.project(ball.x, ball.y, Math.max(0, ball.z))
    const radius = Math.min(height * 0.016, Math.max(5.5, ballRadius * enlarge * center.scale))
    drawBall(ink, center.x, center.y, radius, lie(hole, origin) === 'Tee')
  }
  if (travel >= -0.02) drawClub(ink, club, swingX, stanceY, clubSize, travel, pose)
  ink.restore()
}

function impact(club: Club, strike: Strike, drive: boolean, muted: boolean) {
  const { quality } = strike
  if (!muted) play(quality === 'poor' ? 'thud' : club === 'Putter' ? 'putt' : quality === 'pure' ? 'click' : 'strike')
  navigator.vibrate?.(quality === 'pure' ? (drive ? 45 : club === 'Putter' ? 20 : 32) : quality === 'ok' ? 14 : 6)
}

function StrikeCard({ club, strike }: { club: Club; strike: Strike }) {
  const { x, y } = strike.face
  const spot = x < -0.25 ? 'Heel' : x > 0.25 ? 'Toe' : 'Centre'
  const color = strike.quality === 'pure' ? '#ffdb42' : strike.quality === 'poor' ? '#ff6a4d' : '#fffbe7'
  return <div className={`strike ${strike.quality}`} role="status">
    <svg viewBox="0 0 64 44" aria-label={`Strike on the ${spot.toLowerCase()} of the face`} role="img">
      <path d="M14 26L7 3" stroke="#d5dee5" strokeWidth="4" strokeLinecap="round" />
      <path d={club === 'Putter' ? 'M8 20H56Q60 20 60 24V34Q60 38 56 38H8Q4 38 4 34V24Q4 20 8 20Z'
        : isWood(club) ? 'M8 26C8 14 30 10 46 12C58 13 61 20 59 28C57 37 44 40 30 40C16 40 8 35 8 26Z'
        : 'M8 26L48 10Q60 7 60 20V33Q60 40 52 40H12Q6 40 6 34Z'}
        fill={isWood(club) ? '#3d5f7c' : '#d3e1e8'} stroke="#112f36" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M16 24H50M15 29H51M16 34H50" stroke={isWood(club) ? '#ffffff55' : '#112f3655'} strokeWidth="1.5" />
      <circle cx={33 + x * 18} cy={29 - y * 7} r="4.5" fill={color} stroke="#112f36" strokeWidth="2" />
    </svg>
    <span><b>{strike.label}</b><small>{spot} · {strike.note}</small></span>
  </div>
}

const downswing = (club: Club) => club === 'Putter' ? 160 : club === 'SW' || club === 'LW' || club === 'PW' ? 180 : isWood(club) ? 250 : 210
const follow = (club: Club) => club === 'Putter' ? 260 : 420

export function Field(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const map = useRef<HTMLCanvasElement>(null)
  const big = useRef<HTMLCanvasElement>(null)
  const drag = useRef<Drag | null>(null)
  const flight = useRef<Playback | null>(null)
  const marksRef = useRef<Mark[]>([])
  const marksSoon = useRef<Mark | null>(null)
  const spraySoon = useRef(false)
  const [aim, setAim] = useState<Swing | null>(null)
  const [open, setOpen] = useState(false)
  const [card, setCard] = useState<{ club: Club; strike: Strike; key: number } | null>(null)
  useEffect(() => {
    if (!card) return
    const id = setTimeout(() => setCard(null), 1500)
    return () => clearTimeout(id)
  }, [card])
  const latest = useRef({ ...props, aim })
  useLayoutEffect(() => { latest.current = { ...props, aim } })

  function cancel() {
    drag.current = null
    setAim(null)
  }
  useEffect(() => { cancel() }, [props.blocked, props.club])
  useEffect(() => { if (props.blocked) setOpen(false) }, [props.blocked])

  useEffect(() => {
    const { hole: h } = props
    const field = canvas.current!
    const hud = overlay.current!
    const ink = hud.getContext('2d')!
    const mini = map.current!.getContext('2d')!
    const atlas = makeCourse(h)
    const world = createCourseWorld(field, h, latest.current.quality)
    let bursts: Burst[] = []
    const marks = marksRef.current
    marks.length = 0
    let spray = 0
    let read: { key: number; frames: Frame[]; until: number } | null = null
    let quality = 1, slow = 0, frame = 0
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const camera = address(latest.current.start, h)
    let flying: { kind: Flyover; path: Frame[]; start: number; duration: number } | null = null
    let started: Flyover | null = null
    let width = 0, height = 0
    let last = performance.now(), request = 0
    let shown = 0, appear = 1
    function resize() {
      cancel()
      width = field.clientWidth
      height = field.clientHeight
      const dpr = Math.min(1.5, devicePixelRatio)
      hud.width = width * dpr
      hud.height = height * dpr
      ink.setTransform(dpr, 0, 0, dpr, 0, 0)
      world.resize(width, height)
    }
    function animate(now: number) {
      const gap = now - last
      const dt = Math.max(0, Math.min(0.05, gap / 1000))
      last = now
      // Shed particles when frames run long, and restore them when they recover.
      if (gap > 24 && gap < 200) slow++
      else if (gap < 19) slow--
      if (slow > 30) { quality = Math.max(0.3, quality - 0.15); slow = 0 }
      if (slow < -240) { quality = Math.min(1, quality + 0.1); slow = 0 }
      const time = now / 1000
      const { start, onFinish, onDistance, muted, club, chip, aim, ghost, target: chosen, reading } = latest.current
      let tracer: Frame[] | null = null, drop: number | null = null
      let ball: Frame = { ...start, z: 0 }
      let trail: Frame[] = [], shake = 0
      const playing = flight.current
      const live = drag.current?.swing ?? null
      // Ease toward the dragged backswing so the club never jumps.
      if (!playing) shown += ((live ? Math.sqrt(live.power) : 0) - shown) * (reduced ? 1 : 1 - Math.exp(-dt * 22))
      let travel = shown
      const pose = { lag: 0, alpha: 1, blur: 0, short: playing ? playing.short : !!chip }
      if (!playing) {
        appear = Math.min(1, appear + dt * 4)
        pose.alpha = reduced ? 1 : appear
      }
      const g = drag.current
      const tempo = g?.swing && !playing ? held(g.gesture, now + g.offset) : null
      if (playing) {
        const { shot, startTime, drive, power } = playing
        const elapsed = Math.max(0, now - startTime)
        const down = downswing(shot.club)
        const length = shot.frames.length / (2 * fps) * 1000
        if (reduced) pose.alpha = 0
        else if (now < startTime) {
          const u = Math.min(1, 1 - (startTime - now) / down)
          // Accelerate into the ball, and keep the hinge loaded until the release.
          travel = power * (1 - u * u)
          pose.lag = Math.sin(Math.min(1, u) * Math.PI)
          pose.blur = u
          if (!playing.whooshed && shot.club !== 'Putter') {
            playing.whooshed = true
            if (!muted) play('whoosh')
          }
        } else {
          // Leave impact at the downswing's speed, then settle into the finish.
          const finish = shot.club === 'Putter' ? Math.max(0.4, power) : 0.55 + 0.45 * power
          const span = Math.max(120, Math.min(follow(shot.club) * 1.4, 2 * finish / (2 * Math.max(0.15, power) / down)))
          const u = Math.min(1, elapsed / span)
          travel = -finish * (1 - (1 - u) * (1 - u))
          pose.blur = 1 - u
          const fadeAt = Math.max(0, Math.min(span + 120, length - 250))
          pose.alpha = Math.max(0, 1 - Math.max(0, elapsed - fadeAt) / 280)
          if (!playing.struck) {
            playing.struck = true
            impact(shot.club, playing.strike, drive, muted)
            setCard({ club: shot.club, strike: playing.strike, key: now })
            if (lie(h, start) === 'Sand') {
              marksSoon.current = { x: start.x, y: start.y, kind: 'scuff' }
              spraySoon.current = true
            }
          }
        }
        shown = 0
        appear = 0
        const index = Math.min(shot.frames.length - 1, Math.floor(elapsed / 1000 * fps * 2))
        if (!reduced && drive && now >= startTime) shake = Math.max(0, 3.8 - elapsed / 48)
        for (const e of shot.events) {
          if (playing.index < e.index && index >= e.index) {
            if (!muted) play(e.type)
            const at = shot.frames[Math.min(e.index, shot.frames.length - 1)]
            if (e.type === 'sand' || e.type === 'water') bursts.push({ at, type: e.type, time })
            if (e.type === 'sand') marks.push({ ...at, kind: 'crater' })
            else if (e.type === 'bounce' && e === shot.events.find(x => x.type === 'bounce')) {
              const g = lie(h, at)
              if (g === 'Fairway' || g === 'Rough' || g === 'Tee') bursts.push({ at, type: 'grass', time })
            }
          }
        }
        if (now >= startTime && shot.club !== 'Putter' && shot.frames[index].z > 0.25) tracer = shot.frames.slice(0, index + 1)
        playing.index = index
        ball = shot.frames[index]
        // A low, fast ball can skip once. The penalty and the drop stay the same.
        if (playing.skip) {
          const hit = shot.events.find(e => e.type === 'water')
          if (hit && index >= hit.index) {
            const land = shot.frames[Math.min(hit.index, shot.frames.length - 1)]
            const prev = shot.frames[Math.max(0, hit.index - 4)]
            const landAt = hit.index / (fps * 2) * 1000
            const u = Math.min(1, Math.max(0, elapsed - landAt) / 280)
            ball = {
              x: land.x + (land.x - prev.x) * u * 1.6,
              y: land.y + (land.y - prev.y) * u * 1.6,
              z: Math.sin(u * Math.PI) * 0.65,
            }
          }
        }
        onDistance(travelled(h, ball))
        if (now >= startTime) trail = shot.frames.slice(Math.max(0, index - 18), index + 1)
        if (shot.sunk && elapsed >= length) drop = Math.min(1, (elapsed - length) / 450)
        if (elapsed >= length + (shot.penalty ? 700 : shot.sunk ? 480 : 165)) {
          flight.current = null
          onFinish(shot)
        }
      }
      const fly = latest.current.flyover
      const preview = latest.current.preview
      if (fly && !playing && started !== fly && (fly === 'hole' || (preview && preview.length > 1))) {
        const path = fly === 'hole' ? holePath(h, start) : swingPath(preview ?? [])
        flying = { kind: fly, path, start: now, duration: flyDuration(fly, path, reduced) * 1000 }
        started = fly
      }
      if (!fly) { flying = null; started = null }
      if (flying && (now - flying.start) / flying.duration >= 1) {
        flying = null
        latest.current.onFlyoverEnd()
      }
      if (flying?.kind === 'swing') {
        ball = along(flying.path, flyEase((now - flying.start) / flying.duration))
      }
      const target = flying ? flyCamera(flying.path, (now - flying.start) / flying.duration, flying.kind, h) : address(start, h, chosen)
      // Hold on the finish, then follow the ball the way a broadcast camera does.
      const finishHold = playing ? follow(playing.shot.club) * 0.78 : 0
      if (playing && club !== 'Putter' && now >= playing.startTime + finishHold) {
        target.x = ball.x
        target.y = ball.y
        target.lift = ball.z * 0.84
        target.back = Math.max(target.back, 22 + ball.z * 1.6)
      }
      chase(camera, target, flying || reduced || aim ? 1 : 1 - Math.exp(-dt * 8))
      if (reading && read?.key !== reading) {
        const a = heading(start)
        const power = Math.min(1, distance(start) * 1.05 / range('Putter', lie(h, start), start))
        read = { key: reading, until: time + 2.5, frames: simulate(h, start, 'Putter', { x: Math.sin(a), y: -Math.cos(a) }, power).frames }
      }
      bursts = bursts.filter(b => time - b.time < (b.type === 'water' ? 1.6 : 1))
      if (spraySoon.current) { spray = 0.01; spraySoon.current = false }
      else if (spray > 0) spray = Math.min(1.01, spray + dt * 1.55)
      if (marksSoon.current) { marks.push(marksSoon.current); marksSoon.current = null }
      const poseNow = flying ? { ...pose, alpha: 0 } : pose
      const readNow = read && time < read.until && !playing ? read.frames : null
      const view = { h, atlas, detail: null, camera, ball, aim, club, chip, travel, origin: start, target: playing ? null : chosen,
        ghost: playing || flying ? null : ghost, trail, tracer: flying?.kind === 'swing' ? flying.path : tracer, time, shake, bursts, birds: [], marks, spray, pose: poseNow, tempo: flying ? null : tempo,
        read: readNow, drop, quality }
      world.frame({ ball, camera, aim, club, chip, travel, pose: poseNow, origin: start, target: playing ? null : chosen,
        ghost: playing || flying ? null : ghost, trail, tracer: flying?.kind === 'swing' ? flying.path : tracer, time, shake, bursts, marks, spray,
        read: readNow, drop })
      clearOverlay(ink, width, height)
      drawSwingClub(ink, world, h, start, ball, club, travel, poseNow, trail, drop, width, height)
      if (tempo !== null && !flying) drawTempo(ink, Math.min(width - 44, width * 0.62), height * 0.62, 30, tempo, time)
      if (frame++ % 3 === 0 || aim) minimap(mini, view)
      const large = big.current?.getContext('2d')
      if (large) minimap(large, view, true)
      request = requestAnimationFrame(animate)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(field)
    window.addEventListener('blur', cancel)
    // Keep a released swing from becoming a scroll fling that swallows the next tap.
    const hold = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    field.addEventListener('touchmove', hold, { passive: false })
    request = requestAnimationFrame(animate)
    return () => {
      field.removeEventListener('touchmove', hold)
      cancelAnimationFrame(request)
      world.dispose()
      observer.disconnect()
      window.removeEventListener('blur', cancel)
    }
  }, [props.hole, props.quality])

  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (props.flyover) { props.onFlyoverEnd(); return }
    if (props.blocked || flight.current || drag.current || !e.isPrimary || e.button !== 0) return
    if (!props.club) return props.onNeedClub()
    if (!props.muted) unlock()
    e.currentTarget.setPointerCapture(e.pointerId)
    const max = Math.min(186, e.currentTarget.clientHeight * 0.21, e.currentTarget.clientWidth * 0.4)
    setCard(null)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, swing: null, gesture: gesture(max, e.timeStamp), offset: 0 }
  }
  function update(e: PointerEvent<HTMLCanvasElement>, release: boolean) {
    const d = drag.current
    if (!d || e.pointerId !== d.id || props.blocked || !props.club) return
    const { hole, start, club, chip, onStrike, target } = props
    const { max } = d.gesture
    const dx = (e.clientX - d.x) / uiScale, dy = (e.clientY - d.y) / uiScale
    const reversing = !!d.swing && dy < d.swing.depth - 3
    const shotAim = swing(d.swing, dx, dy, max, club, start, hole, target)
    d.swing = shotAim
    // Lifting the finger repeats the last position, which says nothing new.
    if (!release || (shotAim?.strike && !d.gesture.up.length)) track(d.gesture, dx, dy, e.timeStamp, reversing)
    d.offset = Math.abs(e.timeStamp - performance.now()) > 1000 ? e.timeStamp - performance.now() : 0
    if (!shotAim?.strike) return release ? cancel() : setAim(shotAim)
    cancel()
    const strike = assess(club, shotAim.power, readSwing(d.gesture))
    const direction = strike.push ? turn(shotAim.direction, strike.push) : shotAim.direction
    const shot = simulate(hole, start, club, direction, shotAim.power * strike.power,
      { curve: strike.curve, chip, contact: strike.contact, mishit: strike.mishit })
    shot.pure = strike.pure
    const drive = club === 'Driver' && shotAim.power >= 0.8
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const water = shot.events.find(e => e.type === 'water')
    const land = water ? shot.frames[Math.min(water.index, shot.frames.length - 1)] : null
    const prev = water ? shot.frames[Math.max(0, water.index - 4)] : null
    const skip = !!(land && prev && prev.z < 2.2 && Math.hypot(land.x - prev.x, land.y - prev.y) > 1.1 && land.z - prev.z > -0.8)
    spraySoon.current = false
    flight.current = { shot, index: -1, startTime: performance.now() + (still ? 0 : downswing(club)), drive, power: Math.sqrt(shotAim.power),
      strike, short: !!chip, struck: still, whooshed: still, skip }
    if (still) {
      impact(club, strike, drive, props.muted)
      setCard({ club, strike, key: performance.now() })
      if (lie(hole, start) === 'Sand') {
        marksSoon.current = { x: start.x, y: start.y, kind: 'scuff' }
        spraySoon.current = true
      }
    }
    onStrike()
  }
  function pick(e: PointerEvent<HTMLCanvasElement>) {
    const node = e.currentTarget
    const box = node.getBoundingClientRect()
    const frame = mapFrame(props.hole, node.width, node.height)
    const px = ((e.clientX - box.left) / uiScale - node.clientLeft) / node.clientWidth * node.width
    const py = ((e.clientY - box.top) / uiScale - node.clientTop) / node.clientHeight * node.height
    const point = { x: (px - frame.x) / frame.z, y: (py - frame.y) / frame.z }
    if (distance(point, props.start) > 1) props.onTarget(point)
  }
  const carry = aim && props.club ? range(props.club, lie(props.hole, props.start), props.start, props.chip) * aim.power : 0
  return <>
    <canvas className="field" ref={canvas} aria-label="Choose a club. Swipe down to set power and back up to strike."
      onContextMenu={e => e.preventDefault()} onPointerDown={begin}
      onPointerMove={e => update(e, false)} onPointerUp={e => update(e, true)}
      onPointerCancel={cancel} onLostPointerCapture={cancel} />
    <canvas className="overlay" ref={overlay} aria-hidden="true" />
    <button className={aim && !props.hole.markers ? 'map aiming' : 'map'} aria-label="Open course map" disabled={props.blocked}
      onClick={() => setOpen(true)}>
      <canvas width="288" height="448" ref={map} />
    </button>
    {open && <div className="overview" role="dialog" aria-label="Course map">
      <div className="overview-head">
        <b>{props.target ? `${Math.round(distance(props.target, props.start))} m · ${lie(props.hole, props.target)}` : 'Tap the map to aim'}</b>
        <button className="circle" aria-label="Close course map" onClick={() => setOpen(false)}><X /></button>
      </div>
      <canvas width="600" height="900" ref={big} aria-label="Tap to choose an aim point"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); pick(e) }}
        onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e) }} />
      <div className="overview-actions">
        <button className="action secondary" onClick={() => props.onTarget(null)}>Reset aim</button>
        <button className="action" onClick={() => setOpen(false)}>Done</button>
      </div>
    </div>}
    {card && <StrikeCard key={card.key} club={card.club} strike={card.strike} />}
    {aim && props.club && <div className={aim.power > riskyPower ? 'meter risky' : 'meter'}>
      <div><span>{Math.round(aim.power * 100)}%</span><strong>↑ Swipe up</strong>
        <span>{aim.power > riskyPower ? 'Max' : `${props.club === 'Putter' ? 'Roll' : 'Carry'} ${carry.toFixed(1)} m`}</span></div>
      <div className="track"><div style={{ width: `${aim.power * 100}%` }} /></div>
    </div>}
  </>
}

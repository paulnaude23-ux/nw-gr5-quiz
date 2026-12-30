import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { X } from 'lucide-react'
import { distance, lie, type Hole, type Point } from './course'
import { draw, makeCourse, makeDetail, mapFrame, minimap, type Bird, type Burst } from './paint'
import { address, chase } from './camera'
import { skyline } from './lighting'
import { fps, heading, maxPower, metres, scatter, swing, range, simulate, turn, type Chip, type Club, type Frame, type Shot, type Swing } from './physics'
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
  onDistance: (metres: string) => void
  onStrike: () => void
  onFinish: (shot: Shot) => void
}

type Playback = { shot: Shot; index: number; startTime: number; drive: boolean; power: number; label: string | null; struck: boolean; whooshed: boolean }

const downswing = (club: Club) => club === 'Putter' ? 160 : club === 'Wedge' ? 180 : club === 'Wood' ? 250 : 210
const follow = (club: Club) => club === 'Putter' ? 240 : 400

export function Field(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ground = useRef<HTMLDivElement>(null)
  const sky = useRef<HTMLCanvasElement>(null)
  const map = useRef<HTMLCanvasElement>(null)
  const big = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; swing: Swing | null } | null>(null)
  const flight = useRef<Playback | null>(null)
  const [aim, setAim] = useState<Swing | null>(null)
  const [open, setOpen] = useState(false)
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
    const c = field.getContext('2d')!
    const mini = map.current!.getContext('2d')!
    const atlas = makeCourse(h)
    ground.current!.append(atlas.canvas)
    const patch = document.createElement('canvas')
    let detail: ReturnType<typeof makeDetail> | null = null
    let detailAt: Point | null = null
    ground.current!.append(patch)
    sky.current!.style.setProperty('--sky', atlas.light.sky[0])
    const birds: Bird[] = atlas.birds.map(b => ({ ...b, flown: null }))
    let bursts: Burst[] = []
    let read: { key: number; frames: Frame[]; until: number } | null = null
    let quality = 1, slow = 0, frame = 0
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const camera = address(latest.current.start, h)
    let width = 0, height = 0
    let last = performance.now(), request = 0
    function resize() {
      cancel()
      width = field.clientWidth
      height = field.clientHeight
      const dpr = Math.min(1.5, devicePixelRatio)
      field.width = width * dpr
      field.height = height * dpr
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      skyline(sky.current!, h)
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
      let label: { text: string; age: number } | null = null
      let ball: Frame = { ...start, z: 0 }
      let trail: Frame[] = [], shake = 0
      let travel = aim ? Math.sqrt(aim.power) : 0
      let lag = 0
      const playing = flight.current
      if (playing) {
        const { shot, startTime, drive, power } = playing
        const elapsed = Math.max(0, now - startTime)
        const held = Math.sqrt(power)
        const down = downswing(shot.club)
        if (reduced) travel = -2
        else if (now < startTime) {
          const left = startTime - now
          if (left >= down) travel = held
          else {
            const u = 1 - left / down
            // Accelerate into the ball, and keep the wrists loaded until the release.
            travel = held * (1 - u * u)
            lag = u < 0.68 ? 1 : Math.max(0, 1 - (u - 0.68) / 0.32)
            if (!playing.whooshed && shot.club !== 'Putter') {
              playing.whooshed = true
              if (!muted) play('whoosh')
            }
          }
        } else {
          const u = Math.min(1, elapsed / follow(shot.club))
          travel = -1.2 * (1 - (1 - u) * (1 - u))
          if (!playing.struck) {
            playing.struck = true
            if (!muted) play(shot.club === 'Putter' ? 'putt' : 'strike')
            navigator.vibrate?.(drive ? 24 : 9)
          }
        }
        const index = Math.min(shot.frames.length - 1, Math.floor(elapsed / 1000 * fps * 2))
        if (!reduced && drive && now >= startTime) shake = Math.max(0, 3.8 - elapsed / 48)
        for (const e of shot.events) {
          if (playing.index < e.index && index >= e.index) {
            if (!muted) play(e.type)
            const at = shot.frames[Math.min(e.index, shot.frames.length - 1)]
            if (e.type === 'sand' || e.type === 'water') bursts.push({ at, type: e.type, time })
            else if (e.type === 'bounce' && e === shot.events.find(x => x.type === 'bounce')) {
              const g = lie(h, at)
              if (g === 'Fairway' || g === 'Rough' || g === 'Tee') bursts.push({ at, type: 'grass', time })
            }
            if (e.type === 'bounce' || e.type === 'sand') for (const bird of birds) {
              if (bird.flown === null && distance(bird, at) < 18) {
                bird.flown = time
                if (!muted) play('squawk')
              }
            }
          }
        }
        if (now >= startTime && shot.club !== 'Putter' && elapsed < 1000) tracer = shot.frames.slice(0, index + 1)
        if (playing.label && now >= startTime) label = { text: playing.label, age: (now - startTime) / 1000 }
        playing.index = index
        ball = shot.frames[index]
        onDistance(metres(ball))
        if (now >= startTime) trail = shot.frames.slice(Math.max(0, index - 18), index + 1)
        const length = shot.frames.length / (2 * fps) * 1000
        if (shot.sunk && elapsed >= length) drop = Math.min(1, (elapsed - length) / 450)
        if (elapsed >= length + (shot.penalty ? 700 : shot.sunk ? 480 : 165)) {
          flight.current = null
          onFinish(shot)
        }
      }
      const target = address(start, h, chosen)
      // Hold on the finish, then follow the ball the way a broadcast camera does.
      const finishHold = playing ? follow(playing.shot.club) * 0.78 : 0
      if (playing && club !== 'Putter' && now >= playing.startTime + finishHold) {
        target.x = ball.x
        target.y = ball.y
        target.lift = ball.z * 0.84
        target.back = Math.max(target.back, 22 + ball.z * 1.6)
      }
      chase(camera, target, reduced || aim ? 1 : 1 - Math.exp(-dt * 8))
      if (detailAt !== start) {
        detail = makeDetail(h, atlas, start, patch)
        detailAt = start
      }
      if (reading && read?.key !== reading) {
        const a = heading(start)
        const power = Math.min(1, distance(start) * 1.05 / range('Putter', lie(h, start), start))
        read = { key: reading, until: time + 2.5, frames: simulate(h, start, 'Putter', { x: Math.sin(a), y: -Math.cos(a) }, power).frames }
      }
      bursts = bursts.filter(b => time - b.time < 1)
      const horizon = (0.235 + 0.09 * camera.low) * 100
      ground.current!.style.clipPath = `inset(${horizon.toFixed(2)}% 0 0)`
      sky.current!.style.transform = `translateY(${(0.09 * camera.low * height).toFixed(1)}px)`
      const view = { h, atlas, detail, camera, ball, aim, club, chip, travel, origin: start, target: playing ? null : chosen,
        ghost: playing ? null : ghost, trail, tracer, time, shake, bursts, birds, label, lag,
        read: read && time < read.until && !playing ? read.frames : null, drop, quality }
      draw(c, view, width, height)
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
      atlas.canvas.remove()
      patch.remove()
      observer.disconnect()
      window.removeEventListener('blur', cancel)
    }
  }, [props.hole])

  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (props.blocked || flight.current || drag.current || !e.isPrimary || e.button !== 0) return
    if (!props.club) return props.onNeedClub()
    if (!props.muted) unlock()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, swing: null }
  }
  function update(e: PointerEvent<HTMLCanvasElement>, release: boolean) {
    const gesture = drag.current
    if (!gesture || e.pointerId !== gesture.id || props.blocked || !props.club) return
    const { hole, start, club, chip, onStrike, target } = props
    const max = Math.min(186, e.currentTarget.clientHeight * 0.21, e.currentTarget.clientWidth * 0.4)
    const shotAim = swing(gesture.swing, (e.clientX - gesture.x) / uiScale, (e.clientY - gesture.y) / uiScale, max, club, start, hole, target)
    gesture.swing = shotAim
    if (!shotAim?.strike) return release ? cancel() : setAim(shotAim)
    cancel()
    const { quality } = shotAim
    const spread = scatter(shotAim.power)
    const direction = turn(shotAim.direction, spread.angle + quality.push * 0.06)
    const shot = simulate(hole, start, club, direction, shotAim.power * spread.distance, { curve: quality.curve, chip })
    const drive = club === 'Wood' && shotAim.power >= 0.8
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const pause = still ? 0 : 90 + (drive ? 40 : 0)
    flight.current = { shot, index: -1, startTime: performance.now() + pause + (still ? 0 : downswing(club)), drive, power: shotAim.power, label: club === 'Putter' ? null : quality.label, struck: still, whooshed: still }
    if (still) {
      if (!props.muted) play(club === 'Putter' ? 'putt' : 'strike')
      navigator.vibrate?.(drive ? 24 : 9)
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
    <canvas className="sky" ref={sky} aria-hidden="true" />
    <div className="ground" ref={ground} aria-hidden="true" />
    <canvas className="field" ref={canvas} aria-label="Choose a club. Swipe down to set power and back up to strike."
      onContextMenu={e => e.preventDefault()} onPointerDown={begin}
      onPointerMove={e => update(e, false)} onPointerUp={e => update(e, true)}
      onPointerCancel={cancel} onLostPointerCapture={cancel} />
    <button className={aim ? 'map aiming' : 'map'} aria-label="Open course map" disabled={props.blocked}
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
    {aim && props.club && <div className="meter">
      <div><span>{Math.round(aim.power * 100)}%</span><strong>↑ Swipe up</strong>
        <span>{aim.power > maxPower ? 'Max' : `${props.club === 'Putter' ? 'Roll' : 'Carry'} ${carry.toFixed(1)} m`}</span></div>
      <div className="track"><div style={{ width: `${aim.power * 100}%` }} /></div>
    </div>}
  </>
}

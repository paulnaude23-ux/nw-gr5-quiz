import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { lie, type Hole, type Point } from './course'
import { draw, makeCourse, minimap, targetCamera, type Camera } from './paint'
import { fps, metres, pull, range, simulate, type Club, type Frame, type Shot } from './physics'
import { play, unlock } from './sound'

type Props = {
  hole: Hole
  start: Point
  club: Club
  muted: boolean
  blocked: boolean
  ghost: Frame[] | null
  onDistance: (metres: string) => void
  onStrike: () => void
  onFinish: (shot: Shot) => void
}

type Playback = { shot: Shot; index: number; startTime: number; drive: boolean }

export function Field(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const map = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const flight = useRef<Playback | null>(null)
  const [aim, setAim] = useState<ReturnType<typeof pull>>(null)
  const latest = useRef({ ...props, aim })
  useLayoutEffect(() => { latest.current = { ...props, aim } })

  function cancel() {
    drag.current = null
    setAim(null)
  }
  useEffect(() => {
    if (props.blocked) cancel()
  }, [props.blocked])

  useEffect(() => {
    const { hole: h } = props
    const field = canvas.current!
    const c = field.getContext('2d')!
    const mini = map.current!.getContext('2d')!
    const atlas = makeCourse(h)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0, height = 0, camera: Camera | undefined
    let last = performance.now(), request = 0
    function resize() {
      cancel()
      width = field.clientWidth
      height = field.clientHeight
      const dpr = Math.min(2, devicePixelRatio)
      field.width = width * dpr
      field.height = height * dpr
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      camera = undefined
    }
    function animate(now: number) {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
      last = now
      const { start, onFinish, onDistance, muted, club, aim, ghost } = latest.current
      let ball: Frame = { ...start, z: 0 }
      let trail: Frame[] = [], shake = 0
      const playing = flight.current
      if (playing) {
        const { shot, startTime, drive } = playing
        const elapsed = Math.max(0, now - startTime)
        const index = Math.min(shot.frames.length - 1, Math.floor(elapsed / 1000 * fps * 2))
        if (!reduced && drive) shake = Math.max(0, 3.8 - elapsed / 48)
        for (const e of shot.events) {
          if (playing.index < e.index && index >= e.index && !muted) play(e.type)
        }
        playing.index = index
        ball = shot.frames[index]
        onDistance(metres(ball))
        trail = shot.frames.slice(Math.max(0, index - 18), index + 1)
        if (elapsed >= shot.frames.length / (2 * fps) * 1000 + (shot.penalty ? 460 : 165)) {
          flight.current = null
          onFinish(shot)
        }
      }
      const target = targetCamera(h, ball, width, height, !!playing && club !== 'Putter')
      camera ??= target
      if (!aim) {
        const blend = reduced ? 1 : 1 - Math.exp(-dt * 7)
        camera.x += (target.x - camera.x) * blend
        camera.y += (target.y - camera.y) * blend
        camera.zoom += (target.zoom - camera.zoom) * blend
      }
      const view = { h, atlas, camera, ball, aim, club, ghost: playing ? null : ghost, trail, time: now / 1000, shake }
      draw(c, view, width, height)
      minimap(mini, view)
      request = requestAnimationFrame(animate)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(field)
    window.addEventListener('blur', cancel)
    request = requestAnimationFrame(animate)
    return () => {
      cancelAnimationFrame(request)
      observer.disconnect()
      window.removeEventListener('blur', cancel)
    }
  }, [props.hole])

  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (props.blocked || flight.current || drag.current || !e.isPrimary || e.button !== 0) return
    if (!props.muted) unlock()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  function update(e: PointerEvent<HTMLCanvasElement>, release: boolean) {
    if (!drag.current || e.pointerId !== drag.current.id || props.blocked) return
    const max = Math.min(186, e.currentTarget.clientHeight * 0.21, e.currentTarget.clientWidth * 0.4)
    const shotAim = pull(e.clientX - drag.current.x, e.clientY - drag.current.y, max, props.club)
    if (!release) return setAim(shotAim)
    cancel()
    if (!shotAim) return
    const { hole, start, club, muted, onStrike } = props
    const shot = simulate(hole, start, club, shotAim.direction, shotAim.power)
    const drive = club === 'Wood' && shotAim.power >= 0.8
    if (!muted) play(club === 'Putter' ? 'putt' : 'strike')
    navigator.vibrate?.(drive ? 24 : 9)
    flight.current = { shot, index: -1, startTime: performance.now() + (drive ? 62 : 0), drive }
    onStrike()
  }
  return <>
    <canvas className="field" ref={canvas} aria-label="Golf course. Pull back anywhere and release to shoot."
      onContextMenu={e => e.preventDefault()} onPointerDown={begin}
      onPointerMove={e => update(e, false)} onPointerUp={e => update(e, true)}
      onPointerCancel={cancel} onLostPointerCapture={cancel} />
    <canvas className="map" width="144" height="224" ref={map} aria-label="Live hole map" />
    {aim && <div className="meter">
      <div><span>{Math.round(aim.power * 100)}% power</span>
        <span>{props.club === 'Putter' ? 'Roll' : 'Carry'} {(range(props.club, lie(props.hole, props.start)) * aim.power).toFixed(1)} m</span></div>
      <div className="track"><div style={{ width: `${aim.power * 100}%` }} /></div>
    </div>}
  </>
}

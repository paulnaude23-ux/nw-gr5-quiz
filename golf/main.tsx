import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight, ArrowUp, Eye, CalendarDays, Check, ChevronRight, CircleHelp, Copy, Flag,
  Flame, Ghost, House, Menu, ArrowDownUp, Star, TableProperties, Target, Trophy, Volume2, VolumeX, X,
} from 'lucide-react'
import '@fontsource/lilita-one/latin-400.css'
import '@fontsource-variable/nunito'
import './style.css'
import { courseIds, courses, dailyHole, distance, lie, rangeHole, roundsOf, type CourseId, type Hole, type Point, type Round } from './course'
import { chipRange, clubs, heading, isWedge, isWood, metres, range, simulate, suggest, type Chip, type Club, type Shot } from './physics'
import { bestOf, complete, holeKey, percent, readProgress, readRecords, replay, save, saveProgress, scoreName, shareResult, streak, tally, total, utcDay, type Progress, type Records, type Tally } from './records'
import { landscape } from './landscape'
import type { Flyover } from './flyover'
import { Field } from './Field'
import { readQualityChoice, resolveQuality, saveQualityChoice, type QualityChoice } from './quality'
import { unlock } from './sound'
import { fitViewport } from './viewport'

function Poster() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const observer = new ResizeObserver(() => landscape(canvas.current!))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  return <canvas className="poster" ref={canvas} aria-hidden="true" />
}

function QualityPick({ choice, resolved, onChoice }: { choice: QualityChoice; resolved: string; onChoice: (choice: QualityChoice) => void }) {
  return <div className="quality" role="group" aria-label="Graphics quality">
    <span>Graphics{choice === 'auto' ? ` · ${resolved}` : ''}</span>
    {(['auto', 'low', 'medium', 'high'] as const).map(level =>
      <button key={level} aria-pressed={choice === level} onClick={() => onChoice(level)}>
        {level === 'auto' ? 'Auto' : level === 'low' ? 'Low' : level === 'medium' ? 'Medium' : 'High'}
      </button>)}
  </div>
}

function Dialog({ children, close, label }: { children: ReactNode; close?: () => void; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={dialog} aria-label={label} onCancel={e => { e.preventDefault(); close?.() }}>
    {close && <button className="close" aria-label="Close" onClick={close}><X /></button>}
    {children}
  </dialog>
}

function Help({ close }: { close: () => void }) {
  return <Dialog label="How to play" close={close}>
    <h2>How to play</h2>
    <div className="instructions">
      <p><b>Choose a club</b> before each shot. The star marks the suggested club. Driver through 5 Wood run low, irons fly higher, and the sand and lob wedges escape bunkers. Carry and spin follow a standard bag.</p>
      <p><b>Swipe down</b> anywhere on the course for power. Slide left or right to aim. Dots show the first part of a perfect, windless flight, so judge the wind yourself. Tap the map to choose where you aim.</p>
      <p><b>Time your tempo.</b> Pause briefly at the top and swipe up when the needle reaches the green zone. Rushing pulls the ball left, and waiting too long costs power.</p>
      <p><b>Swipe back up</b> without lifting to hit. A straight swipe flies straight. Up-left draws or hooks, and up-right fades or slices. Woods curve most and wedges least. A putt only starts off line.</p>
      <p><b>Strike it cleanly</b> with a smooth, quick swipe. A slow swipe hits it fat and short. A jerky swipe hits it thin, low and running. Above 90% power every mistake grows. Lift before the upswing to cancel. The camera starts each shot facing the cup, or the fairway ahead on long holes.</p>
      <p><b>Flyover</b> previews the hole from the ball to the green, or the swing with the selected club. Tap the course to skip it.</p>
      <p><b>Range</b> gives you unlimited practice shots at markers from 50 to 230 m.</p>
      <p><b>Read the green.</b> Dots flow downhill and Read shows the break. Aim uphill to allow for it. The ring shows where the putt stops on flat ground. Too firm and it lips out.</p>
      <p><b>Short game.</b> Within 40 m, switch a wedge between Pitch and Bump & run. Firm greens roll further than soft ones. Wind only moves the ball in the air, and a longer shot feels it more.</p>
      <p><b>Trees</b> knock the ball down, so play around or over them.</p>
      <p><b>Water or out of bounds?</b> Add one stroke. Drop at the bank for water or replay from your last spot for out of bounds.</p>
      <p><b>Ghost</b> shows the matching shot from your best round, or your best finish on that hole until you complete a round.</p>
    </div>
    <button className="action" onClick={close}>Got it</button>
  </Dialog>
}

function Confetti() {
  return <div className="confetti" aria-hidden="true">{Array.from({ length: 52 }, (_, i) =>
    <i key={i} style={{ left: `${i * 41 % 100}%`, background: ['#fa5246', '#ffd743', '#32c99c', '#43b7ff'][i % 4],
      animationDelay: `${i * 107 % 700}ms`, animationDuration: `${1.3 + i % 8 * 0.1}s` }} />)}</div>
}

function Share({ text }: { text: string }) {
  const [status, setStatus] = useState<'ready' | 'copied' | 'manual'>('ready')
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }
  return <>
    <button className="action secondary" onClick={copy}>
      {status === 'copied' ? <><Check /> Copied!</> : <><Copy /> Share Result</>}
    </button>
    {status === 'manual' && <label>Select and copy your result:
      <textarea readOnly rows={4} onFocus={e => e.target.select()} value={text} />
    </label>}
  </>
}

function Card({ round, holes, strikes }: { round: Records['round']; holes: Hole[]; strikes: Tally }) {
  const par = round.reduce((sum, _, i) => sum + holes[i].par, 0)
  const delta = total(round) - par
  return <>
    <h2>Scorecard</h2>
    <table>
      <thead><tr><th>Hole</th><th>Par</th><th>Strokes</th><th>+/−</th></tr></thead>
      <tbody>{holes.map((h, i) => {
        const count = round[i]?.strokes
        const diff = count - h.par
        return <tr key={h.name}>
          <td>{h.map?.number ?? i + 1} · {Math.round(distance(h.tee))} m</td><td>{h.par}</td><td>{count ?? '–'}</td>
          <td className={diff < 0 ? 'under' : ''}>{count ? signed(diff) : '–'}</td>
        </tr>
      })}</tbody>
      <tfoot><tr><th>Played</th><th>{par}</th><th>{total(round)}</th><th>{signed(delta)}</th></tr></tfoot>
    </table>
    <p className="tally">Pure strikes: <b>{percent(strikes)}</b>{strikes.total > 0 && ` (${strikes.pure} of ${strikes.total})`}</p>
  </>
}

function windName(wind: Point, facing: number) {
  if (!distance(wind)) return 'Calm'
  const along = wind.x * Math.sin(facing) - wind.y * Math.cos(facing)
  const across = wind.x * Math.cos(facing) + wind.y * Math.sin(facing)
  if (Math.abs(along) >= Math.abs(across)) return along > 0 ? 'Tailwind' : 'Headwind'
  return across > 0 ? 'Cross →' : '← Cross'
}

function signed(n: number) {
  return n === 0 ? 'E' : n > 0 ? `+${n}` : String(n)
}

function Feedback({ text }: { text: string }) {
  const [show, setShow] = useState(true)
  useEffect(() => {
    const id = setTimeout(() => setShow(false), 3000)
    return () => clearTimeout(id)
  }, [])
  return show && <div role="status" className="feedback">{text}</div>
}

function ClubIcon({ name }: { name: Club }) {
  return <svg viewBox="0 0 48 40" className="club-icon" aria-hidden="true">
    <path d="M28 28L40 3" stroke="#142e37" strokeWidth="6" strokeLinecap="round" />
    <path d="M28 28L40 3" stroke="#e3ecf2" strokeWidth="3" strokeLinecap="round" />
    <path d="M36 11L40 3" stroke="#385367" strokeWidth="5" strokeLinecap="round" />
    <g stroke="#112f36" strokeWidth="2" strokeLinejoin="round">
      {isWood(name) && <>
        <path d="M29 24C18 18 3 22 4 31Q5 38 16 37H26Q32 36 31 29Z" fill="#28485a" />
        <path d="M7 31Q17 29 28 29L27 34Q18 36 9 35Z" fill="#cedde0" />
      </>}
      {!isWood(name) && name !== 'Putter' && <path d={isWedge(name) ? 'M28 25Q20 17 11 15Q3 15 5 26L8 36H28Q32 35 30 29Z' : 'M28 25L11 18Q4 17 5 27L7 36H28Q32 35 30 29Z'} fill={isWedge(name) ? '#e1eaf0' : '#c7d8e1'} />}
      {!isWood(name) && name !== 'Putter' && <path d="M10 27H24M11 31H25" strokeWidth="1.5" />}
      {name === 'Putter' && <>
        <path d="M8 26H30L33 30V36H5V30Z" fill="#e5edf0" />
        <path d="M6 31H32V36H6Z" fill="#e55b36" />
      </>}
    </g>
  </svg>
}

function App() {
  const [records, setRecords] = useState(readRecords)
  const [mode, setMode] = useState<'home' | 'nine' | 'daily' | 'range'>('home')
  const [dialog, setDialog] = useState<'help' | 'menu' | 'card' | 'finish' | null>(null)
  const [round, setRound] = useState<Records['round']>([])
  const [day, setDay] = useState('')
  const [number, setNumber] = useState(0)
  const [kind, setKind] = useState<Round>(() => readProgress()?.kind ?? 'front')
  const [courseId, setCourseId] = useState<CourseId>(() => readProgress()?.course ?? 'state-mines')
  const [target, setTarget] = useState<Point | null>(null)
  const [chipMode, setChipMode] = useState<Chip>('Pitch')
  const [reading, setReading] = useState(0)
  const [saved, setSaved] = useState(readProgress)
  const [shots, setShots] = useState<Shot[]>([])
  const [moving, setMoving] = useState(false)
  const [liveDistance, setLiveDistance] = useState('')
  const [club, setClub] = useState<Club | null>(null)
  const [practice, setPractice] = useState<{ strikes: Tally; last: number | null }>({ strikes: { pure: 0, total: 0 }, last: null })
  const [notice, setNotice] = useState({ key: 0, text: '' })
  const [flyover, setFlyover] = useState<Flyover | null>(null)
  const [flyPick, setFlyPick] = useState(false)
  const [qualityChoice, setQualityChoice] = useState<QualityChoice>(readQualityChoice)
  const quality = resolveQuality(qualityChoice)
  function chooseQuality(choice: QualityChoice) {
    setQualityChoice(choice)
    saveQualityChoice(choice)
  }
  const daily = useMemo(() => day ? dailyHole(day) : null, [day])
  const course = courses[courseId]
  const nine = roundsOf(courseId)[kind]
  const last = nine.length - 1
  const onRange = mode === 'range'
  const h = onRange ? rangeHole : daily ?? nine[number]
  const holeNumber = h.map?.number ?? number + 1
  const { round: bestRound, score: bestScore } = bestOf(records, kind, courseId)
  const ball = shots.at(-1)?.end ?? h.tee
  const surface = lie(h, ball)
  const recommended = onRange ? null : suggest(surface, distance(ball), h, ball)
  const chip = club && isWedge(club) && distance(ball) <= chipRange ? chipMode : null
  const strokes = shots.reduce((sum, s) => sum + (s.penalty ? 2 : 1), 0) + Number(moving)
  const best = (daily ? null : bestRound[number]) ?? records.holes[day || holeKey(courseId, holeNumber)]
  const finished = shots.at(-1)?.sunk
  const strikes = tally(finished ? [] : shots, round)
  const facing = heading(ball, h, target)
  const previewClub = club ?? recommended ?? '7 Iron'
  const preview = useMemo(() => {
    if (flyover !== 'swing') return null
    const aim = heading(ball, h, target)
    return simulate(h, ball, previewClub, { x: Math.sin(aim), y: -Math.cos(aim) }, 1, { chip: previewClub === club ? chip : null }).frames
  }, [flyover, ball, h, target, previewClub, club, chip])
  useEffect(() => { setFlyover(null); setFlyPick(false) }, [h, ball.x, ball.y])
  useEffect(() => {
    document.querySelector('.clubs button[aria-pressed=true], .clubs .suggested')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [club, recommended])
  const streakCount = streak(records, utcDay())

  useEffect(() => { save(records) }, [records])
  useEffect(() => {
    if (mode === 'home' || mode === 'range') return
    const done = shots.at(-1)?.sunk && (daily || number === last)
    const progress = done ? null : { course: courseId, kind, day, number, round, shots }
    saveProgress(progress)
    setSaved(progress)
  }, [mode, courseId, kind, day, number, round, shots, daily, last])

  function teeOff(index: number, date = '') {
    if (index === 0) setRound([])
    setNumber(index)
    setDay(date)
    setMode(date ? 'daily' : 'nine')
    setShots([])
    setClub(null)
    setTarget(null)
    setDialog(null)
    setNotice({ key: 0, text: '' })
    if (!records.muted) unlock()
  }
  function resume(p: Progress) {
    setCourseId(p.course ?? 'state-mines')
    setKind(p.kind)
    setDay(p.day)
    setNumber(p.number)
    setRound(p.round)
    setShots(p.shots)
    setClub(null)
    setTarget(null)
    setMode(p.day ? 'daily' : 'nine')
    setDialog(p.shots.at(-1)?.sunk ? 'finish' : null)
    setNotice({ key: 0, text: '' })
    if (!records.muted) unlock()
  }
  function openRange() {
    setDay('')
    setNumber(0)
    setRound([])
    setMode('range')
    setShots([])
    setPractice({ strikes: { pure: 0, total: 0 }, last: null })
    setClub('7 Iron')
    setTarget(null)
    setDialog(null)
    setNotice({ key: 0, text: '' })
    if (!records.muted) unlock()
  }
  function home() {
    setDialog(null)
    setMode('home')
  }
  function notify(text: string) {
    setNotice(n => ({ key: n.key + 1, text }))
  }
  function finish(shot: Shot) {
    if (onRange) {
      const end = shot.frames[shot.frames.length - 1]
      setPractice(p => ({ strikes: { pure: p.strikes.pure + Number(!!shot.pure), total: p.strikes.total + 1 }, last: Math.round(distance(h.tee, end)) }))
      setMoving(false)
      if (shot.penalty) notify('Out of bounds')
      return
    }
    const played = [...shots, shot]
    setShots(played)
    setMoving(false)
    setTarget(null)
    if (shot.sunk) {
      const scores = [...round, replay(played)]
      setRound(scores)
      setRecords(current => complete(current, scores, day, kind, courseId))
      setDialog('finish')
      navigator.vibrate?.([12, 38, 12])
    } else {
      setClub(suggest(lie(h, shot.end), distance(shot.end), h, shot.end))
      if (shot.penalty) notify(shot.events.at(-1)?.type === 'water' ? 'Water • +1 stroke • Dropped at bank' : 'Out of bounds • +1 stroke • Replay')
      else if (lie(h, shot.end) === 'Sand') notify('Bunker • Use a wedge to lift out')
      else if (shot.events.some(e => e.type === 'tree')) notify('Hit a tree')
    }
  }
  const sound = <button className="circle" aria-label={records.muted ? 'Unmute' : 'Mute'}
    onClick={() => {
      if (records.muted) unlock()
      setRecords({ ...records, muted: !records.muted })
    }}>{records.muted ? <VolumeX /> : <Volume2 />}</button>

  return <main>
    {mode === 'home' ? <>
      <Poster />
      <div className="utility">{sound}<button className="circle" aria-label="How to play" onClick={() => setDialog('help')}><CircleHelp /></button></div>
      <h1 aria-label="Pocket Links">
        <span data-text="Pocket">Pocket</span>
        <span data-text="Links">Links</span>
        <svg className="sparkles" viewBox="0 0 440 300" aria-hidden="true">
          <path fill="#fffdea" d="M34 144Q38 166 52 167Q37 169 34 191Q31 170 16 167Q31 166 34 144M407 29Q410 48 422 49Q410 50 407 70Q404 51 391 49Q404 48 407 29M382 5Q384 17 392 18Q384 19 382 31Q380 19 372 18Q380 17 382 5" />
        </svg>
      </h1>
      <section className="start">
        <div className="venues" role="group" aria-label="Course">
          {courseIds.map(id => <button key={id} aria-pressed={courseId === id} onClick={() => setCourseId(id)}>{courses[id].short}</button>)}
        </div>
        <div className="course" role="group" aria-label={course.name}>
          <span>{course.short}</span>
          {(['front', 'back', 'full'] as const).map(k => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k === 'front' ? 'Front 9' : k === 'back' ? 'Back 9' : '18'}</button>)}
        </div>
        {saved && <button className="action resume" onClick={() => resume(saved)}><Flag fill="currentColor" />
          Resume {saved.day ? 'Daily' : `Hole ${roundsOf(saved.course ?? 'state-mines')[saved.kind][saved.number].map?.number}`}<ArrowRight /></button>}
        <button className={saved ? 'action secondary' : 'action'} onClick={() => teeOff(0)}><Flag fill="currentColor" />Play {nine.length} Holes<ArrowRight /></button>
        <button className="action secondary" onClick={() => teeOff(0, utcDay())}><CalendarDays />Daily Hole<ChevronRight /></button>
        <button className="action secondary" onClick={openRange}><Target />Range<ChevronRight /></button>
        <div className="records">
          <span><Trophy />Best: {bestScore ?? '—'}</span>
          <span><Flame />Streak: {streakCount}</span>
        </div>
      </section>
    </> : <>
      <Field key={`${mode}-${courseId}-${kind}-${number}-${day}`} hole={h} start={ball} club={club} chip={chip} reading={reading} target={target} onTarget={setTarget} muted={records.muted}
        onNeedClub={() => notify('Tap a club below to start your swing')}
        blocked={!!dialog || moving || !!flyover} ghost={records.ghost && !onRange ? best?.paths[shots.length] ?? null : null}
        flyover={flyover} preview={preview} onFlyoverEnd={() => setFlyover(null)}
        onStrike={() => { setLiveDistance(onRange ? '0' : metres(ball)); setMoving(true) }}
        onDistance={setLiveDistance} onFinish={finish} quality={quality} />
      <header>
        <button className="circle" aria-label="Menu" disabled={moving} onClick={() => setDialog('menu')}><Menu /></button>
        {onRange ? <div className="hud">
          <div><small>Mode</small><b>Range</b></div>
          <div><small>Shots</small><b>{practice.strikes.total + Number(moving)}</b></div>
          <div><small>Pure</small><b>{percent(practice.strikes)}</b></div>
          <div><small>{moving ? 'Distance' : 'Last'}</small><b>{moving ? `${liveDistance} m` : practice.last === null ? '–' : `${practice.last} m`}</b></div>
        </div> : <div className="hud">
          <div><small>{daily ? 'Daily' : 'Hole'}</small><b>{daily ? <CalendarDays size={20} /> : `${holeNumber}/${kind === 'front' ? 9 : 18}`}</b></div>
          <div><small>Par</small><b>{h.par}</b></div>
          <div className="firm"><small>Green</small><b>{h.firmness}</b></div>
          <div><small>Strokes</small><b>{strokes}</b></div>
          <div><small>To pin</small><b>{moving ? liveDistance : metres(ball)} m</b></div>
        </div>}
        {sound}
      </header>
      <div className="side">
        <div className="wind" aria-label="Wind"><ArrowUp style={{ transform: `rotate(${Math.atan2(h.wind.x, -h.wind.y) - facing}rad)` }} />
          <span>{Math.round(distance(h.wind))} m/s<small>{windName(h.wind, facing)}</small></span></div>
        {!onRange && <button className="circle" aria-label="Ghost replay" aria-pressed={records.ghost}
          onClick={() => {
            setRecords({ ...records, ghost: !records.ghost })
            notify(records.ghost ? 'Ghost off' : !best ? 'Ghost on • Finish this hole to save a replay'
              : bestRound[number] && !daily ? 'Ghost on • Best round' : 'Ghost on • Best hole')
          }}><Ghost /></button>}
        {!daily && !onRange && <button className="circle" aria-label="Scorecard" disabled={moving} onClick={() => setDialog('card')}><TableProperties /></button>}
        <button className="circle fly" aria-label="Flyover" disabled={moving || !!flyover} aria-pressed={flyPick || !!flyover}
          onClick={() => setFlyPick(open => !open)}><Eye /></button>
      </div>
      {flyPick && !flyover && <div className="flyover clubs" role="group" aria-label="Flyover preview">
        <button onClick={() => { setFlyPick(false); setFlyover('hole') }}>Hole</button>
        <button onClick={() => {
          setFlyPick(false)
          if (!club) notify(`Previewing ${previewClub}`)
          setFlyover('swing')
        }}>Swing</button>
      </div>}
      {notice.text && <Feedback key={notice.key} text={notice.text} />}
      <footer>
        <div className="hints">
          <div className="hint">{flyover ? 'Tap to skip flyover' : flyPick ? 'Preview the hole or the swing' : moving ? 'Shot in play' : club
            ? <><ArrowDownUp size={18} /> Down for power · Up to hit</>
            : <>{surface} · Choose a club</>}</div>
          {!moving && chip && <div className="toggle" role="group" aria-label="Short game">
            {(['Pitch', 'Bump & run'] as const).map(m => <button key={m} aria-pressed={chipMode === m} onClick={() => setChipMode(m)}>{m}</button>)}
          </div>}
          {!moving && surface === 'Green' && <button className="read" onClick={() => setReading(n => n + 1)}><Eye size={16} />Read</button>}
        </div>
        <div className="clubs" role="group" aria-label="Choose a club">{(Object.keys(clubs) as Club[]).map(name =>
          <button disabled={moving} key={name} aria-pressed={club === name}
            aria-label={`${name}, ${Math.round(range(name, surface, ball))} m${recommended === name ? ', suggested' : ''}`}
            onClick={() => { setClub(name); setNotice(n => ({ ...n, text: '' })) }}>
            {recommended === name && <Star className="suggested" size={15} fill="currentColor" />}
            <ClubIcon name={name} />
            {clubs[name].label}<small>{Math.round(range(name, surface, ball, name === club ? chip : null))} m</small>
          </button>)}</div>
      </footer>
    </>}
    {dialog === 'help' && <Help close={() => setDialog(null)} />}
    {dialog === 'menu' && onRange && <Dialog label="Menu" close={() => setDialog(null)}>
      <h2>Range</h2>
      <p>{practice.strikes.total} {practice.strikes.total === 1 ? 'shot' : 'shots'} · {percent(practice.strikes)} pure</p>
      <button className="action" onClick={() => setDialog(null)}>Resume</button>
      <button className="action secondary" onClick={() => setDialog('help')}><CircleHelp /> How to play</button>
      <QualityPick choice={qualityChoice} resolved={quality} onChoice={chooseQuality} />
      {saved && <button className="action secondary" onClick={() => resume(saved)}><Flag /> Back to round</button>}
      <button className="link" onClick={openRange}><Target /> Reset range</button>
      <button className="link" onClick={home}><House /> Home</button>
    </Dialog>}
    {dialog === 'menu' && !onRange && <Dialog label="Menu" close={() => setDialog(null)}>
      <h2>{daily ? h.name : course.short}</h2>
      <p>{daily ? `${day} · UTC` : `Hole ${holeNumber} of 18`} · Par {h.par}</p>
      <button className="action" onClick={() => setDialog(null)}>Resume</button>
      <button className="action secondary" onClick={() => setDialog('help')}><CircleHelp /> How to play</button>
      <QualityPick choice={qualityChoice} resolved={quality} onChoice={chooseQuality} />
      <button className="action secondary" onClick={openRange}><Target /> Range</button>
      <button className="link" onClick={home}><House /> Save & exit</button>
      <button className="link" onClick={() => { saveProgress(null); setSaved(null); home() }}><X /> Abandon round</button>
    </Dialog>}
    {dialog === 'finish' && <Dialog label="Hole complete">
      {strokes < h.par && <Confetti />}
      <p className="eyebrow">{daily ? 'Daily Hole' : `Hole ${holeNumber}`} · {strokes} {strokes === 1 ? 'stroke' : 'strokes'} · Par {h.par}</p>
      <h2 className="result">{scoreName(strokes, h.par)}</h2>
      {daily ? <>
        <p>{streakCount} day streak · Resets at 00:00 UTC</p>
        <p className="tally">Pure strikes: <b>{percent(tally(shots))}</b></p>
        <Share text={shareResult(h, day, shots)} />
        <button className="action" onClick={() => teeOff(0, utcDay())}>Play again</button>
        <button className="link" onClick={home}><House /> Home</button>
      </> : <>
        <p>{number === last ? `Round complete · ${total(round)} strokes` : `${course.short} · ${Math.round(distance(h.tee))} m`}</p>
        <button className="action" onClick={() => number === last ? setDialog('card') : teeOff(number + 1)}>
          {number === last ? 'Final scorecard' : 'Next hole'} <ArrowRight />
        </button>
        {number !== last && <button className="link" onClick={() => setDialog('card')}><TableProperties /> Scorecard</button>}
      </>}
    </Dialog>}
    {dialog === 'card' && <Dialog label="Scorecard" close={() => setDialog(finished ? 'finish' : null)}>
      <Card round={round} holes={nine} strikes={strikes} />
      {round.length === nine.length && <><p>Best round: {bestScore} strokes</p><button className="action" onClick={home}>Home</button></>}
    </Dialog>}
  </main>
}

fitViewport()
createRoot(document.getElementById('root')!).render(<App />)

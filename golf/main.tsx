import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronRight, CircleHelp, Copy, Flag,
  Flame, Ghost, House, Menu, ArrowDownUp, Star, TableProperties, Trophy, Volume2, VolumeX, X,
} from 'lucide-react'
import '@fontsource/lilita-one/latin-400.css'
import '@fontsource-variable/nunito'
import './style.css'
import { backNine, courseName, dailyHole, distance, holes, lie, type Hole } from './course'
import { clubs, heading, metres, range, suggest, type Club, type Shot } from './physics'
import { complete, readRecords, replay, save, scoreName, shareResult, streak, total, utcDay, type Records } from './records'
import { landscape } from './landscape'
import { Field } from './Field'
import { unlock } from './sound'

function Poster() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const observer = new ResizeObserver(() => landscape(canvas.current!))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  return <canvas className="poster" ref={canvas} aria-hidden="true" />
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
      <p><b>Choose a club</b> before each shot. The star marks the suggested club. Wood runs low, Iron flies higher, and Wedge escapes sand.</p>
      <p><b>Swipe down</b> anywhere on the course for power. Slide left or right to aim. Dots show carry before wind, bounce and roll.</p>
      <p><b>Swipe back up</b> without lifting to hit. Lift before the upswing to cancel. The camera starts each shot facing the cup, or the fairway ahead on long holes.</p>
      <p><b>Read the green.</b> Arrows flow downhill. Aim uphill to allow for break. The putter meter shows flat-ground roll.</p>
      <p><b>Water or out of bounds?</b> Add one stroke. Drop at the bank for water or replay from your last spot for out of bounds.</p>
      <p><b>Ghost</b> shows the matching shot from your best round, or your best finish on that hole until you complete nine.</p>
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

function Card({ round, holes }: { round: Records['round']; holes: Hole[] }) {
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
  </>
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
      {name === 'Wood' && <>
        <path d="M29 24C18 18 3 22 4 31Q5 38 16 37H26Q32 36 31 29Z" fill="#28485a" />
        <path d="M7 31Q17 29 28 29L27 34Q18 36 9 35Z" fill="#cedde0" />
      </>}
      {name === 'Iron' && <path d="M28 25L11 20Q4 19 5 27L7 36H28Q32 35 30 29Z" fill="#c7d8e1" />}
      {name === 'Wedge' && <path d="M28 25Q20 17 11 15Q3 15 5 26L8 36H28Q32 35 30 29Z" fill="#e1eaf0" />}
      {(name === 'Iron' || name === 'Wedge') && <path d="M10 27H24M11 31H25" strokeWidth="1.5" />}
      {name === 'Putter' && <>
        <path d="M8 26H30L33 30V36H5V30Z" fill="#e5edf0" />
        <path d="M6 31H32V36H6Z" fill="#e55b36" />
      </>}
    </g>
  </svg>
}

function App() {
  const [records, setRecords] = useState(readRecords)
  const [mode, setMode] = useState<'home' | 'nine' | 'daily'>('home')
  const [dialog, setDialog] = useState<'help' | 'menu' | 'card' | 'finish' | null>(null)
  const [round, setRound] = useState<Records['round']>([])
  const [day, setDay] = useState('')
  const [number, setNumber] = useState(0)
  const [back, setBack] = useState(false)
  const [shots, setShots] = useState<Shot[]>([])
  const [moving, setMoving] = useState(false)
  const [liveDistance, setLiveDistance] = useState('')
  const [club, setClub] = useState<Club | null>(null)
  const [notice, setNotice] = useState({ key: 0, text: '' })
  const daily = useMemo(() => day ? dailyHole(day) : null, [day])
  const nine = back ? backNine : holes
  const h = daily ?? nine[number]
  const holeNumber = number + 1 + (back ? 9 : 0)
  const bestRound = back ? records.backRound : records.round
  const bestScore = back ? records.backBest : records.best
  const ball = shots.at(-1)?.end ?? h.tee
  const surface = lie(h, ball)
  const recommended = suggest(surface, distance(ball))
  const strokes = shots.reduce((sum, s) => sum + (s.penalty ? 2 : 1), 0) + Number(moving)
  const best = (daily ? null : bestRound[number]) ?? records.holes[day || String(holeNumber)]
  const finished = shots.at(-1)?.sunk
  const streakCount = streak(records, utcDay())

  useEffect(() => { save(records) }, [records])

  function teeOff(index: number, date = '') {
    if (index === 0) setRound([])
    setNumber(index)
    setDay(date)
    setMode(date ? 'daily' : 'nine')
    setShots([])
    setClub(null)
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
    const played = [...shots, shot]
    setShots(played)
    setMoving(false)
    if (shot.sunk) {
      const scores = [...round, replay(played)]
      setRound(scores)
      setRecords(current => complete(current, scores, day, back))
      setDialog('finish')
      navigator.vibrate?.([12, 38, 12])
    } else {
      setClub(null)
      if (shot.penalty) notify(shot.events.at(-1)?.type === 'water' ? 'Water • +1 stroke • Dropped at bank' : 'Out of bounds • +1 stroke • Replay')
      else if (lie(h, shot.end) === 'Sand') notify('Bunker • Use a wedge to lift out')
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
        <div className="course" role="group" aria-label={courseName}>
          <span>State Mines</span>
          <button aria-pressed={!back} onClick={() => setBack(false)}>Front 9</button>
          <button aria-pressed={back} onClick={() => setBack(true)}>Back 9</button>
        </div>
        <button className="action" onClick={() => teeOff(0)}><Flag fill="currentColor" />Play 9 Holes<ArrowRight /></button>
        <button className="action secondary" onClick={() => teeOff(0, utcDay())}><CalendarDays />Daily Hole<ChevronRight /></button>
        <div className="records">
          <span><Trophy />Best: {bestScore ?? '—'}</span>
          <span><Flame />Streak: {streakCount}</span>
        </div>
      </section>
    </> : <>
      <Field key={`${mode}-${back}-${number}-${day}`} hole={h} start={ball} club={club} muted={records.muted}
        onNeedClub={() => notify('Tap a club below to start your swing')}
        blocked={!!dialog || moving} ghost={records.ghost ? best?.paths[shots.length] ?? null : null}
        onStrike={() => { setLiveDistance(metres(ball)); setMoving(true) }}
        onDistance={setLiveDistance} onFinish={finish} />
      <header>
        <button className="circle" aria-label="Menu" disabled={moving} onClick={() => setDialog('menu')}><Menu /></button>
        <div className="hud">
          <div><small>{daily ? 'Daily' : 'Hole'}</small><b>{daily ? <CalendarDays size={20} /> : `${holeNumber}/${back ? 18 : 9}`}</b></div>
          <div><small>Par</small><b>{h.par}</b></div>
          <div><small>Strokes</small><b>{strokes}</b></div>
          <div><small>To pin</small><b>{moving ? liveDistance : metres(ball)} m</b></div>
        </div>
        {sound}
      </header>
      <div className="side">
        <div className="wind" aria-label="Wind"><ArrowUpRight style={{ transform: `rotate(${Math.atan2(h.wind.y, h.wind.x) + Math.PI / 4 - heading(ball, h)}rad)` }} />
          {Math.round(distance(h.wind))} m/s</div>
        <button className="circle" aria-label="Ghost replay" aria-pressed={records.ghost}
          onClick={() => {
            setRecords({ ...records, ghost: !records.ghost })
            notify(records.ghost ? 'Ghost off' : !best ? 'Ghost on • Finish this hole to save a replay'
              : bestRound[number] && !daily ? 'Ghost on • Best round' : 'Ghost on • Best hole')
          }}><Ghost /></button>
        {!daily && <button className="circle" aria-label="Scorecard" disabled={moving} onClick={() => setDialog('card')}><TableProperties /></button>}
      </div>
      {notice.text && <Feedback key={notice.key} text={notice.text} />}
      <footer>
        <div className="hint">{moving ? 'Shot in play' : club
          ? <><ArrowDownUp size={18} /> Down for power · Up to hit</>
          : <>{surface} · Choose a club</>}</div>
        <div className="clubs" role="group" aria-label="Choose a club">{(Object.keys(clubs) as Club[]).map(name =>
          <button disabled={moving} key={name} aria-pressed={club === name}
            aria-label={`${name}, ${Math.round(range(name, surface))} m${recommended === name ? ', suggested' : ''}`}
            onClick={() => { setClub(name); setNotice(n => ({ ...n, text: '' })) }}>
            {recommended === name && <Star className="suggested" size={15} fill="currentColor" />}
            <ClubIcon name={name} />
            {name}<small>{Math.round(range(name, surface))} m</small>
          </button>)}</div>
      </footer>
    </>}
    {dialog === 'help' && <Help close={() => setDialog(null)} />}
    {dialog === 'menu' && <Dialog label="Menu" close={() => setDialog(null)}>
      <h2>{daily ? h.name : 'State Mines'}</h2>
      <p>{daily ? `${day} · UTC` : `Hole ${holeNumber} of 18`} · Par {h.par}</p>
      <button className="action" onClick={() => setDialog(null)}>Resume</button>
      <button className="action secondary" onClick={() => setDialog('help')}><CircleHelp /> How to play</button>
      <button className="link" onClick={home}><House /> End round</button>
    </Dialog>}
    {dialog === 'finish' && <Dialog label="Hole complete">
      {strokes < h.par && <Confetti />}
      <p className="eyebrow">{daily ? 'Daily Hole' : `Hole ${holeNumber}`} · {strokes} {strokes === 1 ? 'stroke' : 'strokes'} · Par {h.par}</p>
      <h2 className="result">{scoreName(strokes, h.par)}</h2>
      {daily ? <>
        <p>{streakCount} day streak · Resets at 00:00 UTC</p>
        <Share text={shareResult(h, day, shots)} />
        <button className="action" onClick={() => teeOff(0, utcDay())}>Play again</button>
        <button className="link" onClick={home}><House /> Home</button>
      </> : <>
        <p>{number === 8 ? `Round complete · ${total(round)} strokes` : `State Mines · ${Math.round(distance(h.tee))} m`}</p>
        <button className="action" onClick={() => number === 8 ? setDialog('card') : teeOff(number + 1)}>
          {number === 8 ? 'Final scorecard' : 'Next hole'} <ArrowRight />
        </button>
        {number !== 8 && <button className="link" onClick={() => setDialog('card')}><TableProperties /> Scorecard</button>}
      </>}
    </Dialog>}
    {dialog === 'card' && <Dialog label="Scorecard" close={() => setDialog(finished ? 'finish' : null)}>
      <Card round={round} holes={nine} />
      {round.length === 9 && <><p>Best round: {bestScore} strokes</p><button className="action" onClick={home}>Home</button></>}
    </Dialog>}
  </main>
}

createRoot(document.getElementById('root')!).render(<App />)

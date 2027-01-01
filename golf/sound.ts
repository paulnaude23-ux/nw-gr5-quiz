import type { Impact } from './physics'

let audio: AudioContext | undefined

// Only initialize or resume from a user gesture (required by mobile Safari).
export function unlock() {
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume().catch(() => {})
}

export function play(effect: Impact | 'strike' | 'click' | 'thud' | 'putt' | 'squawk' | 'whoosh') {
  if (!audio || audio.state !== 'running') return
  const ctx = audio
  const now = ctx.currentTime
  function envelope(source: AudioNode, delay: number, duration: number, volume: number) {
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, now + delay)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration)
    source.connect(gain).connect(ctx.destination)
  }
  function tone(from: number, to: number, duration: number, volume: number, delay = 0) {
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(from, now + delay)
    osc.frequency.exponentialRampToValueAtTime(to, now + delay + duration)
    envelope(osc, delay, duration, volume)
    osc.start(now + delay)
    osc.stop(now + delay + duration)
  }
  function noise(cutoff: number, duration: number, volume: number) {
    const buffer = ctx.createBuffer(1, Math.round(duration * ctx.sampleRate), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.frequency.value = cutoff
    source.connect(filter)
    envelope(filter, 0, duration, volume)
    source.start()
  }
  switch (effect) {
    case 'whoosh':
      noise(1800, 0.16, 0.22)
      tone(420, 180, 0.14, 0.08)
      break
    case 'strike':
      noise(8500, 0.074, 0.52)
      tone(2150, 650, 0.115, 0.26)
      tone(390, 95, 0.17, 0.32)
      break
    case 'click':
      noise(11000, 0.035, 0.6)
      tone(3400, 1500, 0.06, 0.3)
      tone(5200, 4800, 0.09, 0.08)
      tone(520, 160, 0.08, 0.22)
      break
    case 'thud':
      noise(650, 0.2, 0.7)
      tone(170, 55, 0.22, 0.55)
      tone(260, 110, 0.1, 0.2)
      break
    case 'putt': tone(870, 320, 0.09, 0.3); break
    case 'bounce': tone(185, 82, 0.09, 0.15); break
    case 'sand':
      noise(520, 0.22, 0.48)
      tone(96, 48, 0.16, 0.32)
      break
    case 'tree':
      noise(2400, 0.22, 0.45)
      tone(320, 140, 0.12, 0.3)
      break
    case 'out': tone(300, 92, 0.45, 0.19); break
    case 'water':
      noise(2400, 0.42, 0.55)
      noise(900, 0.28, 0.28)
      for (let i = 0; i < 7; i++) tone(420 + (i * 67 % 280), 1100, 0.08, 0.09, i * 0.03)
      break
    case 'pin': tone(2490, 2400, 0.33, 0.18); break
    case 'lip': tone(1800, 1500, 0.08, 0.2); tone(1200, 900, 0.1, 0.15, 0.06); break
    case 'squawk':
      for (let i = 0; i < 3; i++) { tone(720, 520, 0.16, 0.16, i * 0.2); tone(1080, 800, 0.14, 0.08, i * 0.2) }
      break
    case 'cup':
      for (const [i, note] of [820, 520, 640, 420, 560, 380].entries()) tone(note, note / 2, 0.09, 0.3, i * 0.055)
      tone(1320, 1320, 0.42, 0.14, 0.34)
      tone(1760, 1760, 0.4, 0.1, 0.44)
  }
}

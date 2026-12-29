export type Viewport = {
  width: number
  height: number
  screenWidth: number
  screenHeight: number
  visualScale: number
  touch: boolean
  mobile: boolean
}

// Phones in desktop-site mode lay pages out about 980px wide and shrink them to fit.
// Returns how much to enlarge the game so it is sized in the phone's own CSS pixels.
export function viewportScale(v: Viewport) {
  if ((!v.touch && !v.mobile) || v.width <= 0 || v.height <= 0) return 1
  const short = Math.min(v.screenWidth, v.screenHeight)
  const long = Math.max(v.screenWidth, v.screenHeight)
  const portrait = v.height >= v.width
  const device = portrait ? short : long
  if (short >= 240 && short < 600) {
    const scale = v.width / device
    return scale > 1.25 ? scale : 1
  }
  if (v.mobile && v.visualScale > 0 && v.visualScale < 0.8) {
    const real = v.width * v.visualScale
    if (real >= 240 && (portrait ? real : v.height * v.visualScale) < 600) return 1 / v.visualScale
  }
  if (v.mobile && portrait && v.width >= 800 && v.height / v.width >= 1.7) return v.width / 400
  return 1
}

export let uiScale = 1

export function fitViewport() {
  const html = document.documentElement
  const root = document.getElementById('root')!
  const update = () => {
    const width = html.clientWidth || innerWidth
    const height = html.clientHeight || innerHeight
    const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches
    const mobile = /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent)
      || (touch && /^Linux (arm|aarch64)/i.test(navigator.platform))
      || matchMedia('(pointer: coarse) and (hover: none)').matches
    uiScale = viewportScale({
      width, height, screenWidth: screen.width, screenHeight: screen.height,
      visualScale: visualViewport?.scale ?? 1, touch, mobile,
    })
    const w = width / uiScale
    const h = height / uiScale
    const scaled = uiScale !== 1
    root.style.width = scaled ? `${w}px` : ''
    root.style.height = scaled ? `${h}px` : ''
    root.style.transform = scaled ? `scale(${uiScale})` : ''
    root.style.transformOrigin = scaled ? '0 0' : ''
    html.classList.toggle('scaled', scaled)
    html.style.setProperty('--scale', String(uiScale))
    html.style.setProperty('--vw', uiScale === 1 ? '1vw' : `${w / 100}px`)
    html.style.setProperty('--vh', uiScale === 1 ? '1dvh' : `${h / 100}px`)
    html.classList.toggle('tall', w / h <= 4 / 5)
    html.classList.toggle('phone', w <= 560)
    html.classList.toggle('wide-short', h <= 560 && w > h)
    html.classList.toggle('short', h <= 670 && w <= h)
  }
  update()
  addEventListener('resize', update)
  addEventListener('orientationchange', update)
  visualViewport?.addEventListener('resize', update)
}

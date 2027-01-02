export type Quality = 'low' | 'medium' | 'high'
export type QualityChoice = Quality | 'auto'

const key = 'pocket-links.quality'

export function detectQuality(): Quality {
  if (typeof navigator === 'undefined') return 'medium'
  // Automated browsers stay on the light path so the course still loads.
  if (navigator.webdriver) return 'low'
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const cores = navigator.hardwareConcurrency || 4
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  if ((memory !== undefined && memory <= 3) || cores <= 4) return 'low'
  // A strong phone, including a current Galaxy, can take the full look.
  if (coarse && memory !== undefined && memory <= 4 && cores <= 6) return 'medium'
  if (coarse && cores <= 6) return 'medium'
  return 'high'
}

export function readQualityChoice(): QualityChoice {
  try {
    const stored = localStorage.getItem(key)
    if (stored === 'low' || stored === 'medium' || stored === 'high' || stored === 'auto') return stored
  } catch { /* Storage can be disabled. */ }
  return 'auto'
}

export function saveQualityChoice(choice: QualityChoice) {
  try { localStorage.setItem(key, choice) } catch { /* Session-only choice. */ }
}

export function resolveQuality(choice: QualityChoice): Quality {
  return choice === 'auto' ? detectQuality() : choice
}

export type Budget = {
  pixelRatio: number
  segments: number
  texture: number
  shadows: boolean
  shadowSize: number
  post: boolean
  trees: number
  cover: number
}

export function budget(quality: Quality): Budget {
  if (quality === 'low') return { pixelRatio: 1, segments: 96, texture: 384, shadows: false, shadowSize: 512, post: false, trees: 180, cover: 220 }
  if (quality === 'medium') return { pixelRatio: 1.25, segments: 148, texture: 768, shadows: true, shadowSize: 1024, post: false, trees: 520, cover: 340 }
  return { pixelRatio: 1.5, segments: 200, texture: 1024, shadows: true, shadowSize: 1536, post: true, trees: 900, cover: 440 }
}

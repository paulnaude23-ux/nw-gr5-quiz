import { area, greenGap, lie, type Hole } from './course.ts'

// Hole files store the outline, bunkers, water and the green slope.
// They do not include a surveyed elevation grid, so the mesh is built from that
// layout and the slope the putt already uses. Shot results stay on the flat sim.
export function terrainHeight(h: Hole, x: number, y: number) {
  const surface = lie(h, { x, y })
  const green = Math.max(0, 1 - greenGap(h, { x, y }) / 10)
  let z = roll(x, y) * (1 - green * 0.85)
  z += (h.slope.x * x + h.slope.y * y) * 0.07 * green
  if (surface === 'Sand') z -= 0.38
  else if (surface === 'Water') z -= 0.32
  else if (surface === 'Green') z += 0.03
  else if (surface === 'Tee') z += 0.05
  return z
}

function roll(x: number, y: number) {
  return Math.sin(x * 0.031 + y * 0.017) * 0.22
    + Math.sin(x * 0.011 - y * 0.023) * 0.16
    + Math.cos((x + y) * 0.007) * 0.1
}

export function courseBounds(h: Hole) {
  const [l, t, r, b] = area(h)
  const pad = 48
  return { left: l - pad, top: t - pad, right: r + pad, bottom: b + pad }
}

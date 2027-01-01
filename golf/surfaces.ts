import * as THREE from 'three'
import { lie, type Hole, type Point } from './course.ts'
import { courseBounds, sandGap, terrainHeight, waterGap } from './terrain.ts'
import type { Quality } from './quality.ts'

// Map order: green, fairway, rough, sand, cart path.
const tiles = ['green', 'fairway', 'rough', 'sand', 'path'] as const

export type CourseCover = {
  splatA: THREE.Texture
  splatB: THREE.Texture
  direction: THREE.Texture
  shore: THREE.Texture
  bounds: { left: number; top: number; right: number; bottom: number }
}

type Atlases = { diff: THREE.Texture[]; nor: THREE.Texture[]; rough: THREE.Texture[] }

export function loadSurfaceAtlases(base: string, done: (atlases: Atlases) => void) {
  const loader = new THREE.TextureLoader()
  const maps: Atlases = { diff: [], nor: [], rough: [] }
  let left = tiles.length * 3
  let failed = false
  tiles.forEach((name, index) => {
    for (const kind of ['diff', 'nor', 'rough'] as const) {
      loader.load(`${base}tex/${name}_${kind}.jpg`, texture => {
        texture.colorSpace = kind === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping
        texture.generateMipmaps = true
        texture.minFilter = THREE.LinearMipmapLinearFilter
        texture.magFilter = THREE.LinearFilter
        texture.anisotropy = 1
        maps[kind][index] = texture
        if (--left === 0 && !failed) done(maps)
      }, undefined, () => { failed = true })
    }
  })
}

export function buildCover(hole: Hole, size: number): CourseCover {
  const bounds = courseBounds(hole)
  const width = bounds.right - bounds.left
  const depth = bounds.bottom - bounds.top
  const w = size
  const h = Math.max(64, Math.round(size * depth / width))
  const metres = width / w
  const fairway = raster(hole, bounds, w, h, 'Fairway')
  const green = raster(hole, bounds, w, h, 'Green')
  const tee = raster(hole, bounds, w, h, 'Tee')
  const sand = raster(hole, bounds, w, h, 'Sand')
  const water = raster(hole, bounds, w, h, 'Water')
  const fairDist = distanceField(fairway, w, h)
  const greenDist = distanceField(green, w, h)
  const sandInside = distanceField(Uint8Array.from(sand, value => value ? 0 : 1), w, h)
  const sandOutside = distanceField(sand, w, h)
  const path = cartMask(hole, bounds, w, h, fairway, green, tee, sand, water, metres)
  const pathSoft = new Float32Array(path)
  blurScalar(pathSoft, w, h, 3)
  const wetness = new Float32Array(w * h)

  const a = new Float32Array(w * h * 4)
  const b = new Float32Array(w * h * 4)
  const collar = 6.4 / metres
  const fringe = 2.4 / metres
  const greenCollar = 6.2 / metres
  for (let i = 0; i < w * h; i++) {
    // Sand stays in the bowl and on the short inner face. The raised lip stays grass.
    const face = 0.85 / metres
    const bunkerFace = sand[i] ? 1 : Math.max(0, 1 - sandOutside[i] / face)
    const wet = bunkerFace > 0.2
      ? (sand[i]
        ? Math.max(0, 1 - sandInside[i] / Math.max(1, 5.2 / metres))
        : Math.max(0, 1 - sandOutside[i] / Math.max(1, 0.45 / metres)) * 0.8)
      : 0
    let fair = fairway[i]
    const fairCut = !fairway[i] && !green[i] && !sand[i] && !tee[i] && fairDist[i] < collar ? 1 - fairDist[i] / collar : 0
    const greenCut = !green[i] && !fairway[i] && !sand[i] && !tee[i] && greenDist[i] > fringe * 0.35 && greenDist[i] < greenCollar
      ? 1 - (greenDist[i] - fringe * 0.35) / Math.max(0.001, greenCollar - fringe * 0.35) : 0
    let cut = Math.max(fairCut, greenCut)
    let rough = !fairway[i] && !green[i] && !sand[i] && !tee[i] && !water[i] ? 1 : 0
    let putting = green[i]
    let apron = !green[i] && !sand[i] && greenDist[i] < fringe ? 1 - greenDist[i] / fringe : 0
    let bunker = bunkerFace
    let box = tee[i]
    let cart = path[i] && !fairway[i] && !green[i] && !sand[i] && !tee[i] ? path[i] : 0
    if (bunkerFace) { rough *= 1 - bunkerFace; cut *= 1 - bunkerFace; apron *= 1 - bunkerFace }
    if (cart) { rough *= 1 - cart; cut *= 1 - cart }
    if (apron) { rough *= 1 - apron; cut *= 1 - apron; fair *= 1 - apron }
    if (cut) rough *= 1 - cut
    if (water[i]) { fair = cut = rough = putting = apron = bunker = box = cart = 0; rough = 0.15 }
    a[i * 4] = fair
    a[i * 4 + 1] = cut
    a[i * 4 + 2] = rough
    a[i * 4 + 3] = putting
    b[i * 4] = apron
    b[i * 4 + 1] = bunker
    b[i * 4 + 2] = box
    b[i * 4 + 3] = cart
    wetness[i] = bunker ? wet : 0
  }
  const sandKeep = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) sandKeep[i] = b[i * 4 + 1]
  blur(a, w, h, 4)
  blur(b, w, h, 4)
  // Keep the bunker face sandy after the broad edge blur. The raised lip outside it stays grass.
  for (let i = 0; i < w * h; i++) {
    const metresOut = sand[i] ? 0 : sandOutside[i] * metres
    const lipGrass = sand[i] ? 1 : metresOut <= 0.4 ? 1 : metresOut >= 1.15 ? 0 : 1 - (metresOut - 0.4) / 0.75
    const sandWeight = Math.min(Math.max(b[i * 4 + 1], sandKeep[i]), lipGrass)
    b[i * 4 + 1] = sandWeight
    const others = a[i * 4] + a[i * 4 + 1] + a[i * 4 + 2] + a[i * 4 + 3] + b[i * 4] + b[i * 4 + 2] + b[i * 4 + 3]
    if (sandWeight <= 0.02) {
      if (!sand[i] && metresOut < 2.4 && others > 0.001 && others < 0.98) {
        const scale = 1 / others
        a[i * 4] *= scale
        a[i * 4 + 1] *= scale
        a[i * 4 + 2] *= scale
        a[i * 4 + 3] *= scale
        b[i * 4] *= scale
        b[i * 4 + 2] *= scale
        b[i * 4 + 3] *= scale
      } else if (!sand[i] && metresOut < 2.4 && others <= 0.001) a[i * 4 + 2] = 1
      continue
    }
    const keep = 1 - sandWeight
    if (others > 0.001) {
      const scale = keep / others
      a[i * 4] *= scale
      a[i * 4 + 1] *= scale
      a[i * 4 + 2] *= scale
      a[i * 4 + 3] *= scale
      b[i * 4] *= scale
      b[i * 4 + 2] *= scale
      b[i * 4 + 3] *= scale
    } else {
      a[i * 4 + 2] = keep
    }
  }
  // The cart path is only a couple of metres wide, so restore it after the broad blur
  // and keep grass weights from bleeding back across the asphalt.
  for (let i = 0; i < w * h; i++) {
    const cart = pathSoft[i]
    b[i * 4 + 3] = cart
    if (cart <= 0.02) continue
    const keep = 1 - cart
    a[i * 4] *= keep
    a[i * 4 + 1] *= keep
    a[i * 4 + 2] *= keep
    a[i * 4 + 3] *= keep
    b[i * 4] *= keep
    b[i * 4 + 1] *= keep
    b[i * 4 + 2] *= keep
  }
  const direction = directionMap(hole, bounds, w, h, wetness)
  // Shorelines need a finer mask than the splat, or the water edge turns into stairs.
  const shoreW = Math.max(w, 960)
  const shoreH = Math.max(h, Math.round(shoreW * depth / width))
  const shore = shoreMap(raster(hole, bounds, shoreW, shoreH, 'Water'), shoreW, shoreH)
  return {
    splatA: dataTexture(a, w, h),
    splatB: dataTexture(b, w, h),
    direction,
    shore,
    bounds,
  }
}

function raster(hole: Hole, bounds: ReturnType<typeof courseBounds>, w: number, h: number, surface: string) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')!
  const width = bounds.right - bounds.left
  const depth = bounds.bottom - bounds.top
  const X = (x: number) => (x - bounds.left) / width * w
  const Y = (y: number) => (y - bounds.top) / depth * h
  c.fillStyle = '#000'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#fff'
  const ring = (points: number[]) => {
    c.beginPath()
    for (let i = 0; i < points.length; i += 2) {
      const x = X(points[i]), y = Y(points[i + 1])
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.closePath()
    c.fill()
  }
  const oval = (x: number, y: number, rx: number, ry: number, angle: number) => {
    c.beginPath()
    c.ellipse(X(x), Y(y), rx / width * w, ry / depth * h, angle, 0, Math.PI * 2)
    c.fill()
  }
  if (hole.map) {
    const shapes = surface === 'Fairway' ? hole.map.fairway
      : surface === 'Green' ? hole.map.green
      : surface === 'Tee' ? hole.map.tees
      : surface === 'Sand' ? hole.map.sand
      : hole.map.water
    for (const shape of shapes) ring(shape.points)
  } else if (surface === 'Fairway') {
    for (const [x, y, r] of hole.fairway) oval(x, y, r, r, 0)
  } else if (surface === 'Green') oval(0, 1, 15, 12, -0.25)
  else if (surface === 'Tee') oval(hole.tee.x, hole.tee.y, 7, 4, 0)
  else if (surface === 'Sand') for (const sand of hole.sand) oval(sand[0], sand[1], sand[2], sand[3], sand[4])
  else if (surface === 'Water') for (const water of hole.water) oval(water[0], water[1], water[2], water[3], water[4])
  const data = c.getImageData(0, 0, w, h).data
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4] > 127 ? 1 : 0
  return mask
}

function distanceField(mask: Uint8Array, w: number, h: number) {
  const dist = new Float32Array(w * h)
  for (let i = 0; i < dist.length; i++) dist[i] = mask[i] ? 0 : 1e6
  const step = (x: number, y: number, dx: number, dy: number, cost: number) => {
    const nx = x + dx, ny = y + dy
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return
    dist[y * w + x] = Math.min(dist[y * w + x], dist[ny * w + nx] + cost)
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    step(x, y, -1, 0, 1); step(x, y, 0, -1, 1); step(x, y, -1, -1, 1.414); step(x, y, 1, -1, 1.414)
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    step(x, y, 1, 0, 1); step(x, y, 0, 1, 1); step(x, y, 1, 1, 1.414); step(x, y, -1, 1, 1.414)
  }
  return dist
}

function cartMask(
  hole: Hole, bounds: ReturnType<typeof courseBounds>, w: number, h: number,
  fairway: Uint8Array, green: Uint8Array, tee: Uint8Array, sand: Uint8Array, water: Uint8Array, metres: number,
) {
  const mask = new Float32Array(w * h)
  const route = hole.map?.route?.length ? hole.map.route : [{ x: 0, y: 0 }, hole.tee]
  const width = bounds.right - bounds.left
  const depth = bounds.bottom - bounds.top
  const half = 2.15
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len, ny = dx / len
    const steps = Math.max(2, Math.ceil(len / Math.max(metres, 0.6)))
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const cx = a.x + dx * t + nx * 18
      const cy = a.y + dy * t + ny * 18
      const px = Math.round((cx - bounds.left) / width * w)
      const py = Math.round((cy - bounds.top) / depth * h)
      const reach = Math.ceil(half / metres) + 1
      for (let oy = -reach; oy <= reach; oy++) for (let ox = -reach; ox <= reach; ox++) {
        const x = px + ox, y = py + oy
        if (x < 0 || y < 0 || x >= w || y >= h) continue
        const at = y * w + x
        if (fairway[at] || green[at] || tee[at] || sand[at] || water[at]) continue
        const wx = bounds.left + (x + 0.5) / w * width
        const wy = bounds.top + (y + 0.5) / h * depth
        const gap = Math.hypot(wx - cx, wy - cy)
        mask[at] = Math.max(mask[at], Math.max(0, 1 - gap / half))
      }
    }
  }
  return mask
}

function directionMap(hole: Hole, bounds: ReturnType<typeof courseBounds>, w: number, h: number, wetness: Float32Array) {
  const route = hole.map?.route?.length ? [...hole.map.route].reverse() : [hole.tee, { x: 0, y: 0 }]
  const data = new Uint8Array(w * h * 4)
  const width = bounds.right - bounds.left
  const depth = bounds.bottom - bounds.top
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = { x: bounds.left + (x + 0.5) / w * width, y: bounds.top + (y + 0.5) / h * depth }
    const dir = nearestDir(route, p)
    const i = (y * w + x) * 4
    data[i] = Math.round((dir.x * 0.5 + 0.5) * 255)
    data[i + 1] = Math.round((dir.y * 0.5 + 0.5) * 255)
    data[i + 2] = Math.round(wetness[y * w + x] * 255)
    data[i + 3] = 255
  }
  const texture = new THREE.DataTexture(data, w, h)
  texture.flipY = false
  texture.needsUpdate = true
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  return texture
}

function nearestDir(route: Point[], p: Point) {
  let best = Infinity
  let dir = { x: 0, y: -1 }
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const len = dx * dx + dy * dy
    const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0
    const gap = Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t))
    if (gap < best) {
      best = gap
      const span = Math.hypot(dx, dy) || 1
      dir = { x: dx / span, y: dy / span }
    }
  }
  return dir
}

function shoreMap(water: Uint8Array, w: number, h: number) {
  const data = new Uint8Array(w * h * 4)
  const reach = 7
  const land = new Uint8Array(w * h)
  const cover = new Float32Array(w * h)
  for (let i = 0; i < land.length; i++) {
    land[i] = water[i] ? 0 : 1
    cover[i] = water[i]
  }
  blurScalar(cover, w, h, 4)
  const inward = distanceField(land, w, h)
  const outward = distanceField(water, w, h)
  for (let i = 0; i < w * h; i++) {
    const gap = water[i] ? inward[i] : outward[i]
    const edge = Math.max(0, 1 - gap / (reach + 5))
    data[i * 4] = Math.round(edge * 255)
    data[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, cover[i])) * 255)
    data[i * 4 + 3] = 255
  }
  const texture = new THREE.DataTexture(data, w, h)
  texture.flipY = false
  texture.needsUpdate = true
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  return texture
}

function blurScalar(data: Float32Array, w: number, h: number, radius: number) {
  const copy = new Float32Array(data.length)
  for (let pass = 0; pass < 2; pass++) {
    copy.set(data)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sum = 0, n = 0
      for (let o = -radius; o <= radius; o++) {
        const xx = pass === 0 ? x + o : x
        const yy = pass === 0 ? y : y + o
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        sum += copy[yy * w + xx]
        n++
      }
      data[y * w + x] = sum / Math.max(1, n)
    }
  }
}

function blur(data: Float32Array, w: number, h: number, radius: number) {
  const copy = new Float32Array(data.length)
  for (let pass = 0; pass < 2; pass++) {
    copy.set(data)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      for (let k = 0; k < 4; k++) {
        let sum = 0, n = 0
        for (let o = -radius; o <= radius; o++) {
          const xx = pass === 0 ? x + o : x
          const yy = pass === 0 ? y : y + o
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          sum += copy[(yy * w + xx) * 4 + k]
          n++
        }
        data[(y * w + x) * 4 + k] = sum / Math.max(1, n)
      }
    }
  }
}

function dataTexture(weights: Float32Array, w: number, h: number) {
  const data = new Uint8Array(w * h * 4)
  for (let i = 0; i < data.length; i++) data[i] = Math.round(Math.max(0, Math.min(1, weights[i])) * 255)
  const texture = new THREE.DataTexture(data, w, h)
  texture.flipY = false
  texture.needsUpdate = true
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  return texture
}

export function terrainMaterial(cover: CourseCover) {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0 })
  material.userData.cover = cover
  material.onBeforeCompile = shader => {
    const atlases = material.userData.atlases as Atlases | undefined
    const blank = blankMaps()
    shader.uniforms.uDiff = { value: atlases?.diff ?? blank }
    shader.uniforms.uNor = { value: atlases?.nor ?? blank }
    shader.uniforms.uRough = { value: atlases?.rough ?? blank }
    shader.uniforms.uSplatA = { value: cover.splatA }
    shader.uniforms.uSplatB = { value: cover.splatB }
    shader.uniforms.uDir = { value: cover.direction }
    shader.uniforms.uShore = { value: cover.shore }
    shader.uniforms.uBounds = { value: new THREE.Vector4(cover.bounds.left, cover.bounds.top, cover.bounds.right - cover.bounds.left, cover.bounds.bottom - cover.bounds.top) }
    material.userData.shader = shader
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCourse;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCourse = vec3(position.x, position.y, -position.z);\nvUp = normal.y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vCourse;
        varying float vUp;
        uniform sampler2D uDiff[5];
        uniform sampler2D uNor[5];
        uniform sampler2D uRough[5];
        uniform sampler2D uSplatA;
        uniform sampler2D uSplatB;
        uniform sampler2D uDir;
        uniform sampler2D uShore;
        uniform vec4 uBounds;
        vec3 sampleDiff(int index, vec2 uv) {
          if (index == 0) return texture2D(uDiff[0], uv).rgb;
          if (index == 1) return texture2D(uDiff[1], uv).rgb;
          if (index == 2) return texture2D(uDiff[2], uv).rgb;
          if (index == 3) return texture2D(uDiff[3], uv).rgb;
          return texture2D(uDiff[4], uv).rgb;
        }
        vec3 sampleNor(int index, vec2 uv) {
          if (index == 0) return texture2D(uNor[0], uv).rgb;
          if (index == 1) return texture2D(uNor[1], uv).rgb;
          if (index == 2) return texture2D(uNor[2], uv).rgb;
          if (index == 3) return texture2D(uNor[3], uv).rgb;
          return texture2D(uNor[4], uv).rgb;
        }
        float sampleRough(int index, vec2 uv) {
          if (index == 0) return texture2D(uRough[0], uv).r;
          if (index == 1) return texture2D(uRough[1], uv).r;
          if (index == 2) return texture2D(uRough[2], uv).r;
          if (index == 3) return texture2D(uRough[3], uv).r;
          return texture2D(uRough[4], uv).r;
        }
        vec3 groundAlbedo(vec2 world, float scale, int index) {
          vec3 c = sampleDiff(index, world * scale);
          float luma = dot(c, vec3(0.299, 0.587, 0.114));
          c = clamp(mix(vec3(luma), c, 1.08), 0.0, 1.0);
          // A small contrast lift keeps blade gaps readable after mip filtering.
          return clamp((c - 0.5) * 1.12 + 0.5, 0.0, 1.0);
        }
        vec2 coverUv() {
          return vec2((vCourse.x - uBounds.x) / uBounds.z, (vCourse.z - uBounds.y) / uBounds.w);
        }
      `)
      .replace('#include <map_fragment>', `
        vec2 uvCover = coverUv();
        vec4 splatA = texture2D(uSplatA, uvCover);
        vec4 splatB = texture2D(uSplatB, uvCover);
        float wGreen = splatA.a;
        float wFair = splatA.r;
        float wCut = splatA.g;
        float wRough = splatA.b;
        float wFringe = splatB.r;
        float wSand = splatB.g;
        float wTee = splatB.b;
        float wCart = smoothstep(0.02, 0.55, splatB.a) * (1.0 - wSand);
        wGreen *= 1.0 - wCart; wFair *= 1.0 - wCart; wCut *= 1.0 - wCart; wRough *= 1.0 - wCart;
        wFringe *= 1.0 - wCart; wTee *= 1.0 - wCart;
        float wSum = max(0.001, wGreen + wFair + wCut + wRough + wFringe + wSand + wTee + wCart);
        wGreen /= wSum; wFair /= wSum; wCut /= wSum; wRough /= wSum; wFringe /= wSum; wSand /= wSum; wTee /= wSum; wCart /= wSum;
        vec2 world = vCourse.xz;
        float wall = smoothstep(0.18, 0.55, 1.0 - clamp(vUp, 0.0, 1.0));
        // Steep bunker faces see the photo from the side, otherwise the top-down tile stretches into pale streaks.
        vec2 side = vec2(vCourse.y * 0.72, world.x * 0.58 + world.y * 0.2);
        // Sample only the surfaces that cover this pixel. Fetching every map on every fragment drops the frame rate.
        vec3 albGreen = vec3(0.0);
        vec3 albFair = vec3(0.0);
        vec3 albRough = vec3(0.0);
        vec3 albSand = vec3(0.0);
        vec3 albPath = vec3(0.0);
        vec3 albTee = vec3(0.0);
        vec3 albCut = vec3(0.0);
        if (wGreen + wFringe + wTee > 0.02) {
          albGreen = groundAlbedo(world, 1.05, 0);
          if (wall > 0.01) albGreen = mix(albGreen, sampleDiff(0, side * 1.05), wall);
          albGreen *= vec3(0.96, 1.0, 0.92);
          albTee = groundAlbedo(world, 0.7, 0) * vec3(1.02, 1.04, 0.9);
        }
        if (wFair + wCut + wFringe > 0.02) {
          albFair = groundAlbedo(world, 0.58, 1);
          if (wall > 0.01) albFair = mix(albFair, sampleDiff(1, side * 0.58), wall);
          albFair *= vec3(1.0, 1.0, 0.96);
        }
        if (wRough + wCut > 0.02) {
          albRough = groundAlbedo(world, 0.38, 2);
          if (wall > 0.01) albRough = mix(albRough, sampleDiff(2, side * 0.38), wall);
          albRough *= vec3(0.94, 0.98, 0.88);
        }
        if (wSand > 0.02) {
          vec3 sandTop = groundAlbedo(world, 0.82, 3);
          // Turn the wall sample so the sand grain runs across the face, not down it.
          if (wall > 0.01) sandTop = mix(sandTop, sampleDiff(3, vec2(vCourse.y * 0.55, world.x * 0.42 + world.y * 0.16)), wall);
          albSand = sandTop * vec3(1.12, 1.04, 0.86);
        }
        if (wCart > 0.02) {
          albPath = groundAlbedo(world, 0.9, 4) * vec3(0.92, 0.93, 0.94);
          float chip = sampleDiff(4, world * 3.2).r;
          albPath *= 0.88 + chip * 0.18;
        }
        if (wCut > 0.02) {
          vec3 cutPhoto = groundAlbedo(world, 0.5, 1);
          if (wall > 0.01) cutPhoto = mix(cutPhoto, sampleDiff(1, side * 0.5), wall);
          albCut = mix(cutPhoto, albRough, 0.32) * vec3(1.14, 1.1, 0.86);
        }
        vec3 albFringe = mix(albGreen, albFair, 0.45) * vec3(1.0, 1.02, 0.92);
        vec3 albedo = albGreen * wGreen + albFair * wFair + albCut * wCut + albRough * wRough + albFringe * wFringe + albSand * wSand + albTee * wTee + albPath * wCart;
        float macro = 0.96 + 0.06 * sin(world.x * 0.031 + world.y * 0.017) * sin(world.y * 0.027 - world.x * 0.013);
        albedo *= macro;
        albedo *= mix(1.0, 0.78, wall * (1.0 - wSand));
        vec2 mowDir = texture2D(uDir, uvCover).rg * 2.0 - 1.0;
        mowDir = normalize(mowDir + vec2(0.0001));
        float along = dot(world, mowDir);
        float across = dot(world, vec2(-mowDir.y, mowDir.x));
        float viewDist = length(cameraPosition - vec3(vCourse.x, vCourse.y, -vCourse.z));
        float bandFade = 1.0 - smoothstep(70.0, 190.0, viewDist);
        // Soft sine bands. A hard smoothstep turns the mowing into painted stripes.
        float fairBand = 0.5 + 0.5 * sin(along * 0.58 + sin(across * 0.016) * 0.62);
        float greenBand = 0.5 + 0.5 * sin(along * 0.96 + sin(across * 0.02) * 0.45);
        albedo *= mix(1.0, mix(0.86, 1.09, fairBand), (wFair + wTee * 0.4 + wCut * 0.16) * bandFade);
        albedo *= mix(1.0, mix(0.86, 1.1, greenBand), (wGreen + wFringe * 0.14) * bandFade);
        float flatSand = 1.0 - wall;
        float wet = texture2D(uDir, uvCover).b * smoothstep(0.08, 0.5, wSand);
        albedo *= mix(vec3(1.0), vec3(0.34, 0.27, 0.18), smoothstep(0.02, 0.48, wet));
        float sandRim = smoothstep(0.12, 0.42, wSand) * (1.0 - smoothstep(0.62, 0.94, wSand));
        albedo *= mix(vec3(1.0), vec3(0.62, 0.54, 0.4), sandRim * 0.55);
        vec2 shoreLand = texture2D(uShore, uvCover).rg;
        float bankWet = smoothstep(0.08, 0.72, shoreLand.r) * (1.0 - smoothstep(0.42, 0.78, shoreLand.g));
        albedo *= mix(vec3(1.0), vec3(0.62, 0.7, 0.52), bankWet * (1.0 - wSand));
        float sandMask = smoothstep(0.42, 0.8, wSand) * flatSand;
        float rake = sin(dot(world, vec2(0.86, 0.51)) * 7.4 + sin(across * 0.35) * 0.8);
        albedo *= 1.0 - max(0.0, rake) * 0.08 * sandMask * (1.0 - wet * 0.55);
        albedo *= 1.0 + min(0.0, rake) * 0.035 * sandMask;
        diffuseColor.rgb *= albedo;
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        float rGreen = wGreen + wTee > 0.02 ? sampleRough(0, vCourse.xz * 1.05) : 1.0;
        float rFair = wFair + wCut + wFringe > 0.02 ? sampleRough(1, vCourse.xz * 0.58) : 1.0;
        float rRough = wRough > 0.02 ? sampleRough(2, vCourse.xz * 0.38) : 1.0;
        float rSand = wSand > 0.02 ? sampleRough(3, vCourse.xz * 0.82) : 1.0;
        float rPath = wCart > 0.02 ? sampleRough(4, vCourse.xz * 0.9) : 1.0;
        roughnessFactor *= rGreen * wGreen + rFair * (wFair + wTee + wCut + wFringe) + rRough * wRough + rSand * wSand + rPath * wCart;
        roughnessFactor = mix(roughnessFactor, 0.55, wet);
        roughnessFactor = mix(roughnessFactor, 0.94, wSand * 0.9);
        roughnessFactor = mix(roughnessFactor, 0.7, wCart * 0.45);
        roughnessFactor *= mix(1.0, mix(0.96, 1.04, greenBand), wGreen * bandFade);
        roughnessFactor *= mix(1.0, mix(0.95, 1.05, fairBand), wFair * bandFade);
        // Grass photos include dark blade gaps. Keep the surface rough so those gaps do not flash as pale streaks.
        float grassW = clamp(wGreen + wFair + wCut + wRough + wFringe + wTee, 0.0, 1.0);
        roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.9), grassW);
      `)
      .replace('#include <normal_fragment_maps>', `
        vec2 nSide = vec2(vCourse.y * 0.72, vCourse.x * 0.58 + vCourse.z * 0.2);
        vec3 nGreen = vec3(0.0);
        vec3 nFair = vec3(0.0);
        vec3 nRough = vec3(0.0);
        if (wGreen + wTee + wFringe > 0.02) {
          nGreen = sampleNor(0, vCourse.xz * 1.05).xyz * 2.0 - 1.0;
          if (wall > 0.01) nGreen = mix(nGreen, sampleNor(0, nSide * 1.05).xyz * 2.0 - 1.0, wall);
        }
        if (wFair + wTee + wCut + wFringe > 0.02) {
          nFair = sampleNor(1, vCourse.xz * 0.58).xyz * 2.0 - 1.0;
          if (wall > 0.01) nFair = mix(nFair, sampleNor(1, nSide * 0.58).xyz * 2.0 - 1.0, wall);
        }
        if (wRough + wCut > 0.02) {
          nRough = sampleNor(2, vCourse.xz * 0.38).xyz * 2.0 - 1.0;
          if (wall > 0.01) nRough = mix(nRough, sampleNor(2, nSide * 0.38).xyz * 2.0 - 1.0, wall);
        }
        vec3 nSand = vec3(0.0);
        if (wSand > 0.02) {
          nSand = sampleNor(3, vCourse.xz * 0.82).xyz * 2.0 - 1.0;
          if (wall > 0.01) nSand = mix(nSand, sampleNor(3, vec2(vCourse.y * 0.55, vCourse.x * 0.42 + vCourse.z * 0.16)).xyz * 2.0 - 1.0, wall);
        }
        vec3 nPath = vec3(0.0);
        if (wCart > 0.02) {
          nPath = sampleNor(4, vCourse.xz * 0.9).xyz * 2.0 - 1.0;
          float pathGrain = sampleDiff(4, vCourse.xz * 1.1).r;
          nPath.xy += vec2(pathGrain - 0.5, sampleDiff(4, vCourse.xz * 1.1 + 0.17).g - 0.5) * 0.4;
        }
        float flatness = smoothstep(0.42, 0.82, normal.y);
        vec3 nTex = nGreen * wGreen + nFair * (wFair + wTee + wCut * 0.8 + wFringe) + nRough * (wRough + wCut * 0.2) + nSand * wSand * mix(0.42, 0.18, wall) + nPath * wCart * 1.15;
        float rakePhase = dot(vCourse.xz, vec2(0.86, 0.51)) * 7.6;
        nTex.x += cos(rakePhase) * 0.22 * sandMask * (1.0 - wet * 0.55);
        nTex.y += sin(rakePhase) * 0.05 * sandMask * (1.0 - wet * 0.55);
        nTex *= mix(0.62, 1.15, flatness);
        float roll = (fairBand - 0.5) * (wFair + wTee * 0.4) + (greenBand - 0.5) * wGreen * 0.35;
        float detail = mix(1.15, 0.58, smoothstep(18.0, 90.0, viewDist)) * mix(1.0, 0.4, wall);
        normal = normalize(normal + vec3(nTex.x, 0.0, -nTex.y) * detail + vec3(-mowDir.x, 0.0, mowDir.y) * roll * 0.08);
      `)
  }
  material.customProgramCacheKey = () => 'course-terrain-pbr-v18'
  return material
}

export function applyAtlases(material: THREE.MeshStandardMaterial, atlases: Atlases) {
  const shader = material.userData.shader as { uniforms: Record<string, { value: unknown }> } | undefined
  material.userData.atlases = atlases
  material.needsUpdate = true
  if (!shader) return
  shader.uniforms.uDiff.value = atlases.diff
  shader.uniforms.uNor.value = atlases.nor
  shader.uniforms.uRough.value = atlases.rough
}

function blankMaps() {
  const blank = blankTexture()
  return [blank, blank, blank, blank, blank]
}

export function bindAtlasesWhenReady(material: THREE.MeshStandardMaterial, atlases: Atlases) {
  const tryBind = () => {
    if (material.userData.shader) applyAtlases(material, atlases)
    else requestAnimationFrame(tryBind)
  }
  tryBind()
}

export function makeGrass(hole: Hole, quality: Quality) {
  const count = quality === 'low' ? 900 : quality === 'medium' ? 1800 : 2800
  const geometry = bladeGeometry()
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.9, metalness: 0, side: THREE.DoubleSide, vertexColors: true,
    envMapIntensity: 0.08,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = { value: material.userData.time ?? 0 }
    shader.uniforms.uWind = { value: new THREE.Vector2(hole.wind.x, hole.wind.y) }
    material.userData.shader = shader
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec2 uWind;\nvarying float vBlade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vBlade = uv.y;
        vec3 grassWorld = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float grassDist = length(cameraPosition - grassWorld);
        vFade = 1.0 - smoothstep(8.0, 24.0, grassDist);
        float phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21 + position.x * 4.0;
        float gust = 0.68 + 0.32 * sin(uTime * 0.55 + phase * 0.35);
        float sway = sin(uTime * 1.35 + phase) * 0.85 + sin(uTime * 2.2 + phase * 1.7) * 0.28;
        transformed.x += (uWind.x * 0.05 + sway * 0.09) * gust * vBlade * vBlade;
        transformed.z += (-uWind.y * 0.05 + sway * 0.05) * gust * vBlade * vBlade;
        transformed.y -= abs(sway) * 0.014 * vBlade * vBlade;
        transformed.y *= mix(0.05, 1.0, vFade);
      `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBlade;\nvarying float vFade;')
      .replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.52));
      `)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        if (vFade < 0.04) discard;
        diffuseColor.rgb *= mix(vec3(0.8, 0.9, 0.6), vec3(0.92, 1.0, 0.68), vBlade);
      `)
  }
  material.customProgramCacheKey = () => 'course-grass-blades-v11'
  const mesh = new THREE.InstancedMesh(geometry, material, count)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  mesh.userData.hole = hole
  mesh.userData.capacity = count
  mesh.userData.anchor = { x: 1e9, y: 1e9 }
  return mesh
}

function bladeGeometry() {
  const positions: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  // Short, narrow blades sit in the rough photo instead of covering it.
  const blades = 5
  for (let blade = 0; blade < blades; blade++) {
    const yaw = blade * 2.399 + (blade % 3) * 0.4
    const sideX = Math.cos(yaw), sideZ = Math.sin(yaw)
    const lean = 0.012 + (blade % 4) * 0.006
    const leanX = Math.sin(yaw * 1.7) * lean
    const leanZ = Math.cos(yaw * 1.3) * lean
    const tall = 0.105 + (blade % 5) * 0.01
    const wide = 0.0044 + (blade % 3) * 0.0008
    const ox = Math.cos(blade * 1.7) * 0.028
    const oz = Math.sin(blade * 2.1) * 0.028
    const base = positions.length / 3
    const rows = [0, 0.34, 0.68, 1]
    for (const t of rows) {
      const w = wide * (1 - t * 0.82)
      const y = tall * t * (1 - t * 0.08)
      const bend = t * t
      positions.push(
        ox + leanX * bend - sideX * w, y, oz + leanZ * bend - sideZ * w,
        ox + leanX * bend + sideX * w, y, oz + leanZ * bend + sideZ * w,
      )
      uvs.push(0, t, 1, t)
      const shade = 0.84 + t * 0.18
      colors.push(0.34 * shade, 0.48 * shade, 0.18 * shade, 0.4 * shade, 0.54 * shade, 0.2 * shade)
    }
    for (let row = 0; row < rows.length - 1; row++) {
      const i0 = base + row * 2
      indices.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function placeGrass(mesh: THREE.InstancedMesh, hole: Hole, x: number, y: number, ballX = x, ballY = y) {
  const anchor = mesh.userData.anchor as Point
  if (Math.hypot(anchor.x - x, anchor.y - y) < 1.2) return
  anchor.x = x
  anchor.y = y
  const dummy = new THREE.Object3D()
    const reach = 30
  let n = 0
  const count = mesh.userData.capacity as number
  mesh.count = count
  for (let i = 0; i < count * 10 && n < count; i++) {
    const a = hash(i, x) * Math.PI * 2
    const r = Math.pow(hash(i, y + 3), 0.55) * reach
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    if (lie(hole, { x: px, y: py }) !== 'Rough') continue
    if (waterGap(hole, { x: px, y: py }) < 2.4) continue
    if (onCartPath(hole, px, py)) continue
    const collar = mownCollar(hole, px, py)
    if (collar < 0.22) continue
    if (Math.hypot(px - ballX, py - ballY) < 0.32) continue
    const fade = Math.max(0, 1 - r / reach)
    const thin = fade * fade * (3 - 2 * fade) * collar
    if (thin < 0.16 || hash(i, 11) > thin * 0.72) continue
    dummy.position.set(px, terrainHeight(hole, px, py) - 0.008, -py)
    dummy.rotation.set((hash(i, 6) - 0.5) * 0.12, hash(i, 9) * Math.PI, (hash(i, 8) - 0.5) * 0.1)
    const tall = (0.92 + hash(i, 4) * 0.34) * (0.4 + thin * 0.6) * (0.62 + collar * 0.38)
    dummy.scale.set(0.9 + hash(i, 2) * 0.28, Math.max(0.04, tall), 0.9 + hash(i, 5) * 0.28)
    dummy.updateMatrix()
    mesh.setMatrixAt(n, dummy.matrix)
    const shade = 0.9 + hash(i, 13) * 0.12
    mesh.setColorAt(n, new THREE.Color(shade * 0.88, shade * 0.98, shade * 0.68))
    n++
  }
  mesh.count = n
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
}

function mownCollar(hole: Hole, x: number, y: number) {
  let nearest = 9
  for (const [dx, dy] of [[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2], [6.4, 0], [-6.4, 0], [0, 6.4], [0, -6.4]] as const) {
    const surface = lie(hole, { x: x + dx, y: y + dy })
    if (surface === 'Fairway' || surface === 'Green' || surface === 'Tee' || surface === 'Sand') {
      nearest = Math.min(nearest, Math.hypot(dx, dy))
    }
  }
  if (nearest <= 2.2) return 0
  if (nearest >= 6.4) return 1
  const t = (nearest - 2.2) / 4.2
  return t * t * (3 - 2 * t)
}

export function swayGrass(mesh: THREE.InstancedMesh, time: number) {
  const material = mesh.material as THREE.MeshStandardMaterial
  material.userData.time = time
  const shader = material.userData.shader as { uniforms: { uTime: { value: number } } } | undefined
  if (shader) shader.uniforms.uTime.value = time
}

export function waterMaterial(cover: CourseCover) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShore: { value: cover.shore },
      uSky: { value: blankTexture() },
      uHasSky: { value: 0 },
      uBounds: { value: new THREE.Vector4(cover.bounds.left, cover.bounds.top, cover.bounds.right - cover.bounds.left, cover.bounds.bottom - cover.bounds.top) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying vec2 vHole;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vHole = vec2(world.x, -world.z);
        world.y += sin(vHole.x * 0.55 + uTime * 1.25) * 0.028 + cos(vHole.y * 0.48 - uTime * 1.05) * 0.022
          + sin((vHole.x * 1.3 + vHole.y) * 1.15 + uTime * 1.8) * 0.01;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uShore;
      uniform sampler2D uSky;
      uniform float uHasSky;
      uniform vec4 uBounds;
      varying vec3 vWorld;
      varying vec2 vHole;
      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      vec3 skyReflection(vec3 dir) {
        if (uHasSky > 0.5) {
          vec2 uv = vec2(atan(dir.z, dir.x) * 0.1591549 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) * 0.3183099 + 0.5);
          return texture2D(uSky, uv).rgb;
        }
        float up = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        return mix(vec3(0.62, 0.74, 0.82), vec3(0.28, 0.52, 0.78), up);
      }
      void main() {
        float waveA = sin(vHole.x * 0.72 + vHole.y * 0.31 + uTime * 1.15);
        float waveB = sin(vHole.y * 0.84 - vHole.x * 0.27 - uTime * 0.95);
        float waveC = sin((vHole.x * 1.4 + vHole.y * 0.6) * 1.7 + uTime * 1.55);
        float n1 = noise(vHole * 0.55 + vec2(uTime * 0.06, -uTime * 0.045));
        float ripple = noise(vHole * 1.8 + vec2(uTime * 0.11, -uTime * 0.08));
        float ripple2 = noise(vHole * 3.4 - vec2(uTime * 0.07, uTime * 0.05));
        vec3 normal = normalize(vec3(
          waveA * 0.1 + waveC * 0.05 + (ripple - 0.5) * 0.16 + (ripple2 - 0.5) * 0.08,
          1.0,
          waveB * 0.09 + waveC * 0.045 + (n1 - 0.5) * 0.14 + (ripple2 - 0.5) * 0.07
        ));
        vec3 view = normalize(cameraPosition - vWorld);
        vec3 refl = reflect(-view, normal);
        float fresnel = pow(1.0 - max(dot(view, normal), 0.0), 2.6);
        vec3 deep = vec3(0.015, 0.07, 0.1);
        vec3 shallow = vec3(0.03, 0.12, 0.14);
        vec3 sky = skyReflection(refl);
        sky = sky / (vec3(1.0) + sky * 1.15);
        sky = mix(sky, vec3(0.18, 0.34, 0.46), 0.28);
        vec3 body = mix(deep, shallow, 0.34 + n1 * 0.14);
        vec2 shoreUv = vec2((vHole.x - uBounds.x) / uBounds.z, (vHole.y - uBounds.y) / uBounds.w);
        vec2 shoreSample = texture2D(uShore, shoreUv).rg;
        float shore = shoreSample.r;
        float wetMask = shoreSample.g;
        float shoreFade = smoothstep(0.12, 0.62, wetMask);
        float shoreShallow = smoothstep(0.18, 0.82, shore) * shoreFade;
        body = mix(body, vec3(0.02, 0.05, 0.042), shoreShallow * 0.45);
        float reflectAmt = (0.1 + fresnel * 0.48) * mix(0.4, 1.0, 1.0 - shoreShallow * 0.65);
        vec3 color = mix(body, sky, reflectAmt);
        vec3 sun = normalize(vec3(-0.42, 0.78, 0.28));
        float glint = pow(max(dot(reflect(-sun, normal), view), 0.0), 220.0);
        color += vec3(1.0, 0.96, 0.84) * glint * 0.32 * (1.0 - shoreShallow);
        float foamNoise = noise(vHole * 2.4 + vec2(uTime * 0.1, -uTime * 0.08));
        float foamBreak = noise(vHole * 6.2 - vec2(uTime * 0.06, uTime * 0.05));
        float foamPatch = smoothstep(0.52, 0.82, foamNoise * 0.55 + foamBreak * 0.45);
        float foam = smoothstep(0.7, 0.96, shore) * foamPatch * shoreFade;
        color = mix(color, vec3(0.78, 0.84, 0.8), foam * 0.42);
        float alpha = mix(0.92, 0.98, fresnel) * shoreFade;
        if (wetMask < 0.1) discard;
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  material.toneMapped = true
  return material
}

export function setWaterSky(material: THREE.Material, sky: THREE.Texture) {
  const uniforms = (material as THREE.ShaderMaterial).uniforms
  if (!uniforms?.uSky) return
  sky.mapping = THREE.EquirectangularReflectionMapping
  uniforms.uSky.value = sky
  uniforms.uHasSky.value = 1
}

export function tickWater(material: THREE.Material, time: number) {
  material.userData.time = time
  const uniforms = (material as THREE.ShaderMaterial).uniforms
  if (uniforms?.uTime) uniforms.uTime.value = time
  const shader = material.userData.shader as { uniforms: { uTime: { value: number } } } | undefined
  if (shader) shader.uniforms.uTime.value = time
}

export function makeMineDump(hole: Hole) {
  if (!hole.name.startsWith('State Mines')) return null
  const bounds = courseBounds(hole)
  const group = new THREE.Group()
  const slices = 112
  const terraces = 5
  const radius = 198
  const height = 54
  const top = 28
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const rings: { r: number; y: number; bench: number; terrace: number }[] = [{ r: top, y: height, bench: 1, terrace: 0 }]
  for (let terrace = 0; terrace < terraces; terrace++) {
    const benchInner = top + terrace * 32
    const benchOuter = benchInner + 10
    const faceOuter = benchOuter + 18
    const benchY = height - terrace * 8.6
    const faceY = benchY - 5.8
    rings.push({ r: benchInner, y: benchY, bench: 1, terrace })
    rings.push({ r: benchOuter, y: benchY - 0.35, bench: 1, terrace })
    rings.push({ r: benchOuter + 4.2, y: benchY - 2.8, bench: 0, terrace })
    rings.push({ r: benchOuter + 8.6, y: benchY - 5.8, bench: 0, terrace })
    rings.push({ r: faceOuter, y: faceY, bench: 0, terrace })
  }
  rings.push({ r: radius + 18, y: -3.4, bench: 0, terrace: terraces })
  const radii: number[] = []
  for (let ring = 0; ring < rings.length; ring++) {
    const spec = rings[ring]
    for (let slice = 0; slice <= slices; slice++) {
      const a = slice / slices * Math.PI * 2
      const wash = Math.sin(a * 1.7 + ring * 0.18) * 0.55 + Math.sin(a * 3.6 - ring * 0.3) * 0.28
      const gully = Math.pow(Math.max(0, Math.sin(a * 2.4 + spec.terrace * 0.7 + 0.2)), 1.15)
        * (0.5 + 0.5 * Math.max(0, Math.sin(a * 5.5 - ring * 0.25)))
        + Math.pow(Math.max(0, Math.sin(a * 3.7 - spec.terrace * 1.1 + 1.4)), 1.4) * 0.55
      const lobe = 1 + Math.sin(a * 1.05 + 0.4) * 0.16 + Math.sin(a * 2.2 - 0.7) * 0.08
      const slip = Math.sin(a * 2.1 + spec.terrace * 0.8) * (spec.bench ? 2.2 : 4.4)
        + Math.sin(a * 7.4 - spec.terrace * 1.3) * (spec.bench ? 0.7 : 1.5)
      let r = spec.r * lobe * (1.0 + wash * 0.055) - gully * (spec.bench ? 5.2 : 9.4) + slip
      // Keep every ring outside the one above it so the faces never fold open.
      if (ring > 0) r = Math.max(r, radii[(ring - 1) * (slices + 1) + slice] + 0.85)
      radii.push(r)
      const wander = Math.sin(a * 1.4 + spec.terrace * 0.8) * 2.6 + Math.sin(a * 3.4 - spec.terrace) * 1.2
        + Math.sin(a * 6.1 + ring * 0.4) * 0.55
      const y = spec.y + wander - gully * (spec.bench ? 3.4 : 5.6) + wash * 1.1
      const stretchX = 1.18 + Math.sin(a * 1.05) * 0.04
      const stretchZ = 0.9 + Math.cos(a * 1.6 + 0.3) * 0.05
      positions.push(Math.cos(a) * r * stretchX, y, Math.sin(a) * r * stretchZ)
      const shade = (spec.bench ? 1.04 : 0.96) * (1 - gully * 0.08)
      colors.push(shade, shade * 0.98, shade * 0.92)
    }
  }
  const stride = slices + 1
  const cap = positions.length / 3
  positions.push(0, height + 0.4, 0)
  colors.push(1.02, 1.0, 0.94)
  for (let slice = 0; slice < slices; slice++) indices.push(cap, slice + 1, slice)
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let slice = 0; slice < slices; slice++) {
      const a = ring * stride + slice
      const b = a + 1
      const c = a + stride
      const d = c + 1
      indices.push(a, b, c, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.92, metalness: 0, vertexColors: false, fog: true, side: THREE.FrontSide,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.uSand = { value: material.userData.sand ?? blankTexture() }
    shader.uniforms.uSandNor = { value: material.userData.sandNor ?? blankTexture() }
    material.userData.shader = shader
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDump;\nvarying vec3 vDumpN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDump = position;\nvDumpN = normal;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDump;\nvarying vec3 vDumpN;\nuniform sampler2D uSand;\nuniform sampler2D uSandNor;')
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 nDump = normalize(vDumpN);
        vec3 blend = abs(nDump);
        blend = pow(blend, vec3(4.0));
        blend /= max(0.001, blend.x + blend.y + blend.z);
        vec3 sx = texture2D(uSand, vDump.zy * 0.09).rgb;
        vec3 sy = texture2D(uSand, vDump.xz * 0.07).rgb;
        vec3 sz = texture2D(uSand, vDump.xy * 0.08).rgb;
        vec3 sand = sx * blend.x + sy * blend.y + sz * blend.z;
        float slope = 1.0 - clamp(nDump.y, 0.0, 1.0);
        float ang = atan(vDump.z, vDump.x);
        float macro = 0.5 + 0.5 * sin(vDump.x * 0.028 + vDump.z * 0.019) * sin(vDump.z * 0.031 - vDump.y * 0.022);
        float runnel = pow(abs(sin(ang * 18.0 + sand.g * 3.4)), 2.2);
        float gully = pow(max(0.0, sin(ang * 2.6 + 0.15)), 1.15);
        vec3 photo = sand;
        float luma = dot(photo, vec3(0.3, 0.5, 0.2));
        photo = clamp(mix(vec3(luma), photo, 1.08), 0.0, 1.0);
        float terrace = smoothstep(0.38, 0.78, nDump.y);
        float stain = 0.5 + 0.5 * sin(vDump.x * 0.041 + 0.8) * sin(vDump.z * 0.033 - vDump.y * 0.05);
        // Keep the sand photo. Heavy warm grades turn the dump into flat orange paint.
        photo *= 0.94 + macro * 0.1 + stain * 0.07;
        photo *= mix(1.0, 0.9, slope * 0.45);
        photo *= 1.0 - runnel * slope * 0.1;
        photo *= 1.0 - gully * 0.07;
        photo *= 0.96 + terrace * 0.08;
        photo *= 0.92 + sand.r * 0.12;
        diffuseColor.rgb = photo;
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 nSand = texture2D(uSandNor, vDump.xz * 0.16).xyz * 2.0 - 1.0;
        normal = normalize(normal + vec3(nSand.x, 0.0, nSand.y) * 1.15);
      `)
  }
  material.customProgramCacheKey = () => 'mine-dump-sand-v13'
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = false
  mesh.receiveShadow = false
  const loader = new THREE.TextureLoader()
  let bindTries = 0
  const bindDump = () => {
    const shader = material.userData.shader as { uniforms: { uSand: { value: THREE.Texture }; uSandNor: { value: THREE.Texture } } } | undefined
    if (!shader) {
      if (++bindTries < 180) requestAnimationFrame(bindDump)
      return
    }
    if (material.userData.sand) shader.uniforms.uSand.value = material.userData.sand
    if (material.userData.sandNor) shader.uniforms.uSandNor.value = material.userData.sandNor
  }
  loader.load(`${import.meta.env.BASE_URL}tex/sand_diff.jpg`, texture => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = 2
    material.userData.sand = texture
    bindDump()
    material.needsUpdate = true
  })
  loader.load(`${import.meta.env.BASE_URL}tex/sand_nor.jpg`, texture => {
    texture.colorSpace = THREE.NoColorSpace
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = 2
    material.userData.sandNor = texture
    bindDump()
    material.needsUpdate = true
  })
  // Sit the landform behind the green, with the near toe just past the terrain edge.
  const x = (bounds.left + bounds.right) * 0.5 + 8
  const y = bounds.top - 16 - radius * 0.88
  group.position.set(x, 4.5, -y)
  group.add(mesh)
  return group
}

export function makeBunkerPatches(hole: Hole, material: THREE.Material, quality: Quality) {
  const rings = hole.map?.sand?.map(shape => shape.points) ?? hole.sand.map(oval => ellipseRing(oval))
  if (!rings.length) return null
  const step = quality === 'high' ? 0.28 : quality === 'medium' ? 0.36 : 0.48
  const group = new THREE.Group()
  for (const points of rings) {
    const mesh = new THREE.Mesh(bunkerPatch(hole, points, step), material)
    mesh.receiveShadow = true
    mesh.castShadow = false
    mesh.renderOrder = 1
    group.add(mesh)
  }
  return group
}

function bunkerPatch(hole: Hole, points: number[], step: number) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i])
    minY = Math.min(minY, points[i + 1]); maxY = Math.max(maxY, points[i + 1])
  }
  const pad = 9.0
  minX -= pad; maxX += pad; minY -= pad; maxY += pad
  const cols = Math.max(2, Math.ceil((maxX - minX) / step))
  const rows = Math.max(2, Math.ceil((maxY - minY) / step))
  const positions: number[] = []
  const indices: number[] = []
  const id = new Int32Array((cols + 1) * (rows + 1)).fill(-1)
  const vertex = (col: number, row: number) => {
    const slot = row * (cols + 1) + col
    if (id[slot] >= 0) return id[slot]
    const x = minX + (maxX - minX) * col / cols
    const y = minY + (maxY - minY) * row / rows
    const gap = lie(hole, { x, y }) === 'Sand' ? 0 : sandGap(hole, { x, y })
    const lift = 0.016 * Math.max(0, 1 - gap / 8.3)
    id[slot] = positions.length / 3
    positions.push(x, terrainHeight(hole, x, y) + lift, -y)
    return id[slot]
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = minX + (maxX - minX) * (col + 0.5) / cols
      const y = minY + (maxY - minY) * (row + 0.5) / rows
      const gap = lie(hole, { x, y }) === 'Sand' ? 0 : sandGap(hole, { x, y })
      if (gap > 8.2) continue
      const a = vertex(col, row), b = vertex(col + 1, row), c = vertex(col, row + 1), d = vertex(col + 1, row + 1)
      indices.push(a, b, c, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function makeBunkerLips(hole: Hole, material: THREE.Material) {
  const rings = hole.map?.sand?.map(shape => shape.points) ?? hole.sand.map(oval => ellipseRing(oval))
  if (!rings.length) return null
  const group = new THREE.Group()
  for (const points of rings) {
    const mesh = new THREE.Mesh(lipGeometry(hole, points), material)
    mesh.receiveShadow = true
    mesh.castShadow = true
    group.add(mesh)
  }
  return group
}

function ellipseRing(oval: [number, number, number, number, number]) {
  const [x, y, rx, ry, angle] = oval
  const points: number[] = []
  const c = Math.cos(angle), s = Math.sin(angle)
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2
    const lx = Math.cos(a) * rx, ly = Math.sin(a) * ry
    points.push(x + lx * c - ly * s, y + lx * s + ly * c)
  }
  return points
}

function lipGeometry(hole: Hole, points: number[]) {
  const samples = resampleRing(points, 0.38)
  const positions: number[] = []
  const indices: number[] = []
  const radii = [0.02, 0.55, 1.15, 1.85, 2.35]
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]
    const prev = samples[(i + samples.length - 1) % samples.length]
    const next = samples[(i + 1) % samples.length]
    let nx = -(next.y - prev.y), ny = next.x - prev.x
    const len = Math.hypot(nx, ny) || 1
    nx /= len
    ny /= len
    if (insideRing(points, p.x + nx * 0.4, p.y + ny * 0.4)) { nx = -nx; ny = -ny }
    for (const radius of radii) {
      const x = p.x + nx * radius
      const y = p.y + ny * radius
      positions.push(x, terrainHeight(hole, x, y) + 0.012, -y)
    }
  }
  const stride = radii.length
  for (let i = 0; i < samples.length; i++) {
    const j = (i + 1) % samples.length
    for (let k = 0; k < stride - 1; k++) {
      const a = i * stride + k
      const b = j * stride + k
      const c = i * stride + k + 1
      const d = j * stride + k + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function resampleRing(points: number[], step: number) {
  const samples: Point[] = []
  for (let i = 0; i < points.length; i += 2) {
    const ax = points[i], ay = points[i + 1]
    const bx = points[(i + 2) % points.length], by = points[(i + 3) % points.length]
    const len = Math.hypot(bx - ax, by - ay)
    const count = Math.max(1, Math.round(len / step))
    for (let s = 0; s < count; s++) {
      const t = s / count
      samples.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t })
    }
  }
  return samples
}

function insideRing(points: number[], x: number, y: number) {
  let hit = false
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const xi = points[i], yi = points[i + 1], xj = points[j], yj = points[j + 1]
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-6) + xi) hit = !hit
  }
  return hit
}

function blankTexture() {
  const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  texture.needsUpdate = true
  return texture
}

function onCartPath(hole: Hole, x: number, y: number) {
  const route = hole.map?.route?.length ? hole.map.route : [{ x: 0, y: 0 }, hole.tee]
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const cx = a.x + (-dy / len) * 18
    const cy = a.y + (dx / len) * 18
    const ex = b.x + (-dy / len) * 18
    const ey = b.y + (dx / len) * 18
    const vx = ex - cx, vy = ey - cy
    const span = vx * vx + vy * vy
    const t = span ? Math.max(0, Math.min(1, ((x - cx) * vx + (y - cy) * vy) / span)) : 0
    if (Math.hypot(x - (cx + vx * t), y - (cy + vy * t)) < 2.9) return true
  }
  return false
}

function hash(i: number, salt: number) {
  const n = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return n - Math.floor(n)
}

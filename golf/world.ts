import * as THREE from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import {
  BloomEffect, BrightnessContrastEffect, DepthOfFieldEffect, EffectComposer, EffectPass,
  HueSaturationEffect, NormalPass, RenderPass, SSAOEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing'
import { lie, treesOf, type Hole, type Point } from './course.ts'
import { range, simulate, type Chip, type Club, type Frame, type Swing } from './physics.ts'
import type { Camera } from './camera.ts'
import type { Burst, Mark } from './paint.ts'
import { budget, type Quality } from './quality.ts'
import { courseBounds, sandGap, terrainHeight } from './terrain.ts'
import {
  bindAtlasesWhenReady, buildCover, loadSurfaceAtlases, makeBunkerPatches, makeGrass, makeMineDump, placeGrass,
  setWaterSky, swayGrass, terrainMaterial, tickWater, waterMaterial,
} from './surfaces.ts'

export type CourseView = {
  ball: Frame
  camera: Camera
  aim: Swing | null
  club: Club | null
  chip: Chip | null
  travel: number
  pose: { lag: number; alpha: number; blur: number; short: boolean }
  origin: Point
  target: Point | null
  ghost: Frame[] | null
  trail: Frame[]
  tracer: Frame[] | null
  time: number
  shake: number
  bursts: Burst[]
  marks: Mark[]
  spray: number
  read: Frame[] | null
  drop: number | null
}

const ballRadius = 0.11

export function createCourseWorld(canvas: HTMLCanvasElement, hole: Hole, quality: Quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', alpha: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.94
  renderer.shadowMap.enabled = budget(quality).shadows
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#8eb7d4')
  scene.fog = new THREE.Fog('#c5d2c0', 460, 1240)

  const camera = new THREE.PerspectiveCamera(48, 1, 0.08, 1400)
  const hemi = new THREE.HemisphereLight('#d7ecff', '#3d5a32', 0.3)
  const sun = new THREE.DirectionalLight('#fff1d4', 2.4)
  sun.castShadow = budget(quality).shadows
  sun.shadow.mapSize.set(budget(quality).shadowSize, budget(quality).shadowSize)
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 180
  sun.shadow.camera.left = -46
  sun.shadow.camera.right = 46
  sun.shadow.camera.top = 46
  sun.shadow.camera.bottom = -46
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.04
  sun.shadow.radius = 1.6
  sun.shadow.intensity = 0.85
  scene.add(hemi, sun, sun.target)

  const cover = buildCover(hole, budget(quality).cover)
  const ground = makeTerrain(hole, quality, cover)
  scene.add(ground.mesh)
  const bunkers = makeBunkerPatches(hole, ground.material, quality)
  if (bunkers) scene.add(bunkers)
  loadSurfaceAtlases(import.meta.env.BASE_URL, atlases => {
    if (disposed) return
    const aniso = quality === 'high' ? 4 : quality === 'medium' ? 2 : 1
    for (const maps of [atlases.diff, atlases.nor, atlases.rough]) {
      for (const texture of maps) {
        texture.anisotropy = aniso
        texture.needsUpdate = true
      }
    }
    bindAtlasesWhenReady(ground.material, atlases)
  })
  const grass = makeGrass(hole, quality)
  scene.add(grass)
  const dump = makeMineDump(hole)
  if (dump) scene.add(dump)
  const water = makeWater(hole, cover)
  if (water) scene.add(water)
  const trees = makeTrees(hole, quality)
  scene.add(trees)
  const flag = makeFlag()
  scene.add(flag)
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20),
    new THREE.MeshStandardMaterial({ color: '#1a2418', roughness: 0.9, metalness: 0 }),
  )
  cup.receiveShadow = true
  scene.add(cup)
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(ballRadius, 24, 18),
    new THREE.MeshStandardMaterial({ color: '#f4f1e6', roughness: 0.38, metalness: 0.02 }),
  )
  ball.castShadow = true
  ball.receiveShadow = true
  scene.add(ball)
  const tee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, 0.05, 8),
    new THREE.MeshStandardMaterial({ color: '#d8c39a', roughness: 0.7 }),
  )
  tee.castShadow = true
  scene.add(tee)
  const guide = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: '#fff6d2', transparent: true, opacity: 0.85 }),
  )
  scene.add(guide)
  const ghost = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: '#e7ffff', transparent: true, opacity: 0.45 }),
  )
  scene.add(ghost)
  const trail = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }),
  )
  scene.add(trail)
  const readLine = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineDashedMaterial({ color: '#ffdb42', dashSize: 0.4, gapSize: 0.28 }),
  )
  scene.add(readLine)
  const spray = makeSpray()
  scene.add(spray)

  let level = quality
  let composer: EffectComposer | null = null
  let depth: DepthOfFieldEffect | null = null
  let width = 1, height = 1
  let disposed = false
  let skyMap: THREE.Texture | null = null

  const sky = new RGBELoader().load(`${import.meta.env.BASE_URL}sky.hdr`, texture => {
    if (disposed) { texture.dispose(); return }
    texture.mapping = THREE.EquirectangularReflectionMapping
    const pmrem = new THREE.PMREMGenerator(renderer)
    const env = pmrem.fromEquirectangular(texture).texture
    scene.environment = env
    scene.background = env
    scene.environmentIntensity = 0.46
    scene.backgroundIntensity = 0.92
    skyMap = texture
    water?.traverse(node => {
      if (node instanceof THREE.Mesh) setWaterSky(node.material as THREE.Material, texture)
    })
    pmrem.dispose()
  })
  void sky

  function applyQuality(next: Quality) {
    level = next
    const spec = budget(next)
    renderer.setPixelRatio(Math.min(spec.pixelRatio, devicePixelRatio || 1))
    renderer.shadowMap.enabled = spec.shadows
    sun.castShadow = spec.shadows
    if (spec.shadows) sun.shadow.mapSize.set(spec.shadowSize, spec.shadowSize)
    renderer.toneMapping = spec.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping
    composer?.dispose()
    composer = null
    depth = null
    if (spec.post) {
      composer = new EffectComposer(renderer)
      composer.addPass(new RenderPass(scene, camera))
      const normals = new NormalPass(scene, camera, { resolutionScale: 0.5 })
      composer.addPass(normals)
      const ssao = new SSAOEffect(camera, normals.texture, {
        samples: 9, rings: 4, intensity: 0.32, radius: 0.08, luminanceInfluence: 0.7, resolutionScale: 0.5,
      })
      const bloom = new BloomEffect({ intensity: 0.16, luminanceThreshold: 0.86, luminanceSmoothing: 0.22, mipmapBlur: true })
      // Keep the mine dump sharp enough that its sand and terraces stay readable.
      depth = new DepthOfFieldEffect(camera, { focusDistance: 10, focusRange: 220, bokehScale: 0.12, resolutionScale: 0.5 })
      const grade = new HueSaturationEffect({ hue: 0.0, saturation: 0.02 })
      const contrast = new BrightnessContrastEffect({ brightness: 0.0, contrast: 0.08 })
      const vignette = new VignetteEffect({ darkness: 0.32, offset: 0.28 })
      const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
      composer.addPass(new EffectPass(camera, ssao, bloom, depth, grade, contrast, vignette, tone))
    }
    resize(width, height)
  }

  function resize(nextWidth: number, nextHeight: number) {
    width = Math.max(1, nextWidth)
    height = Math.max(1, nextHeight)
    const spec = budget(level)
    renderer.setPixelRatio(Math.min(spec.pixelRatio, devicePixelRatio || 1))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    composer?.setSize(width, height)
  }

  function placeCamera(view: CourseView) {
    const { camera: eye, shake, time } = view
    const sin = Math.sin(eye.yaw), cos = Math.cos(eye.yaw)
    const jx = shake * Math.sin(time * 170) * 0.01
    const jy = shake * Math.cos(time * 201) * 0.01
    const ex = eye.x - sin * eye.back + jx
    const ey = eye.y + cos * eye.back + jy
    // Address uses the original pulled-back pinhole. Flight and flyover keep the closer 3D follow camera.
    const focal = Math.max(1, Math.min(height * 1.25, width * 1.12))
    const skyline = height * (0.30 + 0.08 * eye.low) + shake * Math.cos(time * 201)
    const ground = height < 680 ? height * 0.61 : height * 0.65
    const altitude = (ground - skyline) * eye.back / focal + eye.lift
    const addressStand = Math.max(terrainHeight(hole, eye.x, eye.y), terrainHeight(hole, ex, ey)) + altitude
    const addressFov = THREE.MathUtils.radToDeg(2 * Math.atan((height / 2) / focal))
    const followStand = terrainHeight(hole, ex, ey) + 1.48 + eye.lift * 0.42 + (1 - eye.low) * 0.18
    const ahead = eye.low ? 14 : 34
    const lx = eye.x + sin * ahead
    const ly = eye.y - cos * ahead
    const followLook = terrainHeight(hole, lx, ly) + 0.15 + eye.lift * 0.35
    const followFov = eye.low ? 44 : 48
    const roam = Math.min(1, Math.max(0, Math.max(eye.lift / 2, (eye.back - 12) / 8)))
    const stand = addressStand + (followStand - addressStand) * roam
    camera.position.set(ex, stand, -ey)
    camera.up.set(0, 1, 0)
    const lookX = ex + sin + (lx - (ex + sin)) * roam
    const lookZ = -(ey - cos) + (-ly + (ey - cos)) * roam
    camera.lookAt(lookX, stand + (followLook - stand) * roam, lookZ)
    camera.fov = addressFov + (followFov - addressFov) * roam
    camera.aspect = width / height
    const hold = 1 - roam
    camera.setViewOffset(width, height, -shake * Math.sin(time * 170) * hold, (height / 2 - skyline) * hold, width, height)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  function frame(view: CourseView) {
    placeCamera(view)
    const groundZ = terrainHeight(hole, view.ball.x, view.ball.y)
    const drop = view.drop
    const bx = drop === null ? view.ball.x : 0
    const by = drop === null ? view.ball.y : 0
    const lift = drop === null ? Math.max(0, view.ball.z) : Math.max(0, 0.08 * (1 - drop))
    ball.position.set(bx, terrainHeight(hole, bx, by) + ballRadius + lift, -by)
    ball.scale.setScalar(drop === null ? 1 : Math.max(0.2, 1 - drop * 0.7))
    ball.visible = drop === null || drop < 1
    const onTee = lie(hole, view.origin) === 'Tee' && view.trail.length === 0 && drop === null
    tee.visible = onTee
    tee.position.set(view.origin.x, terrainHeight(hole, view.origin.x, view.origin.y) + 0.02, -view.origin.y)
    cup.position.set(0, terrainHeight(hole, 0, 0) - 0.02, 0)
    flag.position.set(0.02, terrainHeight(hole, 0, 0), 0)
    flag.rotation.y = view.time * 0.15
    const cloth = flag.getObjectByName('cloth')
    if (cloth) cloth.rotation.y = Math.sin(view.time * 2.2) * 0.18

    placeGrass(grass, hole, view.camera.x, view.camera.y, view.ball.x, view.ball.y)
    swayGrass(grass, view.time)
    if (water) water.traverse(node => {
      if (node instanceof THREE.Mesh) tickWater(node.material as THREE.Material, view.time)
    })

    sun.target.position.set(view.ball.x, groundZ, -view.ball.y)
    sun.position.set(view.ball.x - 28, groundZ + 42, -view.ball.y + 18)
    sun.target.updateMatrixWorld()

    setLine(guide, aimPoints(hole, view))
    setLine(ghost, (view.ghost ?? []).map(p => liftPoint(hole, p)))
    setLine(trail, (view.tracer ?? view.trail).map(p => liftPoint(hole, p)))
    setLine(readLine, (view.read ?? []).map(p => liftPoint(hole, { ...p, z: 0.04 })))
    if (view.read?.length) readLine.computeLineDistances()
    guide.visible = guide.geometry.getAttribute('position')?.count > 1
    ghost.visible = !!view.ghost?.length
    trail.visible = (view.tracer?.length ?? view.trail.length) > 1
    readLine.visible = !!view.read?.length

    updateSpray(spray, hole, view)

    if (depth) depth.target = ball.position

    if (composer) composer.render()
    else renderer.render(scene, camera)
  }

  function dispose() {
    disposed = true
    composer?.dispose()
    renderer.dispose()
    scene.traverse(node => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
        node.geometry.dispose()
        const material = node.material
        if (Array.isArray(material)) material.forEach(m => m.dispose())
        else material.dispose()
      }
    })
    cover.splatA.dispose()
    cover.splatB.dispose()
    cover.direction.dispose()
    cover.shore.dispose()
    scene.environment?.dispose()
    skyMap?.dispose()
  }

  function project(x: number, y: number, lift = 0) {
    const point = new THREE.Vector3(x, terrainHeight(hole, x, y) + lift, -y)
    const local = point.clone().applyMatrix4(camera.matrixWorldInverse)
    point.project(camera)
    const focal = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2))
    return {
      x: (point.x * 0.5 + 0.5) * width,
      y: (-point.y * 0.5 + 0.5) * height,
      depth: point.z,
      scale: focal / Math.max(0.2, -local.z),
    }
  }

  applyQuality(quality)
  return { resize, frame, dispose, setQuality: applyQuality, project }
}

function liftPoint(hole: Hole, p: Frame) {
  return new THREE.Vector3(p.x, terrainHeight(hole, p.x, p.y) + Math.max(0.03, p.z), -p.y)
}

function setLine(line: THREE.Line, points: THREE.Vector3[]) {
  line.geometry.dispose()
  line.geometry = new THREE.BufferGeometry().setFromPoints(points.length ? points : [new THREE.Vector3(), new THREE.Vector3()])
}

function aimPoints(hole: Hole, view: CourseView) {
  if (view.aim && view.club && view.trail.length === 0) {
    if (view.club === 'Putter') {
      const length = range('Putter', lie(hole, view.ball), view.ball, view.chip) * view.aim.power
      const guide = Math.min(length, Math.max(1, Math.hypot(view.ball.x, view.ball.y) * 0.3))
      return Array.from({ length: 8 }, (_, i) => liftPoint(hole, {
        x: view.ball.x + view.aim!.direction.x * guide * (i + 1) / 8,
        y: view.ball.y + view.aim!.direction.y * guide * (i + 1) / 8,
        z: 0.04,
      }))
    }
    const calm = simulate({ ...hole, wind: { x: 0, y: 0 }, trees: [] }, view.ball, view.club, view.aim.direction, view.aim.power, { chip: view.chip })
    const land = calm.events.find(e => e.type === 'bounce' || e.type === 'sand' || e.type === 'water' || e.type === 'out')?.index ?? calm.frames.length - 1
    const shown = Math.max(1, Math.floor(land * 0.7))
    return calm.frames.slice(0, shown + 1).filter((_, i) => i % 3 === 0).map(p => liftPoint(hole, p))
  }
  if (view.target && view.trail.length === 0) {
    return [liftPoint(hole, { ...view.ball, z: 0.05 }), liftPoint(hole, { ...view.target, z: 0.05 })]
  }
  return []
}

function makeTerrain(hole: Hole, quality: Quality, cover: ReturnType<typeof buildCover>) {
  const spec = budget(quality)
  const box = courseBounds(hole)
  const width = box.right - box.left
  const depth = box.bottom - box.top
  const cols = spec.segments
  const rows = Math.max(24, Math.round(cols * depth / width))
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      const x = box.left + width * col / cols
      const y = box.top + depth * row / rows
      positions.push(x, terrainHeight(hole, x, y), -y)
      uvs.push(col / cols, 1 - row / rows)
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const a = row * (cols + 1) + col
      const b = a + 1
      const c = a + cols + 1
      const d = c + 1
      // Drop coarse faces across the bowl and raised lip. A low-quality triangle is
      // about 2.3 m across, and the finer patch covers past that reach.
      const hits = (c0: number, r0: number, c1: number, r1: number, c2: number, r2: number) => {
        const samples = [[c0, r0], [c1, r1], [c2, r2], [(c0 + c1 + c2) / 3, (r0 + r1 + r2) / 3]]
        return samples.some(([sampleCol, sampleRow]) => sandGap(hole, {
          x: box.left + width * sampleCol / cols,
          y: box.top + depth * sampleRow / rows,
        }) < 5.2)
      }
      if (!hits(col, row, col + 1, row, col, row + 1)) indices.push(a, b, c)
      if (!hits(col + 1, row, col + 1, row + 1, col, row + 1)) indices.push(b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = terrainMaterial(cover)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  mesh.castShadow = true
  return { mesh, material }
}

function makeWater(hole: Hole, cover: ReturnType<typeof buildCover>) {
  const rings = hole.map?.water ?? []
  const group = new THREE.Group()
  const material = waterMaterial(cover)
  if (rings.length) {
    for (const ring of rings) {
      const geometry = waterGeometry(ring.points)
      const mesh = new THREE.Mesh(geometry, material)
      // Sit the surface just under the bank so the shoreline meets the grass.
      mesh.position.y = waterLevel(hole, ring.points)
      mesh.receiveShadow = false
      group.add(mesh)
    }
  } else {
    for (const [x, y, rx, ry, angle] of hole.water) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 28), material)
      mesh.scale.set(rx, ry, 1)
      mesh.rotation.set(-Math.PI / 2, 0, angle)
      mesh.position.set(x, terrainHeight(hole, x, y) + 0.22, -y)
      mesh.receiveShadow = false
      group.add(mesh)
    }
  }
  return group.children.length ? group : null
}

function ringCenter(points: number[]) {
  let x = 0, y = 0, n = 0
  for (let i = 0; i < points.length; i += 2) { x += points[i]; y += points[i + 1]; n++ }
  return { x: x / Math.max(1, n), y: y / Math.max(1, n) }
}

// ShapeGeometry faces +Z. After laying it flat, that normal points down and the
// pond is culled from the playing camera. Reverse the winding so the surface faces up.
function waterGeometry(points: number[]) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i])
    minY = Math.min(minY, points[i + 1]); maxY = Math.max(maxY, points[i + 1])
  }
  const step = 0.1
  const cols = Math.max(2, Math.ceil((maxX - minX) / step))
  const rows = Math.max(2, Math.ceil((maxY - minY) / step))
  const inside = (x: number, y: number) => {
    let hit = false
    for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
      const xi = points[i], yi = points[i + 1], xj = points[j], yj = points[j + 1]
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-6) + xi) hit = !hit
    }
    return hit
  }
  const positions: number[] = []
  const indices: number[] = []
  const id = new Int32Array((cols + 1) * (rows + 1)).fill(-1)
  const vertex = (col: number, row: number) => {
    const slot = row * (cols + 1) + col
    if (id[slot] >= 0) return id[slot]
    const x = minX + (maxX - minX) * col / cols
    const y = minY + (maxY - minY) * row / rows
    id[slot] = positions.length / 3
    positions.push(x, 0, -y)
    return id[slot]
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = minX + (maxX - minX) * col / cols
      const x1 = minX + (maxX - minX) * (col + 1) / cols
      const y0 = minY + (maxY - minY) * row / rows
      const y1 = minY + (maxY - minY) * (row + 1) / rows
      const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5
      const corners = Number(inside(x0, y0)) + Number(inside(x1, y0)) + Number(inside(x0, y1)) + Number(inside(x1, y1))
      const near = inside(cx, cy) || corners >= 1
        || inside(cx + 0.85, cy) || inside(cx - 0.85, cy) || inside(cx, cy + 0.85) || inside(cx, cy - 0.85)
      if (!near) continue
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

function waterLevel(hole: Hole, points: number[]) {
  const mid = ringCenter(points)
  const bed = terrainHeight(hole, mid.x, mid.y)
  let bank = Infinity
  for (let i = 0; i < points.length; i += 4) {
    const x = points[i], y = points[i + 1]
    const dx = x - mid.x, dy = y - mid.y
    const len = Math.hypot(dx, dy) || 1
    bank = Math.min(bank, terrainHeight(hole, x + dx / len * 1.15, y + dy / len * 1.15))
  }
  if (!Number.isFinite(bank)) bank = bed + 0.32
  return Math.max(bed + 0.06, bank - 0.02)
}

function makeTrees(hole: Hole, quality: Quality) {
  const list = treesOf(hole).slice(0, budget(quality).trees)
  const group = new THREE.Group()
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 1, 7)
  const leafGeo = canopyGeometry()
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4030', roughness: 0.92, metalness: 0 })
  const leafMat = new THREE.MeshStandardMaterial({ color: '#3d7340', roughness: 0.84, metalness: 0 })
  const pineMat = new THREE.MeshStandardMaterial({ color: '#2c5a34', roughness: 0.86, metalness: 0 })
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, list.length))
  const crowns = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, list.length))
  const pines = new THREE.InstancedMesh(pineGeometry(), pineMat, Math.max(1, list.length))
  trunks.castShadow = crowns.castShadow = pines.castShadow = true
  trunks.receiveShadow = crowns.receiveShadow = pines.receiveShadow = true
  const dummy = new THREE.Object3D()
  let t = 0, c = 0, p = 0
  for (const tree of list) {
    const base = terrainHeight(hole, tree.x, tree.y)
    const pine = tree.kind === 'pine'
    const bush = tree.kind === 'bush'
    const wide = tree.kind === 'wide' || tree.kind === 'clump'
    const trunk = bush ? tree.r * 0.35 : pine ? tree.r * 1.7 : tree.r * 1.15
    dummy.position.set(tree.x, base + trunk * 0.5, -tree.y)
    dummy.scale.set(bush ? 0.7 : 1, trunk, bush ? 0.7 : 1)
    dummy.rotation.set(0, tree.x * 0.3, 0)
    dummy.updateMatrix()
    trunks.setMatrixAt(t++, dummy.matrix)
    dummy.position.set(tree.x, base + trunk * 0.92, -tree.y)
    dummy.rotation.set(0, tree.y * 0.2, 0)
    if (pine) {
      dummy.scale.set(tree.r * 0.72, tree.r * 1.8, tree.r * 0.72)
      dummy.updateMatrix()
      pines.setMatrixAt(p++, dummy.matrix)
    } else {
      const spread = tree.r * (bush ? 0.55 : wide ? 0.78 : 0.68)
      dummy.scale.set(spread, spread * (bush ? 0.55 : 0.72), spread)
      dummy.updateMatrix()
      crowns.setMatrixAt(c++, dummy.matrix)
    }
  }
  trunks.count = t
  crowns.count = c
  pines.count = p
  trunks.instanceMatrix.needsUpdate = true
  crowns.instanceMatrix.needsUpdate = true
  pines.instanceMatrix.needsUpdate = true
  group.add(trunks, crowns, pines)
  return group
}

function canopyGeometry() {
  const parts = [
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.IcosahedronGeometry(0.72, 0),
    new THREE.IcosahedronGeometry(0.64, 0),
  ]
  parts[1].translate(0.55, -0.12, 0.2)
  parts[2].translate(-0.48, 0.08, -0.28)
  return merge(parts)
}

function pineGeometry() {
  const parts = [0, 0.55, 1.05].map((y, i) => {
    const cone = new THREE.ConeGeometry(1 - i * 0.22, 0.85, 7)
    cone.translate(0, y, 0)
    return cone
  })
  return merge(parts)
}

function merge(parts: THREE.BufferGeometry[]) {
  const positions: number[] = []
  const normals: number[] = []
  for (const part of parts) {
    const pos = part.getAttribute('position')
    const norm = part.getAttribute('normal')
    const index = part.getIndex()
    const count = index ? index.count : pos.count
    for (let i = 0; i < count; i++) {
      const at = index ? index.getX(i) : i
      positions.push(pos.getX(at), pos.getY(at), pos.getZ(at))
      normals.push(norm.getX(at), norm.getY(at), norm.getZ(at))
    }
    part.dispose()
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}

function makeFlag() {
  const group = new THREE.Group()
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.024, 2.4, 8),
    new THREE.MeshStandardMaterial({ color: '#f3f0e6', roughness: 0.45, metalness: 0.05 }),
  )
  pole.position.y = 1.2
  pole.castShadow = true
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.38),
    new THREE.MeshStandardMaterial({ color: '#d23b32', roughness: 0.7, metalness: 0, side: THREE.DoubleSide }),
  )
  cloth.name = 'cloth'
  cloth.position.set(0.32, 2.15, 0)
  cloth.castShadow = true
  group.add(pole, cloth)
  return group
}

function makeSpray() {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48 * 3), 3))
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: '#e7d3a4', size: 0.08, transparent: true, opacity: 0.8 }))
  points.frustumCulled = false
  return points
}

function updateSpray(points: THREE.Points, hole: Hole, view: CourseView) {
  const positions = points.geometry.getAttribute('position')
  let n = 0
  const put = (x: number, y: number, z: number) => {
    if (n >= 48) return
    positions.setXYZ(n++, x, z, -y)
  }
  if (view.spray > 0 && view.spray < 1) {
    const base = terrainHeight(hole, view.origin.x, view.origin.y)
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2
      put(view.origin.x + Math.cos(a) * view.spray * 0.7, view.origin.y + Math.sin(a) * view.spray * 0.7, base + Math.sin(view.spray * Math.PI) * 0.45)
    }
  }
  for (const burst of view.bursts) {
    const age = view.time - burst.time
    if (age < 0 || age > 1) continue
    const base = terrainHeight(hole, burst.at.x, burst.at.y)
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2
      put(burst.at.x + Math.cos(a) * age * 0.8, burst.at.y + Math.sin(a) * age * 0.8, base + Math.sin(age * Math.PI) * 0.5)
    }
  }
  for (const mark of view.marks) {
    if (mark.kind !== 'crater') continue
    put(mark.x, mark.y, terrainHeight(hole, mark.x, mark.y) + 0.03)
  }
  positions.needsUpdate = true
  points.geometry.setDrawRange(0, n)
  points.visible = n > 0
}


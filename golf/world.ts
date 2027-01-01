import * as THREE from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import {
  BloomEffect, BrightnessContrastEffect, DepthOfFieldEffect, EffectComposer, EffectPass,
  HueSaturationEffect, NormalPass, RenderPass, SSAOEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing'
import { lie, treesOf, type Hole, type Point } from './course.ts'
import { isWood, range, simulate, type Chip, type Club, type Frame, type Swing } from './physics.ts'
import type { Camera } from './camera.ts'
import type { Burst, Mark } from './paint.ts'
import { budget, type Quality } from './quality.ts'
import { courseBounds, terrainHeight } from './terrain.ts'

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
  scene.fog = new THREE.Fog('#c9d5c4', 90, 420)

  const camera = new THREE.PerspectiveCamera(48, 1, 0.08, 700)
  const hemi = new THREE.HemisphereLight('#d7ecff', '#3d5a32', 0.38)
  const sun = new THREE.DirectionalLight('#ffe1b0', 2.9)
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

  const ground = makeTerrain(hole, quality)
  scene.add(ground.mesh)
  const water = makeWater(hole)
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
  let club = makeClub('7 Iron')
  scene.add(club)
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

  const sky = new RGBELoader().load(`${import.meta.env.BASE_URL}sky.hdr`, texture => {
    if (disposed) { texture.dispose(); return }
    texture.mapping = THREE.EquirectangularReflectionMapping
    const pmrem = new THREE.PMREMGenerator(renderer)
    const env = pmrem.fromEquirectangular(texture).texture
    scene.environment = env
    scene.background = env
    scene.environmentIntensity = 0.62
    scene.backgroundIntensity = 0.92
    texture.dispose()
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
        samples: 9, rings: 4, intensity: 0.55, radius: 0.12, luminanceInfluence: 0.6, resolutionScale: 0.5,
      })
      const bloom = new BloomEffect({ intensity: 0.16, luminanceThreshold: 0.86, luminanceSmoothing: 0.22, mipmapBlur: true })
      depth = new DepthOfFieldEffect(camera, { focusDistance: 8, focusRange: 36, bokehScale: 0.7, resolutionScale: 0.5 })
      const grade = new HueSaturationEffect({ hue: 0.015, saturation: 0.08 })
      const contrast = new BrightnessContrastEffect({ brightness: 0.01, contrast: 0.04 })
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
    const stand = terrainHeight(hole, ex, ey) + 1.48 + eye.lift * 0.42 + (1 - eye.low) * 0.18
    camera.position.set(ex, stand, -ey)
    const ahead = eye.low ? 14 : 34
    const lx = eye.x + sin * ahead
    const ly = eye.y - cos * ahead
    camera.lookAt(lx, terrainHeight(hole, lx, ly) + 0.15 + eye.lift * 0.35, -ly)
    camera.fov = eye.low ? 44 : 48
    camera.updateProjectionMatrix()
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

    if (view.club && club.userData.club !== view.club) {
      scene.remove(club)
      disposeTree(club)
      club = makeClub(view.club)
      scene.add(club)
    }
    const show = !!view.club && view.pose.alpha > 0.02 && view.trail.length === 0
    club.visible = show
    if (show && view.club) {
      const yaw = view.camera.yaw
      const sin = Math.sin(yaw), cos = Math.cos(yaw)
      club.position.set(
        view.origin.x - cos * 0.28 - sin * 0.04,
        terrainHeight(hole, view.origin.x, view.origin.y) + 0.02,
        -(view.origin.y - sin * 0.28 + cos * 0.04),
      )
      club.rotation.set(0, -yaw, 0)
      const swing = club.getObjectByName('swing')
      if (swing) {
        const back = Math.max(0, view.travel)
        const through = Math.max(0, -view.travel)
        swing.rotation.z = -0.35 - back * 1.55 + through * 1.7
        swing.rotation.x = view.pose.lag * 0.18
      }
      club.traverse(node => {
        if (node instanceof THREE.Mesh) {
          const material = node.material
          if (material instanceof THREE.MeshStandardMaterial) material.opacity = view.pose.alpha
        }
      })
    }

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
    ground.texture.dispose()
    scene.environment?.dispose()
  }

  applyQuality(quality)
  return { resize, frame, dispose, setQuality: applyQuality }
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

function makeTerrain(hole: Hole, quality: Quality) {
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
      indices.push(a, b, c, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const texture = paintGround(hole, box, spec.texture)
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92, metalness: 0 })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  mesh.castShadow = true
  return { mesh, texture }
}

function paintGround(hole: Hole, box: ReturnType<typeof courseBounds>, size: number) {
  const canvas = document.createElement('canvas')
  const width = box.right - box.left
  const depth = box.bottom - box.top
  canvas.width = size
  canvas.height = Math.max(64, Math.round(size * depth / width))
  const c = canvas.getContext('2d')!
  const sx = canvas.width / width
  const sy = canvas.height / depth
  const X = (x: number) => (x - box.left) * sx
  const Y = (y: number) => (y - box.top) * sy
  c.fillStyle = '#3d6234'
  c.fillRect(0, 0, canvas.width, canvas.height)
  const ring = (points: number[], fill: string) => {
    c.fillStyle = fill
    c.beginPath()
    for (let i = 0; i < points.length; i += 2) {
      const x = X(points[i]), y = Y(points[i + 1])
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.closePath()
    c.fill()
  }
  const oval = (x: number, y: number, rx: number, ry: number, angle: number, fill: string) => {
    c.fillStyle = fill
    c.beginPath()
    c.ellipse(X(x), Y(y), rx * sx, ry * sy, angle, 0, Math.PI * 2)
    c.fill()
  }
  if (hole.map) {
    for (const shape of hole.map.fairway) ring(shape.points, '#5f8f42')
    for (const shape of hole.map.tees) ring(shape.points, '#6a9a48')
    for (const shape of hole.map.green) ring(shape.points, '#74a84c')
    for (const shape of hole.map.sand) ring(shape.points, '#dcc492')
    for (const shape of hole.map.water) ring(shape.points, '#1d6278')
    c.save()
    c.beginPath()
    for (const shape of hole.map.fairway) {
      for (let i = 0; i < shape.points.length; i += 2) {
        const x = X(shape.points[i]), y = Y(shape.points[i + 1])
        if (i === 0) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
      c.closePath()
    }
    c.clip()
    c.fillStyle = '#ffffff14'
    for (let y = box.top; y < box.bottom; y += 8) c.fillRect(0, Y(y), canvas.width, 3.2 * sy)
    c.restore()
  } else {
    for (const [x, y, r] of hole.fairway) {
      c.fillStyle = '#5f8f42'
      c.beginPath()
      c.arc(X(x), Y(y), r * sx, 0, Math.PI * 2)
      c.fill()
    }
    oval(hole.tee.x, hole.tee.y, 7, 4, 0, '#6a9a48')
    oval(0, 1, 15, 12, -0.25, '#74a84c')
    for (const sand of hole.sand) oval(sand[0], sand[1], sand[2], sand[3], sand[4], '#dcc492')
    for (const water of hole.water) oval(water[0], water[1], water[2], water[3], water[4], '#1d6278')
  }
  const image = c.getImageData(0, 0, canvas.width, canvas.height)
  const data = image.data
  for (let py = 0; py < canvas.height; py++) {
    for (let px = 0; px < canvas.width; px++) {
      const i = (py * canvas.width + px) * 4
      const n = hash(px, py) + Math.sin(px * 0.7 + py * 0.35) * 5
      data[i] = clamp(data[i] + n)
      data[i + 1] = clamp(data[i + 1] + n)
      data[i + 2] = clamp(data[i + 2] + n * 0.45)
    }
  }
  c.putImageData(image, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}

function makeWater(hole: Hole) {
  const rings = hole.map?.water ?? []
  const group = new THREE.Group()
  const material = new THREE.MeshStandardMaterial({
    color: '#1c6d86', roughness: 0.08, metalness: 0.04, transparent: true, opacity: 0.86,
  })
  if (rings.length) {
    for (const ring of rings) {
      const shape = new THREE.Shape()
      for (let i = 0; i < ring.points.length; i += 2) {
        const x = ring.points[i], y = -ring.points[i + 1]
        if (i === 0) shape.moveTo(x, y)
        else shape.lineTo(x, y)
      }
      const geometry = new THREE.ShapeGeometry(shape)
      geometry.rotateX(Math.PI / 2)
      const mesh = new THREE.Mesh(geometry, material)
      const mid = ringCenter(ring.points)
      mesh.position.y = terrainHeight(hole, mid.x, mid.y) + 0.16
      mesh.receiveShadow = true
      group.add(mesh)
    }
  } else {
    for (const [x, y, rx, ry, angle] of hole.water) {
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 28), material)
      mesh.scale.set(rx, ry, 1)
      mesh.rotation.set(-Math.PI / 2, 0, angle)
      mesh.position.set(x, terrainHeight(hole, x, y) + 0.12, -y)
      mesh.receiveShadow = true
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

function makeClub(club: Club) {
  const group = new THREE.Group()
  group.userData.club = club
  const swing = new THREE.Group()
  swing.name = 'swing'
  const wood = isWood(club)
  const putter = club === 'Putter'
  const length = putter ? 0.86 : wood ? 1.12 : 0.96
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, length, 8),
    new THREE.MeshStandardMaterial({ color: '#c5ced4', roughness: 0.28, metalness: 0.85, transparent: true }),
  )
  shaft.position.y = length * 0.52
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.018, length * 0.28, 8),
    new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.7, metalness: 0, transparent: true }),
  )
  grip.position.y = length * 0.92
  const head = new THREE.Mesh(
    putter ? new THREE.BoxGeometry(0.11, 0.028, 0.07) : wood ? new THREE.SphereGeometry(0.055, 12, 10) : new THREE.BoxGeometry(0.07, 0.028, 0.09),
    new THREE.MeshStandardMaterial({
      color: wood ? '#2c241c' : putter ? '#d5dde2' : '#b7c2c8',
      roughness: wood ? 0.42 : 0.22,
      metalness: wood ? 0.15 : 0.78,
      transparent: true,
    }),
  )
  if (wood)     head.scale.set(1.45, 0.9, 1.15)
  else head.scale.set(1.35, 1.2, 1.25)
  head.position.set(0.05, 0.03, 0.03)
  head.castShadow = shaft.castShadow = grip.castShadow = true
  swing.add(shaft, grip, head)
  swing.position.set(0.02, 0.02, 0)
  group.add(swing)
  group.scale.setScalar(1.35)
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

function disposeTree(root: THREE.Object3D) {
  root.traverse(node => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose()
      const material = node.material
      if (Array.isArray(material)) material.forEach(m => m.dispose())
      else material.dispose()
    }
  })
}

function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return (n - Math.floor(n) - 0.5) * 14
}

function clamp(v: number) {
  return Math.max(0, Math.min(255, v))
}

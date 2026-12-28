import { randomSource } from './course'

// The menu is a single poster, recomposed for the viewport rather than cropped.
export function landscape(canvas: HTMLCanvasElement, skyline = false) {
  const c = canvas.getContext('2d')!
  const { clientWidth: width, clientHeight: height } = canvas
  const dpr = Math.min(2, devicePixelRatio)
  canvas.width = width * dpr
  canvas.height = height * dpr
  const scale = canvas.height / (skyline ? 501 : 900)
  const w = canvas.width / scale
  const rand = randomSource(523)
  c.scale(scale, scale)
  type Paint = string | CanvasGradient
  function gradient(top: number, bottom: number, ...palette: string[]) {
    const g = c.createLinearGradient(0, top, 0, bottom)
    palette.forEach((color, i) => g.addColorStop(i / (palette.length - 1), color))
    return g
  }
  function shape(color: Paint, d: string) {
    c.fillStyle = color
    c.fill(new Path2D(d))
  }
  function oval(color: Paint, x: number, y: number, rx: number, ry = rx) {
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function pine(x: number, y: number, h: number, dark: string, light?: string) {
    c.save()
    c.translate(x, y)
    c.scale(h / 100, h / 100)
    c.fillStyle = dark
    c.fillRect(-1.6, -60, 3.2, 60)
    for (let i = 0; i < 8; i++) {
      const r = 20 - i * 2, t = -9 - i * 10
      const l = -r * (0.8 + rand() * 0.38), b = r * (0.8 + rand() * 0.38)
      shape(dark, `M0 ${t - 21} Q${l * 0.54} ${t - 5} ${l} ${t}
        l${r * 0.37} -1 -2 3 Q0 ${t + 1} ${b * 0.82} ${t + 3}
        l-2 -3 5 0 Q${b * 0.48} ${t - 5} 0 ${t - 21}`)
      if (light) shape(light, `M0 ${t - 21} Q${l * 0.54} ${t - 5} ${l} ${t}
        L${l * 0.52} ${t - 2} l-2 2 7 -3 -1 2 4 -3 -2 -6Z`)
    }
    c.restore()
  }
  c.fillStyle = gradient(0, 494, '#429fe7', '#7dd6f3', '#fff5c1')
  c.fillRect(0, 0, w, 900)
  const sun = w * 0.208
  const halo = c.createRadialGradient(sun, 376, 48, sun, 376, 256)
  halo.addColorStop(0, '#fff9bbdf')
  halo.addColorStop(1, '#fff4af00')
  oval(halo, sun, 376, 256)
  oval('#fffde0', sun, 376, 56)
  function cloud(x: number, y: number, size: number) {
    c.save()
    c.translate(x, y)
    c.scale(size, size)
    shape('#fffdf0', 'M-172 0Q-153 -10 -117 -10Q-106 -39 -76 -32Q-61 -72 -27 -63C-13 -121 64 -108 71 -50Q106 -58 119 -19Q155 -19 172 -3Q93 4 -172 0')
    shape('#e3f5f5', 'M-120 0Q-90 -21 -62 -16Q-35 -55 -5 -32Q18 -78 65 -37Q94 -39 102 -15L165 -2Z')
    oval('#fffdf1', 87, 9, 63, 2)
    oval('#fffdf1', -111, 5, 85, 2)
    c.restore()
  }
  cloud(0.095 * w, 227, Math.min(1.2, w / 900))
  cloud(0.882 * w, 170, Math.min(0.8, w / 1000))
  cloud(0.75 * w, 329, 0.66)
  cloud(0.02 * w, 354, 0.52)
  for (const [x, y, s] of [[0.23, 126, 1], [0.258, 106, 0.72], [0.287, 134, 0.58], [0.805, 246, 0.8], [0.83, 230, 0.5]]) {
    c.save()
    c.translate(w * x, y)
    c.scale(s, s)
    shape('#245375', 'M-15 -7Q-5 -6 0 0Q3 -6 14 -7Q4 -3 0 4Q-5 -3 -15 -7')
    c.restore()
  }
  // Normalized panorama for the distant peaks, lake and sweeping cuts of grass.
  function panorama(color: Paint, path: string) {
    c.save()
    c.scale(w / 1440, 1)
    shape(color, path)
    c.restore()
  }
  panorama(gradient(280, 512, '#689dc5', '#b5d7ce'), 'M0 350L150 304 340 419 467 355 570 401 724 318 873 385 1030 294 1090 317 1184 239 1276 315 1361 291 1440 325V545H0Z')
  panorama('#d9e8e6', 'M1086 321L1184 239 1276 315 1212 284 1226 305 1177 274 1145 308 1150 289Z M962 334L1030 294 1086 315 1038 309 1031 323 1017 312Z')
  panorama('#6798b1', 'M0 310L95 348 198 326 397 438 595 397 740 437 904 363 979 389 1177 312 1322 363 1440 296V501H0Z')
  panorama('#82b3bf', 'M198 326L397 438 265 403 284 397 218 375Z M904 363L780 461 694 457Z M1177 312L1322 363 1242 369Z')
  for (let layer = 0; layer < 2; layer++) {
    const ridge = (x: number) => 420 + layer * 42 + 47 * Math.sin(x / w * Math.PI) + 12 * Math.sin(x / 61 + layer * 3)
    const color = layer === 0 ? '#407f86' : '#226564'
    c.fillStyle = color
    for (let x = 0; x < w + 3; x += 3) {
      const y = ridge(x)
      c.fillRect(x, y, 4, 545 - y)
      pine(x, y + 4, (11 + rand() * 26) * (1 + layer * 0.47), color)
    }
  }
  if (skyline) return
  c.fillStyle = gradient(503, 650, '#9ce0dc', '#38acbc', '#227e96')
  c.fillRect(0, 503, w, 180)
  for (let i = 0; i < 205; i++) {
    const x = rand() * w, y = 504 + rand() * 126
    oval(Math.abs(x - sun) < rand() * 112 ? '#fffacc' : '#cdf8ee85', x, y, 2 + rand() * 21, 0.45 + rand())
  }
  panorama('#649e44', 'M1440 410Q1110 396 911 482Q864 502 556 518Q535 542 1053 546L1440 607Z')
  panorama('#a9d852', 'M1440 441Q1224 418 1031 475T682 524Q771 536 1225 528L1440 595Z')
  for (let i = 0; i < 41; i++) {
    const a = rand() * 0.34
    pine(w * (1 - a), 442 + a * 195, 40 + rand() * 90, '#16584c', '#36805b')
  }
  panorama('#437f3e', 'M0 404Q134 442 285 527T477 561Q485 588 0 602Z')
  panorama('#97cd43', 'M0 458Q130 450 329 550L468 567Q195 566 0 592Z')
  for (let i = 0; i < 24; i++) {
    const a = rand() * 0.21
    pine(w * a, 470 + a * 388, 60 + rand() * 130, '#155549', '#388457')
  }
  panorama('#47873e', 'M1440 500Q1044 498 902 528C765 556 441 574 0 654V900H1440Z')
  panorama(gradient(530, 772, '#b6df52', '#56ab3f'), 'M1440 517C1109 478 938 547 748 568C380 613 343 603 0 663V900H1440Z')
  panorama('#92cd42', 'M1440 525Q1281 491 987 538C743 610 451 566 59 723H1440Z')
  panorama('#76bc43', 'M1440 535C1186 499 1052 547 842 577S497 593 201 719H1440Z')
  panorama('#addd52', 'M1440 543C1092 513 1027 582 751 601S495 648 381 692H1440Z')
  panorama('#639f3b', 'M1295 573C1178 552 1184 579 1114 585S1015 617 1136 608S1407 602 1295 573')
  panorama('#ffdf90', 'M1295 578C1178 557 1184 584 1114 590S1015 617 1136 608S1407 602 1295 578')
  panorama('#fff2bd', 'M1281 579C1185 568 1196 594 1084 603Q1197 595 1302 591Z')
  panorama(gradient(611, 900, '#88cd3e', '#267d45', '#0c4936'), 'M0 594Q260 580 625 659T1440 592V900H0Z')
  panorama('#b6e953', 'M0 594Q245 575 622 658Q327 605 0 622Z')
  // Tall framing evergreens and long early-morning shadows.
  for (const side of [0, 1]) {
    for (const [a, h] of [[0.127, 265], [0.082, 377], [0.036, 458], [-0.01, 563]]) {
      const x = w * (side ? 1 - a : a)
      const y = 652 - a * 480
      pine(x, y, h * Math.min(w / 936, 1) * (side ? 0.92 : 1), '#104939', '#226846')
    }
  }
  panorama('#205d36aa', 'M0 599L375 663 74 643 498 732 0 683Z M1440 606L1170 695 1440 658Z')
  for (let i = 0; i < w * 0.94; i++) {
    const x = rand() * w, y = 674 + rand() * 216
    oval(rand() < 0.5 ? '#e3f65e52' : '#14553330', x, y, 1 + rand() * 4, 0.8)
  }
  // Red pennant on the far green.
  c.save()
  c.translate(w * 0.776, w < 720 ? 554 : 567)
  const flagScale = Math.min(1, w / 775)
  c.scale(flagScale, flagScale)
  oval('#619a39', 0, 0, 89, 10)
  oval('#a1da4c', 0, -3, 91, 10)
  shape('#548b37', 'M0 0L107 9L125 7Z')
  oval('#113f32', 0, -2, 11, 3)
  c.fillStyle = '#fffce5'
  c.fillRect(-3, -213, 6, 211)
  c.fillStyle = '#284738'
  for (let i = 0; i < 3; i++) c.fillRect(-3, -42 - 56 * i, 6, 28)
  shape('#c33227', 'M3 -208C46 -220 56 -178 123 -186C92 -166 35 -176 3 -143Z')
  shape('#ff4e36', 'M3 -208C46 -227 63 -181 123 -186C86 -177 58 -208 3 -149Z')
  oval('#fff4cb', 0, -212, 5)
  c.restore()
  // Dimpled ball and tee in the foreground.
  c.save()
  if (w < 780) {
    panorama('#408547', 'M0 538Q227 526 506 612L0 646Z')
    panorama('#83c636', 'M0 535Q238 531 507 610L0 605Z')
    panorama('#bcdf4e', 'M0 535Q238 531 507 610Q169 549 0 553Z')
  }
  c.translate(w < 780 ? w * 0.19 : w * 0.224, w < 780 ? 581 : 745)
  const size = Math.min(1, w / 1010)
  c.scale(size, size)
  oval('#16562b80', 45, 1, 76, 10)
  shape('#f6512c', 'M-24 -59L-6 -33 -3 3H3L7 -33 24 -59Z')
  shape('#a62d24', 'M-24 -59L7 -33 24 -59Z')
  shape('#ffb64a', 'M-13 -49L-3 -34 -2 0 -6 -34Z')
  c.translate(0, -106)
  const ball = c.createRadialGradient(-28, -38, 8, -16, -18, 79)
  ;['#fffefa', '#fffff9', '#e6f0ee', '#abc9d5', '#638aa6'].forEach((color, i) => ball.addColorStop(i / 4, color))
  oval(ball, 0, 0, 58)
  for (let row = -6; row < 7; row++) {
    const theta = row * 0.218
    for (let j = -7; j <= 7; j++) {
      const phi = (j + (row % 2) * 0.5) * 0.234 / Math.cos(theta)
      if (Math.abs(phi) > 1.46) continue
      const x = 55 * Math.sin(phi) * Math.cos(theta), y = 55 * Math.sin(theta)
      const r = Math.cos(phi) * Math.cos(theta)
      c.save()
      c.translate(x, y)
      c.rotate(Math.atan2(y, x))
      c.scale(r, 1)
      oval('#ffffff7d', 0.6, 0.8, 4.1)
      oval(`rgba(73,114,146,${0.13 + (x + y) / 800})`, 0, 0, 4)
      c.restore()
    }
  }
  c.restore()
  panorama('#104b32', 'M0 698Q229 781 620 794T1440 676V900H0Z')
  panorama('#093e30', 'M0 771Q707 886 1440 736V900H0Z')
  for (let i = 0; i < w * 1.4; i++) {
    const x = rand() * w, edge = Math.abs(2 * x / w - 1)
    const y = 816 - edge ** 2 * 111 + rand() * 154
    const h = rand() * 48 + 10
    const color = ['#104934', '#185935', '#377d39', '#103e30'][i % 4]
    shape(color, `M${x} ${y}q-2 -20 ${-h * 0.48} ${-h}q${h * 0.48} 8 ${h * 0.63} ${h}`)
    if (i % 9 === 0 && edge > 0.58) {
      const r = 2.3 + rand() * 4
      for (let j = 0; j < 5; j++) oval(i % 2 ? '#fffcd6' : '#ffc53c', x + Math.cos(j * 1.257) * r, y + Math.sin(j * 1.257) * r, r * 0.76)
      oval('#ff922c', x, y, r * 0.65)
    }
  }
}

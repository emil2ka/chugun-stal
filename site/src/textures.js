import * as THREE from 'three'

// Детерминированный псевдослучайный генератор для стабильных процедурных текстур
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function configureTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

/**
 * Закопчённый огнеупорный шамотный кирпич (футеровка домны)
 */
export function createFirebrickTextures() {
  const w = 512, h = 512
  const col = makeCanvas(w, h)
  const bmp = makeCanvas(w, h)
  const rgh = makeCanvas(w, h)
  const cCtx = col.getContext('2d')
  const bCtx = bmp.getContext('2d')
  const rCtx = rgh.getContext('2d')
  const rand = mulberry32(1580)

  // Раствор швов
  cCtx.fillStyle = '#121011'
  cCtx.fillRect(0, 0, w, h)
  bCtx.fillStyle = '#181818'
  bCtx.fillRect(0, 0, w, h)
  rCtx.fillStyle = '#f2f2f2'
  rCtx.fillRect(0, 0, w, h)

  const rows = 16
  const cols = 8
  const rh = h / rows
  const cw = w / cols
  const mortar = 3

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5)
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + mortar * 0.5
      const y = r * rh + mortar * 0.5
      const bw = cw - mortar
      const bh = rh - mortar

      const shade = 26 + Math.floor(rand() * 24)
      const warm = Math.floor(rand() * 14)
      const soot = rand() < 0.25 ? -8 : 0

      const cr = Math.max(12, shade + warm + soot)
      const cg = Math.max(10, shade + Math.floor(warm * 0.45) + soot)
      const cb = Math.max(10, shade - 3 + soot)

      cCtx.fillStyle = `rgb(${cr},${cg},${cb})`
      cCtx.fillRect(x, y, bw, bh)

      // Неровный тон и подпалины внутри кирпича
      const grad = cCtx.createLinearGradient(x, y, x + bw, y + bh)
      grad.addColorStop(0, `rgba(255,140,80,${(rand() * 0.04).toFixed(3)})`)
      grad.addColorStop(1, `rgba(0,0,0,${(0.15 + rand() * 0.25).toFixed(3)})`)
      cCtx.fillStyle = grad
      cCtx.fillRect(x, y, bw, bh)

      const bv = 160 + Math.floor(rand() * 75)
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`
      bCtx.fillRect(x + 1, y + 1, bw - 2, bh - 2)

      const rv = 185 + Math.floor(rand() * 55)
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`
      rCtx.fillRect(x, y, bw, bh)
    }
  }

  // Мелкая фактура копоти и пор
  for (let i = 0; i < 4500; i++) {
    const px = rand() * w
    const py = rand() * h
    const s = 1 + rand() * 2.5
    const a = 0.04 + rand() * 0.12
    cCtx.fillStyle = rand() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(90,65,50,${a * 0.5})`
    cCtx.fillRect(px, py, s, s)
    bCtx.fillStyle = `rgba(0,0,0,${a * 0.8})`
    bCtx.fillRect(px, py, s, s)
  }

  return {
    map: configureTex(col, 3, 4, true),
    bumpMap: configureTex(bmp, 3, 4, false),
    roughnessMap: configureTex(rgh, 3, 4, false),
  }
}

/**
 * Тёмная листовая сталь с клёпаными швами и окалиной (кожух домны и металлоконструкции)
 */
export function createDarkSteelTextures() {
  const w = 512, h = 512
  const col = makeCanvas(w, h)
  const bmp = makeCanvas(w, h)
  const rgh = makeCanvas(w, h)
  const cCtx = col.getContext('2d')
  const bCtx = bmp.getContext('2d')
  const rCtx = rgh.getContext('2d')
  const rand = mulberry32(2026)

  cCtx.fillStyle = '#1b1d22'
  cCtx.fillRect(0, 0, w, h)
  bCtx.fillStyle = '#808080'
  bCtx.fillRect(0, 0, w, h)
  rCtx.fillStyle = '#929292'
  rCtx.fillRect(0, 0, w, h)

  // Полосы стальных листов
  const platesY = 4
  const platesX = 4
  const ph = h / platesY
  const pw = w / platesX

  for (let r = 0; r < platesY; r++) {
    for (let c = 0; c < platesX; c++) {
      const x = c * pw
      const y = r * ph
      const v = 22 + Math.floor(rand() * 14)
      cCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`
      cCtx.fillRect(x + 2, y + 2, pw - 4, ph - 4)

      const rv = 115 + Math.floor(rand() * 65)
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`
      rCtx.fillRect(x + 2, y + 2, pw - 4, ph - 4)

      // Сварной/стыковой шов
      cCtx.strokeStyle = '#0d0e11'
      cCtx.lineWidth = 3
      cCtx.strokeRect(x + 1.5, y + 1.5, pw - 3, ph - 3)
      bCtx.strokeStyle = '#303030'
      bCtx.lineWidth = 3
      bCtx.strokeRect(x + 1.5, y + 1.5, pw - 3, ph - 3)

      // Заклёпки вдоль краёв листа
      for (let k = 0; k < 6; k++) {
        const rx = x + 12 + (k / 5) * (pw - 24)
        for (const ry of [y + 10, y + ph - 10]) {
          bCtx.fillStyle = '#e8e8e8'
          bCtx.beginPath()
          bCtx.arc(rx, ry, 3, 0, Math.PI * 2)
          bCtx.fill()
          cCtx.fillStyle = '#2d3038'
          cCtx.beginPath()
          cCtx.arc(rx, ry, 2.5, 0, Math.PI * 2)
          cCtx.fill()
        }
      }
    }
  }

  // Вертикальные потёки окалины и потёртости
  for (let i = 0; i < 650; i++) {
    const px = rand() * w
    const py = rand() * h
    const len = 10 + rand() * 55
    cCtx.fillStyle = rand() > 0.35
      ? `rgba(8,8,10,${(0.05 + rand() * 0.14).toFixed(3)})`
      : `rgba(74,48,36,${(0.03 + rand() * 0.08).toFixed(3)})`
    cCtx.fillRect(px, py, 1 + rand() * 2.5, len)
    rCtx.fillStyle = `rgba(220,220,220,${(0.04 + rand() * 0.08).toFixed(3)})`
    rCtx.fillRect(px, py, 2, len)
  }

  return {
    map: configureTex(col, 3, 3, true),
    bumpMap: configureTex(bmp, 3, 3, false),
    roughnessMap: configureTex(rgh, 3, 3, false),
  }
}

/**
 * Влажный бетон пола литейного двора (тёмные лужи с мягким бликом расплава)
 */
export function createWetConcreteTextures() {
  const w = 512, h = 512
  const col = makeCanvas(w, h)
  const bmp = makeCanvas(w, h)
  const rgh = makeCanvas(w, h)
  const cCtx = col.getContext('2d')
  const bCtx = bmp.getContext('2d')
  const rCtx = rgh.getContext('2d')
  const rand = mulberry32(9001)

  cCtx.fillStyle = '#101115'
  cCtx.fillRect(0, 0, w, h)
  bCtx.fillStyle = '#808080'
  bCtx.fillRect(0, 0, w, h)
  rCtx.fillStyle = '#b4b4b4'
  rCtx.fillRect(0, 0, w, h)

  // Влажные участки (низкая шероховатость -> чёткие тёплые отражения)
  for (let i = 0; i < 42; i++) {
    const x = rand() * w
    const y = rand() * h
    const rad = 28 + rand() * 95
    const grad = rCtx.createRadialGradient(x, y, rad * 0.1, x, y, rad)
    const wet = rand() > 0.38 ? 38 : 195
    grad.addColorStop(0, `rgba(${wet},${wet},${wet},0.82)`)
    grad.addColorStop(1, `rgba(${wet},${wet},${wet},0)`)
    rCtx.fillStyle = grad
    rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2)

    const cGrad = cCtx.createRadialGradient(x, y, 4, x, y, rad)
    const tint = wet < 80 ? 'rgba(6,7,9,0.55)' : 'rgba(26,28,33,0.22)'
    cGrad.addColorStop(0, tint)
    cGrad.addColorStop(1, 'rgba(0,0,0,0)')
    cCtx.fillStyle = cGrad
    cCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }

  // Плиты бетонного пола и деформационные швы
  cCtx.strokeStyle = 'rgba(4,4,6,0.65)'
  cCtx.lineWidth = 2
  bCtx.strokeStyle = '#303030'
  bCtx.lineWidth = 2
  for (let i = 0; i < 4; i++) {
    const pos = i * 128 + 1
    cCtx.beginPath(); cCtx.moveTo(pos, 0); cCtx.lineTo(pos, h); cCtx.stroke()
    cCtx.beginPath(); cCtx.moveTo(0, pos); cCtx.lineTo(w, pos); cCtx.stroke()
    bCtx.beginPath(); bCtx.moveTo(pos, 0); bCtx.lineTo(pos, h); bCtx.stroke()
    bCtx.beginPath(); bCtx.moveTo(0, pos); bCtx.lineTo(w, pos); bCtx.stroke()
  }

  // Зернистость бетона и крошка шлака
  for (let i = 0; i < 6000; i++) {
    const px = rand() * w
    const py = rand() * h
    const s = 1 + rand() * 2
    const v = Math.floor(rand() * 255)
    bCtx.fillStyle = `rgba(${v},${v},${v},0.16)`
    bCtx.fillRect(px, py, s, s)
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(38,38,44,0.09)' : 'rgba(4,4,6,0.14)'
    cCtx.fillRect(px, py, s, s)
  }

  return {
    map: configureTex(col, 6, 6, true),
    bumpMap: configureTex(bmp, 6, 6, false),
    roughnessMap: configureTex(rgh, 6, 6, false),
  }
}

/**
 * Мягкий радиальный спрайт для искр и клубов дыма
 */
export function createSoftGlowTexture() {
  const s = 64
  const c = makeCanvas(s, s)
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  g.addColorStop(0.0, 'rgba(255,255,255,1)')
  g.addColorStop(0.28, 'rgba(255,235,200,0.75)')
  g.addColorStop(0.65, 'rgba(255,120,30,0.18)')
  g.addColorStop(1.0, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, s, s)
  const tex = new THREE.CanvasTexture(c)
  tex.needsUpdate = true
  return tex
}

/**
 * Процедурная карта окружения ночного цеха:
 * почти чёрный купол с приглушённым тёплым отсветом расплава снизу (без белых студийных софтбоксов).
 */
export function createFoundryEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x070709)

  // Приглушённые тёмные стены цеха и едва заметный тёплый отблеск от печей
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        void main() {
          float y = vPos.y;
          // Холодный почти чёрный верх цеха
          vec3 col = mix(vec3(0.025, 0.027, 0.035), vec3(0.008, 0.009, 0.012), smoothstep(-0.2, 0.85, y));
          // Слабый тёплый отблеск в нижней полусфере от соседних плавок и горячего горна
          float hearthGlow = exp(-pow((y + 0.12) * 3.4, 2.0)) * (0.45 + 0.55 * max(0.0, vPos.z));
          col += vec3(0.42, 0.14, 0.03) * hearthGlow * 0.48;
          // Едва заметный стальной рефлекс сбоку для читаемости граней кожуха
          float sideRim = pow(max(0.0, 1.0 - abs(y - 0.25) * 2.2), 2.5) * max(0.0, -vPos.x);
          col += vec3(0.09, 0.10, 0.13) * sideRim * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  )
  envScene.add(room)

  const rt = pmrem.fromScene(envScene, 0.04)
  pmrem.dispose()
  room.geometry.dispose()
  room.material.dispose()
  return rt.texture
}

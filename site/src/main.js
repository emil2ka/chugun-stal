import './style.css'
import * as THREE from 'three'
import { STOPS, FURNACE_ZONES } from './data.js'
import { createFoundryEnvMap } from './textures.js'
import { buildWorkshop } from './workshop.js'
import { buildBlastFurnace } from './furnace.js'
import { buildRawStations } from './stations-raw.js'
import { buildSteelStations } from './stations-steel.js'
import { buildParticles } from './particles.js'
import { createPostPipeline } from './post.js'
import { createUI } from './ui.js'
import { renderReportHTML } from './report.js'

const params = new URLSearchParams(location.search)
const IS_DEBUG = params.has('debug')
const IS_FAST = params.has('fast')
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const canvas = document.getElementById('scene')
const fallbackEl = document.getElementById('webgl-fallback')
const fpsBadge = document.getElementById('fps-badge')
if (IS_DEBUG && fpsBadge) fpsBadge.hidden = false

function smootherstep(x) {
  const t = Math.max(0, Math.min(1, x))
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function initRenderer() {
  try {
    const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 unavailable')
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      antialias: true,
      powerPreference: 'high-performance',
    })
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    return renderer
  } catch (err) {
    console.warn('WebGL2 fallback:', err)
    if (fallbackEl) {
      fallbackEl.hidden = false
      fallbackEl.innerHTML = `<div class="report-wrap" style="margin:auto">${renderReportHTML()}</div>`
      const pb = fallbackEl.querySelector('#btn-print-report')
      if (pb) pb.addEventListener('click', () => window.print())
    }
    return null
  }
}

const renderer = initRenderer()

if (renderer) {
  let width = window.innerWidth
  let height = window.innerHeight
  let isPortrait = width / height < 0.9
  const maxDpr = 1.75
  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr)

  renderer.setPixelRatio(dpr)
  renderer.setSize(width, height)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0d0e13)
  scene.fog = new THREE.FogExp2(0x0d0e13, 0.022)
  scene.environment = createFoundryEnvMap(renderer)
  scene.environmentIntensity = 1.35

  const camera = new THREE.PerspectiveCamera(isPortrait ? 45 : 36, width / height, 0.1, 160)

  // Сборка единого ночного цеха и всех 3D-станций
  const workshop = buildWorkshop(scene)
  const rawStations = buildRawStations(scene)
  const furnace = buildBlastFurnace()
  furnace.root.rotation.y = 0.16
  scene.add(furnace.root)
  const steelStations = buildSteelStations(scene)
  const particles = buildParticles(scene, { isMobile: isPortrait || width < 768 })
  const post = createPostPipeline(renderer, scene, camera, width, height)
  post.setPixelRatio(dpr)

  // 16 ключевых точек CatmullRom-сплайна камеры вдоль всего пути тонны металла
  // (00 обложка у горна -> 01 изделия -> 02 сырьё -> 03 руды -> 04 домна -> 05 плавка -> 06 чугун -> ... -> 15 отчёт)
  const STOP_RIGS = [
    // 00 #start — домна в разрезе (разжигается при удержании!)
    { pos: [0.55, 4.68, 16.0], look: [-0.15, 4.55, 0.0], light: [0, 5.2, 5.8, 0xffa654, 65], sparkX: 0 },
    // 01 #primenenie (x = -36)
    { pos: [-35.6, 3.15, 11.2], look: [-36.0, 1.55, 0.0], light: [-36, 4.8, 5.2, 0xffc078, 125], sparkX: -36 },
    // 02 #syrye (x = -24)
    { pos: [-23.8, 3.35, 10.4], look: [-24.0, 1.45, 0.0], light: [-24, 5.0, 4.5, 0xffbe74, 125], sparkX: -24 },
    // 03 #rudy (x = -14.5)
    { pos: [-14.3, 3.2, 10.2], look: [-14.5, 2.25, 0.0], light: [-14.5, 4.6, 5.2, 0xffc482, 130], sparkX: -14.5 },
    // 04 #domna (x = 0) — динамически смещается по высоте выбранной зоны (200..2000 °C)
    { pos: [0.55, 4.68, 15.8], look: [-0.15, 4.55, 0.0], light: [0, 5.4, 5.8, 0xffa654, 68], sparkX: 0 },
    // 05 #plavka (x = 0) — оператор плавки (чуть шире, чтобы видны были и колошник, и лётка)
    { pos: [-0.4, 6.2, 18.8], look: [-0.3, 5.6, 0.0], light: [0, 6.2, 6.4, 0xffa654, 72], sparkX: 0 },
    // 06 #chugun (x = +12) — чугуновозный ковш (вид сверху-спереди в расплав) и горячие чушки
    { pos: [12.4, 4.65, 10.8], look: [12.0, 1.55, 1.6], light: [12, 5.0, 5.8, 0xffae62, 115], sparkX: 12 },
    // 07 #voprosy1 (x = +19) — пролёт вдоль колеи
    { pos: [19.2, 3.6, 12.6], look: [20.5, 2.0, 0.5], light: [19, 4.6, 5.2, 0xff9a48, 72], sparkX: 14 },
    // 08 #stal (x = +28) — развилка рельсов к 3 агрегатам
    { pos: [27.2, 4.45, 12.8], look: [28.4, 1.25, 0.8], light: [28, 5.2, 5.4, 0xffad60, 115], sparkX: 28 },
    // 09 #martin (x = +40) — мартеновская печь в разрезе + регенераторы
    { pos: [40.2, 3.3, 12.2], look: [40.0, 2.55, 0.0], light: [40, 4.8, 5.6, 0xffa452, 105], sparkX: 40 },
    // 10 #konverter (x = +54) — кислородный конвертер 360°
    { pos: [54.4, 4.35, 13.8], look: [54.0, 3.7, 0.0], light: [54, 5.8, 5.8, 0xffb264, 115], sparkX: 54 },
    // 11 #elektro (x = +68) — дуговая электропечь (3 электрода)
    { pos: [68.4, 3.85, 12.2], look: [68.0, 2.75, 0.0], light: [68, 5.4, 5.4, 0xffba72, 110], sparkX: 68 },
    // 12 #sravnenie (x = +82) — 3 агрегата рядом
    { pos: [82.0, 3.45, 14.2], look: [82.0, 1.65, 0.0], light: [82, 5.2, 6.0, 0xffb266, 115], sparkX: 82 },
    // 13 #voprosy2 (x = +90)
    { pos: [90.0, 3.8, 14.5], look: [85.0, 2.1, 0.0], light: [86, 5.0, 5.4, 0xff9a4a, 78], sparkX: 82 },
    // 14 #test (x = +98)
    { pos: [96.0, 4.1, 15.0], look: [84.0, 2.2, 0.0], light: [88, 5.0, 5.4, 0xff9244, 72], sparkX: 82 },
    // 15 #otchet (x = +106)
    { pos: [102.0, 4.4, 15.6], look: [86.0, 2.4, 0.0], light: [90, 5.0, 5.4, 0xff9244, 65], sparkX: 82 },
  ]

  // CatmullRom-сплайны для позиции и взгляда камеры (t ∈ [0..1])
  const posCurve = new THREE.CatmullRomCurve3(
    STOP_RIGS.map((r) => new THREE.Vector3(...r.pos)),
    false,
    'centripetal',
    0.5
  )
  const lookCurve = new THREE.CatmullRomCurve3(
    STOP_RIGS.map((r) => new THREE.Vector3(...r.look)),
    false,
    'centripetal',
    0.5
  )

  const MAX_STOP = STOPS.length - 1
  const nav = {
    t: 0,
    targetT: 0,
    animFromT: 0,
    animToT: 0,
    animP: 1,
    animDur: 0.85,
    stopIdx: 0,
    furnaceZoneIdx: 5, // 1500 °C Заплечики по умолчанию
    furnaceCamYOffset: 0,
    targetFurnaceCamYOffset: 0,
  }

  let sparkBoost = 1.0

  // --- Инициализация UI и всех интерактивных обработчиков ---
  const ui = createUI({
    isFast: IS_FAST,
    onNavigate: (idx) => goToStop(idx),
    onIgniteProgress: (v) => {
      furnace.setHeatLevel(0.05 + v * 0.95)
      furnace.setBlastLevel(0.05 + v * 0.95)
      workshop.setIgnite(0.08 + v * 0.92)
      sparkBoost = 0.25 + v * 1.15
    },
    onIgniteComplete: () => {
      furnace.setHeatLevel(1.0)
      furnace.setBlastLevel(1.0)
      workshop.setIgnite(1.0)
      sparkBoost = 1.0
    },
    onProductSelect: (i) => rawStations.setProduct(i),
    onRawSelect: (i) => rawStations.setRaw(i),
    onOreSelect: (i) => rawStations.setOre(i),
    onFurnaceZoneSelect: (zIdx) => {
      nav.furnaceZoneIdx = zIdx
      const z = FURNACE_ZONES[zIdx]
      nav.targetFurnaceCamYOffset = z.camY - 4.68
      updateCalloutContent(z)
    },
    onDropCharge: (kind) => {
      furnace.dropChargeLayer(kind)
      nav.targetFurnaceCamYOffset = 3.2
    },
    onBlastChange: (v) => {
      furnace.setBlastLevel(v)
      furnace.setHeatLevel(0.25 + v * 0.85)
      workshop.setIgnite(0.3 + v * 0.85)
      sparkBoost = 0.6 + v * 1.1
      nav.targetFurnaceCamYOffset = -0.8
    },
    onTapOpen: (open) => {
      furnace.setTapOpen(open)
      nav.targetFurnaceCamYOffset = -2.1
    },
    onMartinValve: (dir) => steelStations.setMartinDir(dir),
    onMartinHeat: (h) => steelStations.setMartinHeat(h),
    onConverterAngle: (deg) => steelStations.setConverterAngleDeg(deg),
    onConverterBlow: (v) => {
      steelStations.setConverterBlow(v)
      sparkBoost = 1.0 + v * 1.9
    },
    onElectroDepth: (d) => {
      steelStations.setElectroDepth(d)
      sparkBoost = d > 0.62 ? 1.8 : 0.8
    },
    onElectroMode: (m) => steelStations.setElectroMode(m),
  })

  // --- Элементы 3D-выноски доменной печи ---
  const calloutBox = document.getElementById('zone-callout')
  const calloutSvg = document.getElementById('callout-svg')
  const line1 = document.getElementById('callout-line-1')
  const line2 = document.getElementById('callout-line-2')
  const crossG = document.getElementById('callout-cross')
  const zcZone = document.getElementById('zc-zone')
  const zcProc = document.getElementById('zc-proc')
  const zcTemp = document.getElementById('zc-temp')
  const zcRx = document.getElementById('zc-rx')

  function updateCalloutContent(z) {
    zcZone.textContent = `[${z.zone.toUpperCase()}]`
    zcProc.textContent = z.process.toUpperCase()
    zcTemp.innerHTML = `${z.temp.replace(' °C', '')} <span class="zone-unit">°C</span>`
    zcRx.innerHTML = z.reactions.join('<br>')
  }
  updateCalloutContent(FURNACE_ZONES[nav.furnaceZoneIdx])

  function syncStopSideEffects(idx) {
    const rig = STOP_RIGS[idx]
    workshop.setStationLight(...rig.light)
    particles.setZone(rig.sparkX, sparkBoost)

    if (idx === 4) {
      const z = FURNACE_ZONES[nav.furnaceZoneIdx]
      nav.targetFurnaceCamYOffset = z.camY - 4.68
      updateCalloutContent(z)
      furnace.setTapOpen(true)
    } else if (idx === 5) {
      // В режиме оператора #plavka стартуем с закрытой лётки, пока зритель её не откроет
      furnace.setTapOpen(ui.state.tapOpened)
      nav.targetFurnaceCamYOffset = 0
    } else {
      nav.targetFurnaceCamYOffset = 0
      if (idx === 0 && !ui.state.ignited) {
        furnace.setHeatLevel(0.05)
        furnace.setBlastLevel(0.05)
        workshop.setIgnite(0.08)
      } else {
        furnace.setHeatLevel(1.0)
        furnace.setBlastLevel(1.0)
        workshop.setIgnite(1.0)
        furnace.setTapOpen(true)
      }
    }
    sparkBoost = 1.0

    const hash = `#${STOPS[idx].id}`
    if (location.hash !== hash) {
      history.replaceState(null, '', hash)
    }
    ui.renderStop(idx)
  }

  function goToStop(idx, instant = false) {
    const clamped = Math.max(0, Math.min(MAX_STOP, idx))
    const targetT = clamped / MAX_STOP
    nav.stopIdx = clamped
    nav.targetT = targetT
    if (instant || REDUCED_MOTION) {
      nav.t = targetT
      nav.animP = 1
    } else {
      nav.animFromT = nav.t
      nav.animToT = targetT
      nav.animP = 0
      const dist = Math.abs(nav.animToT - nav.animFromT)
      const baseDur = THREE.MathUtils.clamp(0.62 + dist * 1.4, 0.62, 1.15)
      nav.animDur = IS_FAST ? baseDur * 0.25 : baseDur
    }
    syncStopSideEffects(clamped)
  }

  // --- Скролл (колесо, свайп) + клавиатура (↑↓/PageUp/PageDown/Пробел) + хэш ---
  let wheelAccum = 0
  let wheelLock = 0

  function isInsideScrollableOverlay(target) {
    const ov = target && target.closest && target.closest('#overlay-panel, .stop-drawer, .stage-panel')
    if (!ov || ov.hidden) return false
    return ov.scrollHeight > ov.clientHeight + 4
  }

  window.addEventListener(
    'wheel',
    (e) => {
      if (!ui.state.ignited) return
      if (isInsideScrollableOverlay(e.target)) {
        const ov = e.target.closest('#overlay-panel, .stop-drawer, .stage-panel')
        const atTop = ov.scrollTop <= 1
        const atBot = ov.scrollTop + ov.clientHeight >= ov.scrollHeight - 2
        if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atBot)) return
      }
      e.preventDefault()
      const now = performance.now()
      if (now < wheelLock) return
      wheelAccum += e.deltaY
      if (Math.abs(wheelAccum) >= 48) {
        const dir = wheelAccum > 0 ? 1 : -1
        wheelAccum = 0
        wheelLock = now + (IS_FAST ? 120 : 420)
        goToStop(nav.stopIdx + dir)
      }
    },
    { passive: false }
  )

  // Свайп пальцем на мобильных
  let touchStartY = 0
  window.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 1) touchStartY = e.touches[0].clientY
    },
    { passive: true }
  )
  window.addEventListener(
    'touchend',
    (e) => {
      if (!ui.state.ignited || e.changedTouches.length !== 1) return
      if (isInsideScrollableOverlay(e.target)) return
      const dy = touchStartY - e.changedTouches[0].clientY
      if (Math.abs(dy) > 54) {
        goToStop(nav.stopIdx + (dy > 0 ? 1 : -1))
      }
    },
    { passive: true }
  )

  // Клавиатура
  window.addEventListener('keydown', (e) => {
    if (!ui.state.ignited) return
    const tag = document.activeElement && document.activeElement.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA') return
    if (e.code === 'ArrowDown' || e.code === 'PageDown' || (e.code === 'Space' && !e.shiftKey)) {
      e.preventDefault()
      goToStop(nav.stopIdx + 1)
    } else if (e.code === 'ArrowUp' || e.code === 'PageUp' || (e.code === 'Space' && e.shiftKey)) {
      e.preventDefault()
      goToStop(nav.stopIdx - 1)
    } else if (e.code === 'Escape' && ui.state.drawerOpen) {
      ui.setDrawer(false)
    }
  })

  // Поддержка прямых ссылок с якорями (#domna, #konverter, #otchet и т. д.)
  function applyInitialHash() {
    const h = location.hash.replace('#', '').trim()
    if (!h || h === 'start') {
      furnace.setHeatLevel(0.05)
      furnace.setBlastLevel(0.05)
      workshop.setIgnite(0.08)
      return
    }
    const found = STOPS.findIndex((s) => s.id === h)
    if (found >= 0) {
      ui.finishIgnite(true)
      goToStop(found, true)
    }
  }
  window.addEventListener('hashchange', () => {
    const h = location.hash.replace('#', '').trim()
    const found = STOPS.findIndex((s) => s.id === h)
    if (found >= 0 && found !== nav.stopIdx) {
      if (!ui.state.ignited) ui.finishIgnite(true)
      goToStop(found)
    }
  })

  // Лёгкий параллакс мыши
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 }
  window.addEventListener('pointermove', (e) => {
    if (REDUCED_MOTION || isPortrait) return
    mouse.tx = (e.clientX / width - 0.5) * 2
    mouse.ty = (e.clientY / height - 0.5) * 2
  })

  // Проекция 3D-точки выбранной зоны домны (#domna)
  const projVec = new THREE.Vector3()
  const worldVec = new THREE.Vector3()

  function updateZoneCallout() {
    const show = ui.state.ignited && nav.stopIdx === 4 && nav.animP > 0.75
    calloutBox.hidden = !show
    calloutSvg.style.opacity = show ? '1' : '0'
    if (!show) return

    const z = FURNACE_ZONES[nav.furnaceZoneIdx]
    const anchor = furnace.anchors[z.id] || furnace.anchors.zaplechiki
    worldVec.copy(anchor)
    furnace.root.localToWorld(worldVec)
    projVec.copy(worldVec).project(camera)

    const sx = (projVec.x * 0.5 + 0.5) * width
    const sy = (-projVec.y * 0.5 + 0.5) * height

    crossG.setAttribute('transform', `translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`)

    if (isPortrait) {
      const rect = calloutBox.getBoundingClientRect()
      const tx = Math.min(rect.right - 20, Math.max(rect.left + 20, sx))
      const ty = rect.bottom
      line1.setAttribute('x1', sx.toFixed(1))
      line1.setAttribute('y1', (sy - 8).toFixed(1))
      line1.setAttribute('x2', tx.toFixed(1))
      line1.setAttribute('y2', ty.toFixed(1))
      line2.setAttribute('x1', '0')
      line2.setAttribute('y1', '0')
      line2.setAttribute('x2', '0')
      line2.setAttribute('y2', '0')
    } else {
      const labelX = Math.min(width - 335, Math.max(sx + 150, width * 0.67))
      const elbowX = Math.min(labelX - 42, sx + 52)
      const elbowY = THREE.MathUtils.clamp(sy - 18, 110, height - 150)

      line1.setAttribute('x1', (sx + 8).toFixed(1))
      line1.setAttribute('y1', (sy - 3).toFixed(1))
      line1.setAttribute('x2', elbowX.toFixed(1))
      line1.setAttribute('y2', elbowY.toFixed(1))

      line2.setAttribute('x1', elbowX.toFixed(1))
      line2.setAttribute('y1', elbowY.toFixed(1))
      line2.setAttribute('x2', (labelX - 10).toFixed(1))
      line2.setAttribute('y2', elbowY.toFixed(1))

      calloutBox.style.left = `${labelX.toFixed(1)}px`
      calloutBox.style.top = `${elbowY.toFixed(1)}px`
    }
  }

  const camPosTmp = new THREE.Vector3()
  const camLookTmp = new THREE.Vector3()

  function updateCamera(dt, elapsed) {
    if (nav.animP < 1) {
      nav.animP = Math.min(1, nav.animP + dt / nav.animDur)
      const eased = smootherstep(nav.animP)
      nav.t = THREE.MathUtils.lerp(nav.animFromT, nav.animToT, eased)
    }

    posCurve.getPoint(nav.t, camPosTmp)
    lookCurve.getPoint(nav.t, camLookTmp)

    // Плавный подъём/спуск камеры вдоль зон домны в #domna и #plavka
    nav.furnaceCamYOffset += (nav.targetFurnaceCamYOffset - nav.furnaceCamYOffset) * 0.08
    if (nav.stopIdx === 4 || nav.stopIdx === 5) {
      camPosTmp.y += nav.furnaceCamYOffset
      camLookTmp.y += nav.furnaceCamYOffset
    }

    // Портретный телефон: камера чуть шире и сдвигаем сцену вверх над нижней панелью 45vh
    if (isPortrait) {
      camPosTmp.z += 3.8
      camLookTmp.y -= 1.65
    }

    mouse.x += (mouse.tx - mouse.x) * 0.05
    mouse.y += (mouse.ty - mouse.y) * 0.05
    const breathX = REDUCED_MOTION ? 0 : Math.sin(elapsed * 0.28) * 0.12
    const breathY = REDUCED_MOTION ? 0 : Math.cos(elapsed * 0.22) * 0.05

    camera.position.set(
      camPosTmp.x + mouse.x * 0.65 + breathX,
      camPosTmp.y - mouse.y * 0.35 + breathY,
      camPosTmp.z
    )
    camera.lookAt(camLookTmp)
  }

  window.addEventListener('resize', () => {
    width = window.innerWidth
    height = window.innerHeight
    isPortrait = width / height < 0.9
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr)
    camera.fov = isPortrait ? 45 : 36
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height)
    post.setSize(width, height)
    post.setPixelRatio(dpr)
    particles.setPixelRatio(dpr)
  })

  // Адаптивное снижение качества при FPS < 40 в течение 5 секунд
  let fpsFrames = 0
  let fpsLast = performance.now()
  let lowFpsSeconds = 0
  let degraded = false

  const clock = new THREE.Clock()
  let elapsed = 0

  applyInitialHash()

  function animate() {
    requestAnimationFrame(animate)
    const dt = Math.min(clock.getDelta(), 0.05)
    const speed = IS_FAST ? 4.0 : 1.0
    elapsed += dt * (REDUCED_MOTION ? 0.25 : speed)

    ui.tick(dt)
    furnace.update(elapsed, dt)
    rawStations.update(elapsed)
    steelStations.update(elapsed)
    workshop.update(elapsed)
    particles.update(elapsed)
    post.update(elapsed)

    updateCamera(dt, elapsed)
    updateZoneCallout()
    post.composer.render()

    fpsFrames++
    const now = performance.now()
    if (now - fpsLast >= 1000) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsLast))
      if (IS_DEBUG && fpsBadge) {
        fpsBadge.textContent = `${fps} FPS · t=${nav.t.toFixed(2)} [${STOPS[nav.stopIdx].num}]`
      }
      if (fps < 40 && !degraded) {
        lowFpsSeconds++
        if (lowFpsSeconds >= 5) {
          degraded = true
          particles.setQuality(0.45)
          post.bloomPass.strength = 0.2
        }
      } else {
        lowFpsSeconds = 0
      }
      fpsFrames = 0
      fpsLast = now
    }
  }

  document.fonts.ready.then(() => {
    window.__app = {
      ready: true,
      go(idOrIdx) {
        if (!ui.state.ignited) ui.finishIgnite(true)
        const idx = typeof idOrIdx === 'number' ? idOrIdx : STOPS.findIndex((s) => s.id === idOrIdx)
        if (idx >= 0) goToStop(idx, true)
      },
      ignite() {
        ui.finishIgnite(true)
      },
      setFurnaceZone(i) {
        nav.furnaceZoneIdx = i
        ui.state.furnaceZoneIdx = i
        const z = FURNACE_ZONES[i]
        nav.targetFurnaceCamYOffset = z.camY - 4.68
        nav.furnaceCamYOffset = nav.targetFurnaceCamYOffset
        updateCalloutContent(z)
        ui.renderStop(4)
      },
      setElectro(depth) {
        ui.state.electroDepth = depth
        steelStations.setElectroDepth(depth / 100)
        ui.renderStop(11)
      },
      setConverter(deg, blow = 0) {
        ui.state.convDeg = deg
        steelStations.setConverterAngleDeg(deg)
        steelStations.setConverterBlow(blow)
        ui.renderStop(10)
      },
      getStop: () => STOPS[nav.stopIdx].id,
      stops: STOPS.map((s) => s.id),
    }
  })

  animate()
}

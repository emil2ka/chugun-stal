import * as THREE from 'three'
import { createDarkSteelTextures, createFirebrickTextures } from './textures.js'
import { createMoltenPoolMaterial, createMoltenStreamMaterial, createTuyereJetMaterial } from './shaders.js'

/**
 * Станции после доменной печи:
 * 06 (#chugun, x = +12): чугуновозный ковш и горячие чушки чугуна
 * 08 (#stal, x = +28): развилка рельсов к трём сталеплавильным агрегатам
 * 09 (#martin, x = +40): мартеновская печь в разрезе с регенераторами и перекидным клапаном
 * 10 (#konverter, x = +54): кислородный конвертер (поворот 360°, фурма O₂, слив в 2 ковша)
 * 11 (#elektro, x = +68): дуговая электропечь (3 графитовых электрода + живая дуга)
 * 12 (#sravnenie, x = +82): три агрегата рядом для сравнения
 */
export function buildSteelStations(scene) {
  const root = new THREE.Group()
  root.name = 'SteelStations'

  const steelTex = createDarkSteelTextures()
  const brickTex = createFirebrickTextures()

  const steelMat = new THREE.MeshStandardMaterial({
    map: steelTex.map,
    bumpMap: steelTex.bumpMap,
    bumpScale: 0.03,
    roughness: 0.44,
    metalness: 0.72,
    color: 0xc2cad6,
  })
  const darkIron = new THREE.MeshStandardMaterial({
    color: 0x484e5c,
    roughness: 0.5,
    metalness: 0.68,
  })
  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTex.map,
    bumpMap: brickTex.bumpMap,
    bumpScale: 0.05,
    roughness: 0.84,
    metalness: 0.06,
    color: 0xd9c2b2,
  })
  const graphiteMat = new THREE.MeshStandardMaterial({
    color: 0x3b3f4a,
    roughness: 0.36,
    metalness: 0.45,
  })
  const moltenMat = createMoltenPoolMaterial({ isSlag: false })
  const slagMat = createMoltenPoolMaterial({ isSlag: true })
  const streamMat = createMoltenStreamMaterial()

  function createLadle(scale = 1) {
    const g = new THREE.Group()
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.82, 1.65, 24, 1, true), steelMat)
    body.position.y = 0.85
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.14, 24), darkIron)
    bot.position.y = 0.08
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 10, 24), darkIron)
    rim.rotation.x = Math.PI / 2
    rim.position.y = 1.65
    // Цапфы ковша
    const trun = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.55, 12), darkIron)
    trun.rotation.z = Math.PI / 2
    trun.position.y = 1.15
    const melt = new THREE.Mesh(new THREE.CircleGeometry(0.98, 22), moltenMat)
    melt.rotation.x = -Math.PI / 2
    melt.position.y = 1.44
    g.add(body, bot, rim, trun, melt)
    g.scale.setScalar(scale)
    return g
  }

  // =========================================================================
  // СТАНЦИЯ 06 (#chugun, x = +12): чугуновозный ковш на платформе + чушки чугуна
  // =========================================================================
  const st06 = new THREE.Group()
  st06.position.set(12, 0, 0)

  const carFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.36, 2.2), darkIron)
  carFrame.position.set(0, 0.56, 2.55)
  st06.add(carFrame)
  for (const wx of [-1.15, 1.15]) {
    for (const wz of [2.0, 3.1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 16), steelMat)
      wheel.rotation.x = Math.PI / 2
      wheel.position.set(wx, 0.34, wz)
      st06.add(wheel)
    }
  }
  const bigLadle = createLadle(1.15)
  bigLadle.position.set(0, 0.72, 2.55)
  st06.add(bigLadle)

  // Горячие чугунные чушки на полу позади тележки
  const ingotMat = new THREE.MeshStandardMaterial({
    color: 0x3b2722,
    emissive: new THREE.Color(0xc93b08),
    emissiveIntensity: 0.75,
    roughness: 0.58,
    metalness: 0.72,
  })
  for (let i = 0; i < 6; i++) {
    const ingot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.95), ingotMat)
    ingot.position.set(-1.6 + i * 0.64, 0.1, -0.85)
    ingot.rotation.y = 0.08
    st06.add(ingot)
  }
  root.add(st06)

  // =========================================================================
  // СТАНЦИЯ 08 (#stal, x = +28): развилка рельсов к 3 сталеплавильным агрегатам
  // =========================================================================
  const st08 = new THREE.Group()
  st08.position.set(28, 0, 0)

  const forkLadle = createLadle(1.0)
  forkLadle.position.set(-2.4, 0.38, 2.55)
  const forkCart = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 1.8), darkIron)
  forkCart.position.set(-2.4, 0.22, 2.55)
  st08.add(forkCart, forkLadle)

  // 3 расходящиеся ветки рельсов со светящимися направляющими полосками
  const branchGlowMats = []
  const branchConfigs = [
    { zEnd: -2.4, xEnd: 4.5 }, // Мартен
    { zEnd: 0.3, xEnd: 5.0 },  // Конвертер
    { zEnd: 3.1, xEnd: 4.5 },  // Электропечь
  ]
  branchConfigs.forEach((b) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.1, 0.05, 2.55),
      new THREE.Vector3(1.4, 0.05, (2.55 + b.zEnd) * 0.5),
      new THREE.Vector3(b.xEnd, 0.05, b.zEnd),
    ])
    const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.55, 0.12) })
    branchGlowMats.push(gm)
    const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.045, 6, false), gm)
    st08.add(line)

    // Указательный портал в конце ветки
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.16), darkIron)
    beacon.position.set(b.xEnd, 0.68, b.zEnd)
    st08.add(beacon)
  })
  root.add(st08)

  // =========================================================================
  // СТАНЦИЯ 09 (#martin, x = +40): Мартеновская печь в разрезе + регенераторы
  // =========================================================================
  const st09 = new THREE.Group()
  st09.position.set(40, 0, 0)

  // Нижний блок: два регенератора (левый и правый) с перекидным клапаном между ними
  const regLMat = new THREE.MeshStandardMaterial({
    map: brickTex.map,
    bumpMap: brickTex.bumpMap,
    bumpScale: 0.05,
    roughness: 0.88,
    color: 0x5c3a2c,
    emissive: new THREE.Color(0xd9480c),
    emissiveIntensity: 0.55,
  })
  const regRMat = new THREE.MeshStandardMaterial({
    map: brickTex.map,
    bumpMap: brickTex.bumpMap,
    bumpScale: 0.05,
    roughness: 0.88,
    color: 0x452d26,
    emissive: new THREE.Color(0x7a1f0a),
    emissiveIntensity: 0.16,
  })

  // Регенератор левый и правый (сетчатая огнеупорная насадка видна в разрезе)
  const regL = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.55, 1.8), regLMat)
  regL.position.set(-2.35, 0.82, 0)
  const regR = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.55, 1.8), regRMat)
  regR.position.set(2.35, 0.82, 0)
  st09.add(regL, regR)

  // Кирпичные решётки насадки спереди регенераторов
  for (const rx of [-2.35, 2.35]) {
    for (let r = 0; r < 3; r++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.12), darkIron)
      bar.position.set(rx, 0.42 + r * 0.38, 0.94)
      st09.add(bar)
    }
  }

  // Перекидной клапан внизу по центру
  const valveHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.72, 16), darkIron)
  valveHousing.rotation.x = Math.PI / 2
  valveHousing.position.set(0, 0.72, 0.2)
  const valveFlap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 0.48), steelMat)
  valveFlap.position.set(0, 0.72, 0.56)
  valveFlap.rotation.z = 0.55
  st09.add(valveHousing, valveFlap)

  // Верхняя рабочая камера мартеновской печи (под + ванна стали + арочный свод)
  const hearthDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 2.4), brickMat)
  hearthDeck.position.set(0, 2.05, 0)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.0, 2.1, 0.45), brickMat)
  backWall.position.set(0, 3.25, -0.95)
  const sideWallL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.1, 2.2), brickMat)
  sideWallL.position.set(-3.35, 3.25, 0)
  const sideWallR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.1, 2.2), brickMat)
  sideWallR.position.set(3.35, 3.25, 0)

  // Арочный огнеупорный свод над ванной
  const roofCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.45, 4.15, 0),
    new THREE.Vector3(-1.6, 4.78, 0),
    new THREE.Vector3(0, 4.92, 0),
    new THREE.Vector3(1.6, 4.78, 0),
    new THREE.Vector3(3.45, 4.15, 0),
  ])
  const roofShape = new THREE.Shape()
  roofShape.moveTo(-3.55, 4.05)
  roofShape.quadraticCurveTo(0, 5.4, 3.55, 4.05)
  roofShape.lineTo(3.55, 4.48)
  roofShape.quadraticCurveTo(0, 5.85, -3.55, 4.48)
  roofShape.closePath()
  const roof = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roofShape, { depth: 2.35, bevelEnabled: false }),
    brickMat
  )
  roof.position.z = -1.18
  // Стальные стойки каркаса мартеновской печи
  for (const sx of [-3.5, -1.7, 1.7, 3.5]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.6, 0.16), darkIron)
    pillar.position.set(sx, 2.3, 1.15)
    st09.add(pillar)
  }
  st09.add(hearthDeck, backWall, sideWallL, sideWallR, roof)

  // Широкая неглубокая ванна расплавленной стали внутри мартена
  const martinBath = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.42, 1.72), moltenMat)
  martinBath.position.set(0, 2.52, 0.08)
  st09.add(martinBath)

  // Дымоходы и анимированные стрелки потоков газа/воздуха и дыма
  const flowArrows = []
  const arrowGeo = new THREE.ConeGeometry(0.14, 0.42, 8)
  arrowGeo.rotateZ(-Math.PI / 2)
  const hotArrowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.1, 0.35) })
  const smokeArrowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.25, 0.12) })

  for (let i = 0; i < 8; i++) {
    const a = new THREE.Mesh(arrowGeo, i < 4 ? hotArrowMat : smokeArrowMat)
    st09.add(a)
    flowArrows.push({ mesh: a, phase: (i % 4) / 4, isHot: i < 4 })
  }

  // Язык пламени факела над ванной (мягкий объёмный шейдер без резких рёбер)
  const martinFlameMat = createTuyereJetMaterial()
  const flameCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.54, 3.6, 20, 1, true),
    martinFlameMat
  )
  flameCone.position.set(-0.6, 3.38, 0.1)
  flameCone.rotation.z = -Math.PI / 2
  st09.add(flameCone)

  root.add(st09)

  // =========================================================================
  // СТАНЦИЯ 10 (#konverter, x = +54): Кислородный конвертер 360° + продувка O₂
  // =========================================================================
  const st10 = new THREE.Group()
  st10.position.set(54, 0, 0)

  // Две массивные опоры механизма поворота конвертера
  for (const sx of [-2.45, 2.45]) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.4, 1.55), darkIron)
    stand.position.set(sx, 2.2, 0)
    st10.add(stand)
    const bearing = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.72, 18), steelMat)
    bearing.rotation.z = Math.PI / 2
    bearing.position.set(sx, 4.1, 0)
    st10.add(bearing)
  }

  // Поворачивающийся грушевидный корпус конвертера (вращается вокруг Z или X -> вокруг Z для наглядного наклона влево/вправо!)
  const convPivot = new THREE.Group()
  convPivot.position.set(0, 4.1, 0)

  // Профиль грушевидного конвертера (разрез спереди, видна огнеупорная футеровка и расплав)
  const convProfileOuter = [
    new THREE.Vector2(0.0, -2.1),
    new THREE.Vector2(1.42, -2.0),
    new THREE.Vector2(1.88, -1.2),
    new THREE.Vector2(1.92, 0.55),
    new THREE.Vector2(1.22, 1.95),
    new THREE.Vector2(0.98, 2.38),
  ]
  const convProfileInner = [
    new THREE.Vector2(0.74, 2.38),
    new THREE.Vector2(0.98, 1.9),
    new THREE.Vector2(1.56, 0.5),
    new THREE.Vector2(1.52, -1.1),
    new THREE.Vector2(1.12, -1.68),
    new THREE.Vector2(0.0, -1.72),
  ]
  const cCut = 0.28 * Math.PI
  const cLen = Math.PI * 2 - cCut * 2

  const convShell = new THREE.Mesh(new THREE.LatheGeometry(convProfileOuter, 36, cCut, cLen), steelMat)
  const convLining = new THREE.Mesh(new THREE.LatheGeometry(convProfileInner, 32, cCut, cLen), brickMat)
  // Опорное цапфовое кольцо конвертера
  const trunRing = new THREE.Mesh(new THREE.TorusGeometry(2.04, 0.16, 10, 32), darkIron)
  trunRing.rotation.x = Math.PI / 2
  const trunAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 5.1, 16), steelMat)
  trunAxle.rotation.z = Math.PI / 2

  // Сталевыпускное отверстие сбоку
  const tapSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.65, 12), brickMat)
  tapSpout.position.set(-1.62, 1.28, 0)
  tapSpout.rotation.z = 0.72

  // Расплав чугуна/стали внутри конвертера (аккуратно внутри футеровки)
  const convMelt = new THREE.Mesh(new THREE.CylinderGeometry(1.44, 0.96, 1.18, 28), moltenMat)
  convMelt.position.y = -0.68

  convPivot.add(convShell, convLining, trunRing, trunAxle, tapSpout, convMelt)
  st10.add(convPivot)

  // Верхняя кислородная фурма (опускается в горловину при продувке O₂)
  const lanceGroup = new THREE.Group()
  lanceGroup.position.set(0, 7.6, 0)
  const lancePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.4, 14), steelMat)
  lancePipe.position.y = 1.6
  const lanceJet = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 1.3, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 1.55, 0.85),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  )
  lanceJet.position.y = -0.65
  lanceGroup.add(lancePipe, lanceJet)
  st10.add(lanceGroup)

  // Огненный факел из горловины конвертера при продувке O₂ (мягкий объёмный шейдер)
  const convPlumeMat = createTuyereJetMaterial()
  convPlumeMat.uniforms.uIntensity.value = 0.0
  const convPlume = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.24, 3.4, 20, 1, true),
    convPlumeMat
  )
  convPlume.position.set(0, 7.85, 0)
  st10.add(convPlume)

  // Два ковша перед опорами конвертера (стальной слева, шлаковая чаша справа — не пересекают стойки)
  const steelLadle = createLadle(0.82)
  steelLadle.position.set(-2.45, 0, 1.75)
  const slagPot = createLadle(0.72)
  slagPot.position.set(2.45, 0, 1.75)
  st10.add(steelLadle, slagPot)

  const convPourStream = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 2.6, 10), streamMat)
  convPourStream.position.set(-2.45, 2.3, 1.65)
  convPourStream.visible = false
  st10.add(convPourStream)

  root.add(st10)

  // =========================================================================
  // СТАНЦИЯ 11 (#elektro, x = +68): Дуговая электропечь (3 графитовых электрода + дуга)
  // =========================================================================
  const st11 = new THREE.Group()
  st11.position.set(68, 0, 0)

  // Корпус электропечи в разрезе (огнеупорная ванна + кожух + выпускной жёлоб-лётка)
  const eCut = 0.32 * Math.PI
  const eLen = Math.PI * 2 - eCut * 2
  const eOuter = [
    new THREE.Vector2(0.0, 0.55),
    new THREE.Vector2(2.35, 0.72),
    new THREE.Vector2(2.45, 2.65),
    new THREE.Vector2(2.55, 2.75),
    new THREE.Vector2(2.25, 3.28),
    new THREE.Vector2(1.15, 3.55),
  ]
  const eInner = [
    new THREE.Vector2(1.05, 3.35),
    new THREE.Vector2(2.05, 2.58),
    new THREE.Vector2(1.98, 1.15),
    new THREE.Vector2(0.0, 1.02),
  ]
  const eShell = new THREE.Mesh(new THREE.LatheGeometry(eOuter, 36, eCut, eLen), steelMat)
  const eBrick = new THREE.Mesh(new THREE.LatheGeometry(eInner, 32, eCut, eLen), brickMat)
  // Опора-люлька электропечи
  const eCradle = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.6, 2.4), darkIron)
  eCradle.position.y = 0.3
  // Выпускная лётка справа
  const eSpout = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.42), darkIron)
  eSpout.position.set(2.65, 1.65, 0.3)
  eSpout.rotation.z = -0.22
  st11.add(eShell, eBrick, eCradle, eSpout)

  // Шихта / расплавленный металл внутри электропечи
  const eBath = new THREE.Mesh(new THREE.CylinderGeometry(1.94, 1.72, 0.72, 28), moltenMat)
  eBath.position.y = 1.42
  st11.add(eBath)

  // Куски лома/шихты на поверхности ванны (меняют оттенок при переключении Переплав / Окисление)
  const scrapMat = new THREE.MeshStandardMaterial({
    color: 0x7a8391,
    roughness: 0.42,
    metalness: 0.88,
    emissive: new THREE.Color(0xff6a1a),
    emissiveIntensity: 0.25,
  })
  const scrapGroup = new THREE.Group()
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const r = (i % 3) * 0.48 + 0.25
    const chunk = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.3), scrapMat)
    chunk.position.set(Math.cos(a) * r, 1.82 + (i % 2) * 0.08, Math.sin(a) * r * 0.75)
    chunk.rotation.set(i * 0.6, i * 1.1, i * 0.4)
    scrapGroup.add(chunk)
  }
  st11.add(scrapGroup)

  // Портал и 3 вертикальных графитовых электрода на подъёмной мачте
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), darkIron)
  mast.position.set(-2.95, 3.8, -0.5)
  st11.add(mast)

  const electrodeAssembly = new THREE.Group()
  electrodeAssembly.position.y = 1.25 // 1.25 = подняты, 0.0 = опущены (зажигается дуга!)
  const elCoords = [[-0.65, -0.22], [0.0, 0.35], [0.65, -0.22]]
  const arcLines = []
  const arcGlows = []

  elCoords.forEach(([ex, ez]) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.1, 14), graphiteMat)
    rod.position.set(ex, 4.15, ez)
    // Медный токоподводящий рукав к мачте
    const armLen = Math.abs(ex - -2.95)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.14, 0.16), steelMat)
    arm.position.set((-2.95 + ex) * 0.5, 5.75, ez)
    // Раскалённый кончик электрода
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 1.1) })
    )
    tip.position.set(ex, 2.08, ez)
    arcGlows.push(tip)
    electrodeAssembly.add(rod, arm, tip)

    // Ломаная электрическая дуга (LineGeometry из 7 сегментов)
    const pts = new Float32Array(7 * 3)
    const lGeo = new THREE.BufferGeometry()
    lGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3))
    const lMat = new THREE.LineBasicMaterial({ color: new THREE.Color(2.6, 2.35, 1.8) })
    const line = new THREE.Line(lGeo, lMat)
    line.visible = false
    st11.add(line)
    arcLines.push({ line, ex, ez })
  })
  st11.add(electrodeAssembly)

  // Вспышка электрической дуги на поверхности шихты (мягкий радиальный ореол без резкой сферы)
  const arcFlashMat = new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0.0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uPower;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float core = pow(max(0.0, dot(normalize(vN), normalize(vV))), 2.2);
        vec3 col = mix(vec3(1.0, 0.55, 0.16), vec3(1.6, 1.45, 1.15), core);
        float a = core * uPower * 0.9;
        gl_FragColor = vec4(col * a, a);
      }
    `,
  })
  const arcFlash = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 14), arcFlashMat)
  arcFlash.position.set(0, 1.92, 0.15)
  st11.add(arcFlash)

  root.add(st11)

  // =========================================================================
  // СТАНЦИЯ 12 (#sravnenie, x = +82): 3 агрегата в ряд (мини-силуэты)
  // =========================================================================
  const st12 = new THREE.Group()
  st12.position.set(82, 0, 0)

  const compPlinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.28, 3.2), darkIron)
  compPlinth.position.set(0, 0.14, 0)
  st12.add(compPlinth)

  // 1) Мини-мартен (слева)
  const mMini = new THREE.Group()
  mMini.position.set(-3.7, 0.3, 0)
  const mmBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 1.2), brickMat)
  mmBase.position.y = 0.6
  const mmBath = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.35, 0.9), moltenMat)
  mmBath.position.set(0, 1.35, 0.15)
  const mmRoof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.4, 1.3), steelMat)
  mmRoof.position.y = 2.0
  mMini.add(mmBase, mmBath, mmRoof)

  // 2) Мини-конвертер (центр)
  const cMini = new THREE.Group()
  cMini.position.set(0, 1.55, 0)
  const cmBody = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.92, 2.1, 20), steelMat)
  const cmGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 16), moltenMat)
  cmGlow.position.y = 1.05
  cMini.add(cmBody, cmGlow)

  // 3) Мини-электропечь (справа)
  const eMini = new THREE.Group()
  eMini.position.set(3.7, 0.3, 0)
  const emBody = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.95, 1.35, 20), steelMat)
  emBody.position.y = 0.68
  for (const ex of [-0.32, 0, 0.32]) {
    const er = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 10), graphiteMat)
    er.position.set(ex, 1.95, 0)
    eMini.add(er)
  }
  const emGlow = new THREE.Mesh(new THREE.CircleGeometry(0.82, 18), moltenMat)
  emGlow.rotation.x = -Math.PI / 2
  emGlow.position.y = 1.37
  eMini.add(emBody, emGlow)

  st12.add(mMini, cMini, eMini)
  root.add(st12)

  scene.add(root)

  // --- Интерактивное состояние агрегатов ---
  const state = {
    martinDir: 1, // +1 (слева направо) или -1 (справа налево)
    martinHeat: 0.25,
    convAngleTarget: 0, // радианы
    convAngleCurr: 0,
    convBlowing: 0, // 0..1
    electrodeDepth: 0.2, // 0 (подняты) .. 1 (опущены -> дуга горит!)
    electroMode: 'remelt', // 'remelt' | 'oxidize'
  }

  function setMartinDir(dir) {
    state.martinDir = dir >= 0 ? 1 : -1
  }
  function setMartinHeat(v) {
    state.martinHeat = THREE.MathUtils.clamp(v, 0, 1)
  }
  function setConverterAngleDeg(deg) {
    state.convAngleTarget = THREE.MathUtils.degToRad(deg)
  }
  function setConverterBlow(v) {
    state.convBlowing = THREE.MathUtils.clamp(v, 0, 1)
  }
  function setElectroDepth(v) {
    state.electrodeDepth = THREE.MathUtils.clamp(v, 0, 1)
  }
  function setElectroMode(mode) {
    state.electroMode = mode
    if (mode === 'oxidize') {
      scrapMat.color.setHex(0x47352c)
      scrapMat.roughness = 0.68
    } else {
      scrapMat.color.setHex(0x8893a2)
      scrapMat.roughness = 0.35
    }
  }

  function update(elapsed) {
    moltenMat.uniforms.uTime.value = elapsed
    slagMat.uniforms.uTime.value = elapsed
    streamMat.uniforms.uTime.value = elapsed
    martinFlameMat.uniforms.uTime.value = elapsed
    convPlumeMat.uniforms.uTime.value = elapsed

    // 09: Мартен — перекидной клапан, регенераторы и бегущие стрелки газа/дыма
    const targetFlap = state.martinDir > 0 ? 0.58 : -0.58
    valveFlap.rotation.z += (targetFlap - valveFlap.rotation.z) * 0.14
    const leftHot = state.martinDir > 0 ? 0.62 : 0.14
    const rightHot = state.martinDir > 0 ? 0.14 : 0.62
    regLMat.emissiveIntensity += (leftHot - regLMat.emissiveIntensity) * 0.08
    regRMat.emissiveIntensity += (rightHot - regRMat.emissiveIntensity) * 0.08

    flameCone.position.x = -state.martinDir * 0.75
    flameCone.rotation.z = state.martinDir > 0 ? -Math.PI / 2 : Math.PI / 2
    martinFlameMat.uniforms.uIntensity.value = 0.55 + state.martinHeat * 0.45

    flowArrows.forEach((fa) => {
      const p = (fa.phase + elapsed * 0.36) % 1
      const dir = state.martinDir
      if (fa.isHot) {
        // Поток горячего газа и воздуха: от нагретого регенератора вверх в ванну
        const x = -dir * 2.35 + dir * p * 2.6
        const y = 0.9 + Math.sin(p * Math.PI * 0.5) * 2.55
        fa.mesh.position.set(x, y, 0.62)
        fa.mesh.rotation.z = dir > 0 ? 0.35 : Math.PI - 0.35
      } else {
        // Дымовые газы: из ванны вниз в противоположный регенератор (нагревают насадку)
        const x = dir * 0.25 + dir * p * 2.2
        const y = 3.45 - Math.pow(p, 1.3) * 2.45
        fa.mesh.position.set(x, y, 0.62)
        fa.mesh.rotation.z = dir > 0 ? -0.55 : Math.PI + 0.55
      }
    })

    // 10: Конвертер — плавный поворот 360°, опускание кислородной фурмы, факел и слив
    state.convAngleCurr += (state.convAngleTarget - state.convAngleCurr) * 0.1
    convPivot.rotation.z = state.convAngleCurr

    // Кислородная фурма опускается при продувке (когда конвертер вертикален)
    const blow = state.convBlowing
    const targetLanceY = blow > 0.05 ? 4.85 : 7.65
    lanceGroup.position.y += (targetLanceY - lanceGroup.position.y) * 0.12
    lanceJet.material.opacity = blow * (0.65 + Math.sin(elapsed * 24) * 0.15)
    convPlumeMat.uniforms.uIntensity.value = blow * 0.95
    convPlume.scale.set(1 + blow * 0.25, 0.8 + blow * 0.55 + Math.sin(elapsed * 22) * 0.1, 1 + blow * 0.25)

    // Слив в стальной ковш, когда конвертер наклонён ниже -65°
    const deg = THREE.MathUtils.radToDeg(state.convAngleCurr)
    convPourStream.visible = deg < -65 && deg > -135

    // 11: Электропечь — ход 3 электродов и живая электрическая дуга
    const targetElY = THREE.MathUtils.lerp(1.45, -0.04, state.electrodeDepth)
    electrodeAssembly.position.y += (targetElY - electrodeAssembly.position.y) * 0.14
    const arcActive = state.electrodeDepth > 0.62
    const arcPower = arcActive ? (state.electrodeDepth - 0.62) / 0.38 : 0

    scrapMat.emissiveIntensity = 0.18 + arcPower * 1.15
    arcFlashMat.uniforms.uPower.value = arcPower * (0.72 + Math.random() * 0.28)
    arcFlash.scale.setScalar(0.65 + arcPower * 0.75 + Math.random() * 0.14)

    arcGlows.forEach((g) => {
      g.scale.setScalar(0.65 + arcPower * 0.9)
    })

    arcLines.forEach(({ line, ex, ez }, idx) => {
      line.visible = arcActive
      if (!arcActive) return
      const pos = line.geometry.attributes.position
      const topY = electrodeAssembly.position.y + 2.08
      const botY = 1.72
      for (let k = 0; k < 7; k++) {
        const t = k / 6
        const jitter = k === 0 || k === 6 ? 0 : (0.12 + arcPower * 0.14)
        const jx = (Math.sin(elapsed * 55 + k * 7.3 + idx * 5) + (Math.random() - 0.5)) * jitter
        const jz = (Math.cos(elapsed * 49 + k * 9.1 + idx * 3) + (Math.random() - 0.5)) * jitter
        pos.setXYZ(k, ex + jx, THREE.MathUtils.lerp(topY, botY, t), ez + jz)
      }
      pos.needsUpdate = true
    })

    // 12: лёгкое живое вращение мини-агрегатов в сравнении
    cMini.rotation.z = Math.sin(elapsed * 0.6) * 0.25
  }

  return {
    root,
    setMartinDir,
    setMartinHeat,
    setConverterAngleDeg,
    setConverterBlow,
    setElectroDepth,
    setElectroMode,
    update,
  }
}

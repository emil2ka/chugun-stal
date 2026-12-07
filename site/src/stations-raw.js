import * as THREE from 'three'
import { IRON_ORES } from './data.js'
import { createDarkSteelTextures, createFirebrickTextures } from './textures.js'

/**
 * Станции до доменной печи:
 * 01 (#primenenie, x = -36): 7 силуэтов изделий из чугуна и стали
 * 02 (#syrye, x = -24): 4 объекта сырья на тёмном цеховом столе под лучом света
 * 03 (#rudy, x = -12): 4 вращающихся минерала железной руды
 */
export function buildRawStations(scene) {
  const root = new THREE.Group()
  root.name = 'RawStations'

  const steelTex = createDarkSteelTextures()
  const brickTex = createFirebrickTextures()

  const metalDark = new THREE.MeshStandardMaterial({
    map: steelTex.map,
    roughness: 0.36,
    metalness: 0.76,
    color: 0xb6bfcc,
  })
  const castIron = new THREE.MeshStandardMaterial({
    color: 0x4c525e,
    roughness: 0.48,
    metalness: 0.68,
  })
  const zincMetal = new THREE.MeshStandardMaterial({
    color: 0xc2cbd6,
    roughness: 0.28,
    metalness: 0.85,
  })
  const tableMat = new THREE.MeshStandardMaterial({
    map: steelTex.map,
    roughness: 0.46,
    metalness: 0.68,
    color: 0x626978,
  })

  // =========================================================================
  // СТАНЦИЯ 01 (#primenenie, x = -36): 7 изделий на тёмной стальной балке
  // =========================================================================
  const st01 = new THREE.Group()
  st01.position.set(-36, 0, 0)

  const displayBeam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, 1.8), tableMat)
  displayBeam.position.set(0, 1.15, 0)
  displayBeam.receiveShadow = true
  st01.add(displayBeam)
  for (const lx of [-4.6, 0, 4.6]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.15, 1.4), castIron)
    leg.position.set(lx, 0.57, 0)
    st01.add(leg)
  }

  const productMeshes = []
  const itemSpacing = 1.45
  const startX = -((7 - 1) * itemSpacing) / 2

  // 1) Болты и гайки
  const gBolts = new THREE.Group()
  const boltHead = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 6), metalDark)
  boltHead.position.y = 0.72
  const boltShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.65, 16), metalDark)
  boltShaft.position.y = 0.35
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 6), zincMetal)
  nut.position.set(0.32, 0.12, 0.18)
  gBolts.add(boltHead, boltShaft, nut)
  productMeshes.push(gBolts)

  // 2) Трубы (связка из 3 труб с фланцами)
  const gPipes = new THREE.Group()
  const pipeCoords = [[-0.18, 0.22], [0.18, 0.22], [0, 0.52]]
  for (const [px, py] of pipeCoords) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.95, 18, 1, true), metalDark)
    p.rotation.x = Math.PI / 2
    p.position.set(px, py, 0)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.028, 8, 18), castIron)
    rim.position.set(px, py, 0.46)
    gPipes.add(p, rim)
  }
  productMeshes.push(gPipes)

  // 3) Плуг (лемех + стойка + рама + колесо)
  const gPlow = new THREE.Group()
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), castIron)
  beam.position.set(0, 0.56, 0)
  const shareShape = new THREE.Shape()
  shareShape.moveTo(-0.32, 0)
  shareShape.lineTo(0.28, 0)
  shareShape.quadraticCurveTo(0.36, 0.32, 0.06, 0.46)
  shareShape.lineTo(-0.22, 0.36)
  shareShape.closePath()
  const share = new THREE.Mesh(new THREE.ExtrudeGeometry(shareShape, { depth: 0.06, bevelEnabled: false }), metalDark)
  share.position.set(-0.08, 0.08, -0.03)
  share.rotation.y = 0.35
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 16), castIron)
  wheel.position.set(0.38, 0.22, 0.08)
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.06), castIron)
  strut.position.set(0.38, 0.4, 0.04)
  gPlow.add(beam, share, wheel, strut)
  productMeshes.push(gPlow)

  // 4) Чугунная сковорода
  const gPan = new THREE.Group()
  const panBody = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.05),
        new THREE.Vector2(0.34, 0.05),
        new THREE.Vector2(0.42, 0.22),
        new THREE.Vector2(0.38, 0.22),
        new THREE.Vector2(0.31, 0.09),
        new THREE.Vector2(0.0, 0.09),
      ],
      24
    ),
    castIron
  )
  const panHandle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.045, 0.09), castIron)
  panHandle.position.set(0.62, 0.21, 0)
  panHandle.rotation.z = 0.14
  gPan.add(panBody, panHandle)
  gPan.position.x = -0.15
  productMeshes.push(gPan)

  // 5) Ведро (оцинкованное)
  const gBucket = new THREE.Group()
  const bucketWall = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.02),
        new THREE.Vector2(0.24, 0.02),
        new THREE.Vector2(0.33, 0.62),
        new THREE.Vector2(0.31, 0.62),
        new THREE.Vector2(0.22, 0.05),
        new THREE.Vector2(0.0, 0.05),
      ],
      22
    ),
    zincMetal
  )
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.015, 6, 20, Math.PI), zincMetal)
  bail.position.y = 0.61
  gBucket.add(bucketWall, bail)
  productMeshes.push(gBucket)

  // 6) Рельс (подлинный профиль двутаврового железнодорожного рельса)
  const gRail = new THREE.Group()
  const rShape = new THREE.Shape()
  rShape.moveTo(-0.24, 0)
  rShape.lineTo(0.24, 0)
  rShape.lineTo(0.24, 0.06)
  rShape.lineTo(0.05, 0.11)
  rShape.lineTo(0.05, 0.44)
  rShape.lineTo(0.14, 0.5)
  rShape.lineTo(0.14, 0.64)
  rShape.lineTo(-0.14, 0.64)
  rShape.lineTo(-0.14, 0.5)
  rShape.lineTo(-0.05, 0.44)
  rShape.lineTo(-0.05, 0.11)
  rShape.lineTo(-0.24, 0.06)
  rShape.closePath()
  const railMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(rShape, { depth: 0.92, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }),
    metalDark
  )
  railMesh.position.set(0, 0.02, -0.46)
  gRail.add(railMesh)
  productMeshes.push(gRail)

  // 7) Трактор (лаконичный индустриальный силуэт)
  const gTractor = new THREE.Group()
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.34), castIron)
  hood.position.set(0.14, 0.38, 0)
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.36), metalDark)
  cab.position.set(-0.24, 0.56, 0)
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.36, 8), zincMetal)
  exhaust.position.set(0.28, 0.64, 0.08)
  for (const side of [-0.23, 0.23]) {
    const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 16), castIron)
    rw.rotation.x = Math.PI / 2
    rw.position.set(-0.24, 0.24, side)
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), castIron)
    fw.rotation.x = Math.PI / 2
    fw.position.set(0.34, 0.14, side * 0.9)
    gTractor.add(rw, fw)
  }
  gTractor.add(hood, cab, exhaust)
  productMeshes.push(gTractor)

  // Размещаем 7 изделий на подставке + тонкое янтарное кольцо-подсветка под выбранным
  const productHighlightRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.52, 28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.85, 0.25), side: THREE.DoubleSide })
  )
  productHighlightRing.rotation.x = -Math.PI / 2
  productHighlightRing.position.set(startX, 1.28, 0)
  st01.add(productHighlightRing)

  const productAnchors = []
  productMeshes.forEach((m, idx) => {
    const holder = new THREE.Group()
    holder.position.set(startX + idx * itemSpacing, 1.28, 0)
    holder.userData.productIdx = idx
    holder.add(m)
    st01.add(holder)
    productAnchors.push(holder)
  })
  root.add(st01)

  // =========================================================================
  // СТАНЦИЯ 02 (#syrye, x = -24): 4 объекта сырья на тёмном столе
  // =========================================================================
  const st02 = new THREE.Group()
  st02.position.set(-24, 0, 0)

  const rawTable = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.22, 3.2), tableMat)
  rawTable.position.set(0, 1.12, 0)
  rawTable.receiveShadow = true
  st02.add(rawTable)
  for (const lx of [-3.8, 3.8]) {
    for (const lz of [-1.2, 1.2]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.12, 0.18), castIron)
      leg.position.set(lx, 0.56, lz)
      st02.add(leg)
    }
  }

  // Мягкий объёмный луч света на стол сырья (плавное затухание по краям и высоте)
  const beamCone = new THREE.Mesh(
    new THREE.ConeGeometry(4.6, 7.6, 32, 1, true),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float vert = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
          float rim = pow(abs(dot(normalize(vNormal), normalize(vView))), 1.4);
          float a = vert * rim * 0.11;
          gl_FragColor = vec4(vec3(1.0, 0.56, 0.22) * a, a);
        }
      `,
    })
  )
  beamCone.position.set(0, 5.0, 0)
  st02.add(beamCone)

  const rawGroups = []
  const rawXs = [-2.85, -0.95, 0.95, 2.85]

  // 1) Промышленная руда (глыбы буро-красного железняка)
  const gOre = new THREE.Group()
  const oreMat = new THREE.MeshStandardMaterial({ color: 0x7c3626, roughness: 0.56, metalness: 0.36 })
  for (let i = 0; i < 6; i++) {
    const g = new THREE.DodecahedronGeometry(0.28 + (i === 0 ? 0.18 : 0.06 * (i % 3)), 0)
    const rock = new THREE.Mesh(g, oreMat)
    const a = (i / 5) * Math.PI * 2
    rock.position.set(i === 0 ? 0 : Math.cos(a) * 0.32, i === 0 ? 0.34 : 0.18, i === 0 ? 0 : Math.sin(a) * 0.28)
    rock.rotation.set(i * 1.1, i * 0.7, 0.3)
    rock.scale.set(1.2, 0.85, 1.0)
    gOre.add(rock)
  }
  rawGroups.push(gOre)

  // 2) Флюсы (светло-серые колотые блоки известняка)
  const gFlux = new THREE.Group()
  const fluxMat = new THREE.MeshStandardMaterial({ color: 0x9c988d, roughness: 0.88, metalness: 0.06 })
  for (let i = 0; i < 7; i++) {
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + (i % 3) * 0.07, 0), fluxMat)
    const a = i * 1.25
    stone.position.set(Math.cos(a) * (i === 0 ? 0 : 0.3), i < 2 ? 0.34 : 0.16, Math.sin(a) * (i === 0 ? 0 : 0.24))
    stone.rotation.set(i, i * 0.5, i * 0.8)
    stone.scale.set(1.1, 0.72, 0.95)
    gFlux.add(stone)
  }
  rawGroups.push(gFlux)

  // 3) Топливо: пористый кокс + угольный пласт (слайд 6: каменный уголь -> кокс при 1000 °C)
  const gFuel = new THREE.Group()
  const cokeMat = new THREE.MeshStandardMaterial({ color: 0x343842, roughness: 0.82, metalness: 0.22 })
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0x24130e,
    emissive: new THREE.Color(0xff4a0a),
    emissiveIntensity: 0.85,
    roughness: 0.85,
  })
  for (let i = 0; i < 9; i++) {
    const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18 + (i % 3) * 0.06, 0), i < 2 ? emberMat : cokeMat)
    const a = i * 0.92
    lump.position.set(Math.cos(a) * (i === 0 ? 0 : 0.32), i < 3 ? 0.32 : 0.15, Math.sin(a) * (i === 0 ? 0 : 0.26))
    lump.rotation.set(i * 0.8, i * 1.3, 0.4)
    gFuel.add(lump)
  }
  // Силуэт вагона-углевоза позади кучи кокса (отсылка к слайду 6)
  const wagon = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.32, 0.38), castIron)
  wagon.position.set(0, 0.24, -0.78)
  gFuel.add(wagon)
  rawGroups.push(gFuel)

  // 4) Огнеупорные материалы (кладка из шамотных кирпичей ≥ 1580 °C)
  const gRefract = new THREE.Group()
  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTex.map,
    bumpMap: brickTex.bumpMap,
    bumpScale: 0.03,
    roughness: 0.88,
    color: 0xb68b6c,
  })
  const bCoords = [
    [-0.22, 0.1, 0.1], [0.22, 0.1, 0.1], [-0.22, 0.1, -0.18], [0.22, 0.1, -0.18],
    [0.0, 0.28, 0.06], [0.0, 0.28, -0.18], [0.0, 0.46, -0.06],
  ]
  for (const [bx, by, bz] of bCoords) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.22), brickMat)
    br.position.set(bx, by, bz)
    gRefract.add(br)
  }
  rawGroups.push(gRefract)

  const rawHighlight = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.69, 32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.8, 0.22), side: THREE.DoubleSide })
  )
  rawHighlight.rotation.x = -Math.PI / 2
  rawHighlight.position.set(rawXs[0], 1.24, 0)
  st02.add(rawHighlight)

  rawGroups.forEach((g, idx) => {
    g.position.set(rawXs[idx], 1.24, 0)
    st02.add(g)
  })
  root.add(st02)

  // =========================================================================
  // СТАНЦИЯ 03 (#rudy, x = -14.5): 4 вращающихся минерала железных руд
  // =========================================================================
  const st03 = new THREE.Group()
  st03.position.set(-14.5, 0, 0)

  const mineralHolders = []
  const orePositions = [
    [-3.15, 2.35, 0.3],
    [-1.05, 2.45, -0.25],
    [1.05, 2.45, -0.25],
    [3.15, 2.35, 0.3],
  ]

  IRON_ORES.forEach((ore, idx) => {
    const holder = new THREE.Group()
    const [ox, oy, oz] = orePositions[idx]
    holder.position.set(ox, oy, oz)

    // Тёмный пьедестал на полу под каждым минералом
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 1.35, 16), castIron)
    ped.position.set(ox, 0.675, oz)
    st03.add(ped)

    const mat = new THREE.MeshStandardMaterial({
      color: idx === 0 ? 0x6c7588 : idx === 3 ? 0x6e3a3e : ore.color,
      roughness: Math.max(0.26, ore.roughness - 0.12),
      metalness: Math.min(0.58, ore.metalness),
      flatShading: idx !== 1,
    })

    const specimen = new THREE.Group()
    if (idx === 0) {
      // Магнетит: сросшиеся октаэдры
      for (let k = 0; k < 5; k++) {
        const oct = new THREE.Mesh(new THREE.OctahedronGeometry(k === 0 ? 0.62 : 0.34, 0), mat)
        const a = (k / 4) * Math.PI * 2
        if (k > 0) oct.position.set(Math.cos(a) * 0.38, (k % 2 ? 0.22 : -0.22), Math.sin(a) * 0.32)
        oct.rotation.set(k * 0.7, k * 0.9, k * 0.5)
        specimen.add(oct)
      }
    } else if (idx === 1) {
      // Гематит: почковидные глянцевые буро-стальные агрегаты
      for (let k = 0; k < 7; k++) {
        const sph = new THREE.Mesh(new THREE.SphereGeometry(k === 0 ? 0.5 : 0.3, 18, 14), mat)
        const a = (k / 6) * Math.PI * 2
        if (k > 0) sph.position.set(Math.cos(a) * 0.34, Math.sin(k * 1.6) * 0.24, Math.sin(a) * 0.3)
        specimen.add(sph)
      }
    } else if (idx === 2) {
      // Гётит: игольчато-лучистый бурый сросток
      for (let k = 0; k < 10; k++) {
        const prism = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.85 + (k % 3) * 0.18, 6), mat)
        const a = (k / 10) * Math.PI * 2
        prism.rotation.set(Math.cos(a) * 0.55, a, Math.sin(a) * 0.55)
        specimen.add(prism)
      }
    } else {
      // Мартит: псевдоморфоза по октаэдру с тёмно-вишнёвым отливом
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 1), mat)
      core.scale.set(1.05, 1.18, 0.95)
      specimen.add(core)
      for (let k = 0; k < 4; k++) {
        const sub = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mat)
        const a = (k / 4) * Math.PI * 2 + 0.4
        sub.position.set(Math.cos(a) * 0.42, (k % 2 ? 0.2 : -0.18), Math.sin(a) * 0.36)
        specimen.add(sub)
      }
    }

    holder.add(specimen)
    st03.add(holder)
    mineralHolders.push({ holder, specimen, basePos: new THREE.Vector3(ox, oy, oz) })
  })

  const oreRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.63, 28),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 0.82, 0.25), side: THREE.DoubleSide })
  )
  oreRing.rotation.x = -Math.PI / 2
  oreRing.position.set(orePositions[0][0], 1.37, orePositions[0][2])
  st03.add(oreRing)

  root.add(st03)
  scene.add(root)

  // Состояния выбора
  let activeProduct = 0
  let activeRaw = 0
  let activeOre = 0

  function setProduct(idx) {
    activeProduct = THREE.MathUtils.clamp(idx, 0, productAnchors.length - 1)
  }
  function setRaw(idx) {
    activeRaw = THREE.MathUtils.clamp(idx, 0, rawGroups.length - 1)
  }
  function setOre(idx) {
    activeOre = THREE.MathUtils.clamp(idx, 0, mineralHolders.length - 1)
  }

  function update(elapsed) {
    // 01: выбранное изделие мягко приподнимается и вращается
    const targetPX = startX + activeProduct * itemSpacing
    productHighlightRing.position.x += (targetPX - productHighlightRing.position.x) * 0.12
    productAnchors.forEach((h, i) => {
      const sel = i === activeProduct
      const ty = sel ? 1.56 + Math.sin(elapsed * 2.0) * 0.05 : 1.28
      h.position.y += (ty - h.position.y) * 0.1
      const targetScale = sel ? 1.18 : 0.94
      const s = h.scale.x + (targetScale - h.scale.x) * 0.1
      h.scale.setScalar(s)
      h.rotation.y = sel ? elapsed * 0.65 : Math.sin(elapsed * 0.35 + i) * 0.18
    })

    // 02: выбранное сырьё подсвечивается кольцом
    rawHighlight.position.x += (rawXs[activeRaw] - rawHighlight.position.x) * 0.12
    rawGroups.forEach((g, i) => {
      const sel = i === activeRaw
      const ty = sel ? 1.38 : 1.24
      g.position.y += (ty - g.position.y) * 0.1
      g.rotation.y = sel ? elapsed * 0.35 : 0
    })

    // 03: все 4 минерала вращаются, выбранный выдвигается вперёд
    const [rx, , rz] = orePositions[activeOre]
    oreRing.position.x += (rx - oreRing.position.x) * 0.12
    oreRing.position.z += (rz - oreRing.position.z) * 0.12
    mineralHolders.forEach(({ holder, specimen, basePos }, i) => {
      const sel = i === activeOre
      specimen.rotation.y = elapsed * (sel ? 0.72 : 0.28) + i * 1.4
      specimen.rotation.x = Math.sin(elapsed * 0.5 + i) * 0.14
      const tz = basePos.z + (sel ? 0.85 : 0)
      const ty = basePos.y + (sel ? 0.25 + Math.sin(elapsed * 1.8) * 0.06 : 0)
      holder.position.z += (tz - holder.position.z) * 0.09
      holder.position.y += (ty - holder.position.y) * 0.09
      const sc = holder.scale.x + ((sel ? 1.24 : 0.92) - holder.scale.x) * 0.1
      holder.scale.setScalar(sc)
    })
  }

  return { root, setProduct, setRaw, setOre, update }
}

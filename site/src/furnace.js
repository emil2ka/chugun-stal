import * as THREE from 'three'
import { createFirebrickTextures, createDarkSteelTextures } from './textures.js'
import {
  createMoltenPoolMaterial,
  createBurdenCoreMaterial,
  createMoltenStreamMaterial,
  createTuyereJetMaterial,
} from './shaders.js'

// Профиль доменной печи снизу вверх: [y, innerR, brickOuterR, steelOuterR]
// Соответствует реальной геометрии и схемам слайдов 9–10:
// Лещадь -> Горн -> Заплечики (1500 °C) -> Распар (1000-1200 °C) -> Шахта (800-600 °C) -> Колошник (200 °C)
const PROFILE = [
  [0.00, 0.00, 2.55, 2.70], // бетонный/кирпичный фундамент лещади
  [1.15, 0.00, 2.48, 2.62], // верх лещади (под горна)
  [1.22, 1.68, 2.38, 2.52], // низ горна (чугун)
  [3.20, 1.68, 2.34, 2.48], // верх горна (уровень фурм)
  [3.38, 1.72, 2.38, 2.52], // переход к заплечикам
  [5.20, 2.38, 2.98, 3.12], // верх заплечиков (1500 °C -> 1000-1200 °C)
  [6.65, 2.38, 2.98, 3.12], // распар (самая широкая часть)
  [11.35, 1.48, 2.04, 2.18], // шахта (сужается вверх)
  [12.45, 1.48, 1.98, 2.12], // колошник
]

// Углы разреза: проём по центру со стороны +Z (к камере)
const CUT_HALF = 0.34 * Math.PI // +-61.2° открыто спереди
const PHI_START = CUT_HALF
const PHI_LENGTH = Math.PI * 2 - CUT_HALF * 2

function getInnerRadiusAtY(y) {
  for (let i = 2; i < PROFILE.length - 1; i++) {
    const [y0, r0] = PROFILE[i]
    const [y1, r1] = PROFILE[i + 1]
    if (y >= y0 && y <= y1) {
      const t = (y - y0) / (y1 - y0)
      return r0 + (r1 - r0) * t
    }
  }
  return 1.5
}

/**
 * Создаёт точную геометрию торца разреза (плоскость среза стенки под углом phi)
 * с вершинными цветами для теплового свечения внутренней кромки кирпича.
 */
function buildCutWallGeometry(phi, flipWinding, innerIdx, outerIdx, isBrick) {
  const positions = []
  const normals = []
  const uvs = []
  const colors = []
  const indices = []

  const sinP = Math.sin(phi)
  const cosP = Math.cos(phi)
  // Нормаль к радиальной плоскости среза (перпендикулярно радиусу)
  const nx = (flipWinding ? -1 : 1) * cosP
  const nz = (flipWinding ? 1 : -1) * sinP

  for (let i = 0; i < PROFILE.length; i++) {
    const [y, rIn, rMid, rOut] = PROFILE[i]
    const r0 = innerIdx === 1 ? rIn : rMid
    const r1 = outerIdx === 2 ? rMid : rOut

    // Температурный нагрев внутренней кромки кладки по высоте (пик в горне и заплечиках)
    let innerHeat = 0
    if (isBrick) {
      if (y >= 1.0 && y <= 3.6) innerHeat = 1.0
      else if (y > 3.6 && y <= 5.6) innerHeat = 1.0 - ((y - 3.6) / 2.0) * 0.35
      else if (y > 5.6 && y <= 9.5) innerHeat = Math.max(0.05, 0.65 - ((y - 5.6) / 3.9) * 0.6)
      else if (y < 1.0) innerHeat = y * 0.45
    }

    // Внутренняя вершина среза
    positions.push(r0 * sinP, y, r0 * cosP)
    normals.push(nx, 0, nz)
    uvs.push(r0 * 0.65, y * 0.45)
    colors.push(innerHeat, innerHeat * 0.38, innerHeat * 0.08)

    // Внешняя вершина среза
    positions.push(r1 * sinP, y, r1 * cosP)
    normals.push(nx, 0, nz)
    uvs.push(r1 * 0.65, y * 0.45)
    colors.push(0.0, 0.0, 0.0)
  }

  for (let i = 0; i < PROFILE.length - 1; i++) {
    const a = i * 2
    const b = a + 1
    const c = a + 2
    const d = a + 3
    if (flipWinding) {
      indices.push(a, c, b, b, c, d)
    } else {
      indices.push(a, b, c, b, d, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  return geo
}

/**
 * Создаёт геометрию вырезанного цилиндра жидкости (чугун / шлак) с ровным передним срезом,
 * точно стыкующимся с гранями разреза домны.
 */
function buildCutCylinderPool(r, yBot, yTop, segs = 40) {
  const group = new THREE.Group()

  // Форма горизонтального сечения (сектор от PHI_START до PHI_START+PHI_LENGTH + хорда спереди)
  const shape = new THREE.Shape()
  for (let i = 0; i <= segs; i++) {
    const phi = PHI_START + (i / segs) * PHI_LENGTH
    const x = r * Math.sin(phi)
    const y = -r * Math.cos(phi) // после rotateX(-PI/2) -> z = -y = +r*cos(phi)
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: yTop - yBot,
    bevelEnabled: false,
    curveSegments: 1,
  })
  extrudeGeo.rotateX(-Math.PI / 2)
  extrudeGeo.translate(0, yBot, 0)
  return extrudeGeo
}

/**
 * Строит геометрию столба шихты внутри полости домны (y = 2.62 .. 11.25),
 * с рельефной передней поверхностью среза между гранями CUT_HALF и -CUT_HALF.
 */
function buildBurdenCoreGeometry() {
  const rows = 44
  const cols = 28
  const yMin = 2.62
  const yMax = 11.25

  const positions = []
  const uvs = []
  const indices = []

  const sinC = Math.sin(CUT_HALF)
  const cosC = Math.cos(CUT_HALF)

  for (let r = 0; r <= rows; r++) {
    const v = r / rows
    const y = yMin + v * (yMax - yMin)
    const rad = getInnerRadiusAtY(y) - 0.03

    // Левая и правая точки примыкания к стенкам разреза
    const xL = -rad * sinC
    const xR = rad * sinC
    const zEdge = rad * cosC

    for (let c = 0; c <= cols; c++) {
      const u = c / cols
      const x = xL + (xR - xL) * u
      // Выпуклость и неровность кусков шихты вглубь разреза
      const arch = Math.sin(u * Math.PI)
      const ripple =
        Math.sin(y * 3.1 + x * 2.4) * 0.08 +
        Math.cos(y * 6.4 - x * 4.2) * 0.045
      // Слегка заглубляем внутрь по краям и делаем живую каменную толщу в центре
      const z = zEdge + arch * (0.28 + ripple) - (1 - arch) * 0.02
      positions.push(x, y, z)
      uvs.push(u, v)
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c
      const b = a + 1
      const d = a + (cols + 1)
      const e = d + 1
      indices.push(a, b, d, b, e, d)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Создаёт инстансы кусков руды, кокса и флюса, вдавленных в передний срез шихты
 */
function buildBurdenChunks() {
  const count = 420
  const baseGeo = new THREE.IcosahedronGeometry(0.16, 1)
  // Деформируем базовый многогранник, чтобы выглядел как колотый кусок кокса/руды
  const posAttr = baseGeo.attributes.position
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i)
    const vy = posAttr.getY(i)
    const vz = posAttr.getZ(i)
    const f = 0.78 + 0.34 * Math.abs(Math.sin(vx * 11.3 + vy * 7.1 + vz * 13.7))
    posAttr.setXYZ(i, vx * f * 1.15, vy * f * 0.82, vz * f)
  }
  baseGeo.computeVertexNormals()

  // Шейдер для инстансных кусков с честной температурой по высоте Y
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vLocalY;
      varying vec3 vNormal;
      varying float vSeed;
      void main() {
        vec4 instPos = instanceMatrix * vec4(position, 1.0);
        vec4 wp = modelMatrix * instPos;
        vWorldPos = wp.xyz;
        vLocalY = instPos.xyz;
        vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vSeed = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vLocalY;
      varying vec3 vNormal;
      varying float vSeed;

      vec3 ramp(float t) {
        t = clamp(t, 0.0, 1.0);
        vec3 c0 = vec3(0.06, 0.055, 0.06);
        vec3 c1 = vec3(0.478, 0.122, 0.039);
        vec3 c2 = vec3(1.000, 0.416, 0.102);
        vec3 c3 = vec3(1.000, 0.702, 0.278);
        vec3 c4 = vec3(1.000, 0.945, 0.839);
        if (t < 0.28) return mix(c0, c1, t / 0.28);
        if (t < 0.56) return mix(c1, c2, (t - 0.28) / 0.28);
        if (t < 0.82) return mix(c2, c3, (t - 0.56) / 0.26);
        return mix(c3, c4, (t - 0.82) / 0.18);
      }

      void main() {
        float y = vLocalY.y;
        float h = clamp((y - 2.75) / (11.15 - 2.75), 0.0, 1.0);
        float baseT = pow(1.0 - h, 1.32);

        // Слои: тёмный кокс/руда сверху и раскалённые глыбы внизу
        vec3 n = normalize(vNormal);
        // Снизу каждый кусок подсвечен жаром горна
        float underLight = max(0.0, -n.y * 0.65 + n.z * 0.45);
        float pulse = 0.94 + 0.06 * sin(uTime * 4.5 + vSeed * 25.0 + y * 2.0);

        // В заплечиках и горне куски раскалены по краям, с тёмной коксовой фактурой для рельефа
        float selfT = clamp(baseT * (0.46 + 0.34 * vSeed) * pulse, 0.0, 0.92);
        float edgeGlow = pow(1.0 - max(0.0, n.z), 1.8) * baseT * 0.42;
        float temp = clamp(selfT + edgeGlow, 0.0, 0.96);

        float hdr = mix(0.16, 1.28, pow(temp, 2.1));
        vec3 col = ramp(temp) * hdr;

        // Контрастная светотень граней кусков: снизу жар горна, сверху тёмный графит кокса
        float shade = mix(0.18 + 0.82 * underLight, 0.92, smoothstep(0.72, 0.96, temp));
        col *= shade;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })

  const mesh = new THREE.InstancedMesh(baseGeo, mat, count)
  const dummy = new THREE.Object3D()
  const sinC = Math.sin(CUT_HALF)
  const cosC = Math.cos(CUT_HALF)

  // Детерминированное заполнение слоёв шихты
  let s = 42
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }

  for (let i = 0; i < count; i++) {
    const v = (i + rand() * 0.85) / count
    const y = 2.82 + v * (11.08 - 2.82)
    const rad = getInnerRadiusAtY(y) - 0.14
    const u = 0.08 + rand() * 0.84
    const xL = -rad * sinC
    const xR = rad * sinC
    const x = xL + (xR - xL) * u
    const arch = Math.sin(u * Math.PI)
    const z = rad * cosC + arch * 0.29 + (rand() - 0.35) * 0.14

    dummy.position.set(x, y, z)
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI)
    const sc = 0.65 + rand() * 1.15
    dummy.scale.set(sc * (0.9 + rand() * 0.35), sc * 0.78, sc)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  }
  mesh.instanceMatrix.needsUpdate = true

  return { mesh, material: mat }
}

/**
 * Собирает всю 3D-доменную печь в разрезе со всеми конструктивными элементами
 */
export function buildBlastFurnace() {
  const root = new THREE.Group()
  root.name = 'BlastFurnace'

  const brickTex = createFirebrickTextures()
  const steelTex = createDarkSteelTextures()

  // Материалы
  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTex.map,
    bumpMap: brickTex.bumpMap,
    bumpScale: 0.06,
    roughnessMap: brickTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.06,
  })

  // Материал среза огнеупорной кладки с внутренним тепловым свечением от жара печи
  const brickCutMat = new THREE.MeshStandardMaterial({
    map: brickTex.map,
    bumpMap: brickTex.bumpMap,
    bumpScale: 0.05,
    roughnessMap: brickTex.roughnessMap,
    roughness: 0.88,
    metalness: 0.05,
    emissive: new THREE.Color(0xff5a14),
    emissiveIntensity: 1.0,
    vertexColors: false,
  })
  // Используем vertex color как маску теплового свечения внутренней кромки кирпича
  brickCutMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 color;\nvarying vec3 vHeatCol;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeatCol = color;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHeatCol;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Тонкий жар вдоль внутренней кромки шамотного кирпича (не засвечивает кладку)
        float h = pow(clamp(vHeatCol.r, 0.0, 1.0), 2.4);
        totalEmissiveRadiance = vec3(h * 0.68, h * 0.22, h * 0.04);`
      )
  }

  const steelMat = new THREE.MeshStandardMaterial({
    map: steelTex.map,
    bumpMap: steelTex.bumpMap,
    bumpScale: 0.035,
    roughnessMap: steelTex.roughnessMap,
    roughness: 0.56,
    metalness: 0.82,
    color: new THREE.Color(0x9ea5b0),
  })

  const darkCastIronMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x1f2127),
    roughness: 0.62,
    metalness: 0.78,
  })

  const bronzeTuyereMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x7c5338),
    roughness: 0.42,
    metalness: 0.86,
  })

  // 1. Внешний стальной кожух (LatheGeometry с проёмом спереди)
  const outerSteelPts = PROFILE.map(([y, , , rOut]) => new THREE.Vector2(rOut, y))
  const outerSteelGeo = new THREE.LatheGeometry(outerSteelPts, 44, PHI_START, PHI_LENGTH)
  const outerSteel = new THREE.Mesh(outerSteelGeo, steelMat)
  outerSteel.castShadow = true
  outerSteel.receiveShadow = true
  root.add(outerSteel)

  // 2. Внутренняя стенка огнеупорной футеровки (обратный порядок точек -> нормали внутрь полости!)
  const innerBrickPts = PROFILE.slice(2).reverse().map(([y, rIn]) => new THREE.Vector2(rIn, y))
  const innerBrickGeo = new THREE.LatheGeometry(innerBrickPts, 40, PHI_START, PHI_LENGTH)
  const innerBrick = new THREE.Mesh(innerBrickGeo, brickMat)
  innerBrick.receiveShadow = true
  root.add(innerBrick)

  // 3. Торцы разреза: толстая кирпичная кладка + тонкий стальной кожух слева и справа
  const rightBrickCut = new THREE.Mesh(
    buildCutWallGeometry(PHI_START, false, 1, 2, true),
    brickCutMat
  )
  const leftBrickCut = new THREE.Mesh(
    buildCutWallGeometry(-PHI_START, true, 1, 2, true),
    brickCutMat
  )
  const rightSteelCut = new THREE.Mesh(
    buildCutWallGeometry(PHI_START, false, 2, 3, false),
    darkCastIronMat
  )
  const leftSteelCut = new THREE.Mesh(
    buildCutWallGeometry(-PHI_START, true, 2, 3, false),
    darkCastIronMat
  )
  root.add(rightBrickCut, leftBrickCut, rightSteelCut, leftSteelCut)

  // 4. Лещадь (тяжёлый нижний срез кладки от y=0 до y=1.22, видимый в разрезе спереди)
  const hearthBaseGeo = buildCutCylinderPool(2.48, 0.02, 1.22, 40)
  const hearthBase = new THREE.Mesh(hearthBaseGeo, brickMat)
  hearthBase.receiveShadow = true
  root.add(hearthBase)

  // Бетонная подушка основания
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(3.55, 3.85, 0.36, 36),
    darkCastIronMat
  )
  plinth.position.y = 0.18
  plinth.receiveShadow = true
  root.add(plinth)

  // 5. Жидкий чугун (нижний слой в горне y=1.22..2.22) и Шлак (верхний слой y=2.22..2.65)
  const ironMat = createMoltenPoolMaterial({ isSlag: false })
  const slagMat = createMoltenPoolMaterial({ isSlag: true })

  const ironPool = new THREE.Mesh(buildCutCylinderPool(1.66, 1.22, 2.22, 36), ironMat)
  const slagPool = new THREE.Mesh(buildCutCylinderPool(1.66, 2.22, 2.65, 36), slagMat)
  root.add(ironPool, slagPool)

  // 6. Столб раскалённой шихты внутри разреза + 420 инстансных кусков кокса/руды
  const burdenMat = createBurdenCoreMaterial()
  const burdenCore = new THREE.Mesh(buildBurdenCoreGeometry(), burdenMat)
  root.add(burdenCore)

  const { mesh: burdenChunks, material: burdenChunksMat } = buildBurdenChunks()
  root.add(burdenChunks)

  // 7. Стальные рёбра жёсткости и бандажные кольца на кожухе (открыты по разрезу)
  const bandLevels = [1.25, 3.15, 5.18, 6.62, 8.2, 9.8, 11.35, 12.42]
  for (const by of bandLevels) {
    // Находим радиус кожуха на высоте by
    let rSteel = 2.5
    for (let i = 0; i < PROFILE.length - 1; i++) {
      const [y0, , , s0] = PROFILE[i]
      const [y1, , , s1] = PROFILE[i + 1]
      if (by >= y0 && by <= y1) {
        rSteel = s0 + ((by - y0) / (y1 - y0)) * (s1 - s0)
        break
      }
    }
    const bandGeo = new THREE.TorusGeometry(rSteel + 0.04, by === 5.18 ? 0.12 : 0.065, 10, 44, PHI_LENGTH)
    // Torus лежит в XY, поворачиваем в XZ и совмещаем с PHI_START
    bandGeo.rotateX(Math.PI / 2)
    // После rotateX(PI/2): (cos a, 0, sin a). В Lathe: (sin phi, 0, cos phi) = (cos(PI/2 - phi), 0, sin(PI/2 - phi))
    // Проще построить Lathe-кольцо, чтобы углы совпали на 100%!
    bandGeo.dispose()
    const hHalf = by === 5.18 ? 0.14 : 0.07
    const rOut = rSteel + (by === 5.18 ? 0.26 : 0.09)
    const ringPts = [
      new THREE.Vector2(rSteel - 0.01, by - hHalf),
      new THREE.Vector2(rOut, by - hHalf * 0.8),
      new THREE.Vector2(rOut, by + hHalf * 0.8),
      new THREE.Vector2(rSteel - 0.01, by + hHalf),
    ]
    const ring = new THREE.Mesh(
      new THREE.LatheGeometry(ringPts, 44, PHI_START, PHI_LENGTH),
      darkCastIronMat
    )
    ring.castShadow = true
    ring.receiveShadow = true
    root.add(ring)
  }

  // 8. Кольцевой воздухопровод (bustle pipe) и фурменные рукава + фурмы (y = 3.28)
  const bustleR = 3.72
  const bustleY = 4.62
  const bustleTubeR = 0.34
  // Дуга воздухопровода охватывает печь сзади и по бокам, обрываясь чуть шире разреза
  const bustleArcPts = []
  const bStart = CUT_HALF + 0.08
  const bEnd = Math.PI * 2 - CUT_HALF - 0.08
  for (let i = 0; i <= 36; i++) {
    const a = bStart + (i / 36) * (bEnd - bStart)
    bustleArcPts.push(new THREE.Vector3(Math.sin(a) * bustleR, bustleY, Math.cos(a) * bustleR))
  }
  const bustleCurve = new THREE.CatmullRomCurve3(bustleArcPts)
  const bustlePipe = new THREE.Mesh(
    new THREE.TubeGeometry(bustleCurve, 44, bustleTubeR, 14, false),
    steelMat
  )
  bustlePipe.castShadow = true
  bustlePipe.receiveShadow = true
  root.add(bustlePipe)

  // Фланцы на срезанных концах кольцевого воздухопровода
  for (const a of [bStart, bEnd]) {
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(bustleTubeR + 0.09, bustleTubeR + 0.09, 0.14, 18),
      darkCastIronMat
    )
    flange.position.set(Math.sin(a) * bustleR, bustleY, Math.cos(a) * bustleR)
    // Ориентируем цилиндр по касательной к дуге
    const tan = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)).normalize()
    flange.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan)
    root.add(flange)
  }

  // Фурмы (8 штук по дуге) + две крайние в разрезе с видимой струёй горячего дутья
  const tuyereJetMat = createTuyereJetMaterial()
  const tuyereAngles = []
  const tuyereCount = 8
  for (let i = 0; i < tuyereCount; i++) {
    const a = bStart + 0.04 + (i / (tuyereCount - 1)) * (bEnd - bStart - 0.08)
    tuyereAngles.push(a)
  }

  for (let i = 0; i < tuyereAngles.length; i++) {
    const a = tuyereAngles[i]
    const sa = Math.sin(a)
    const ca = Math.cos(a)

    // Изогнутый фурменный рукав от кольцевого воздухопровода к стенке горна
    const gooseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sa * bustleR, bustleY - 0.25, ca * bustleR),
      new THREE.Vector3(sa * (bustleR - 0.08), 3.85, ca * (bustleR - 0.08)),
      new THREE.Vector3(sa * 3.15, 3.32, ca * 3.15),
      new THREE.Vector3(sa * 2.48, 3.26, ca * 2.48),
    ])
    const goose = new THREE.Mesh(
      new THREE.TubeGeometry(gooseCurve, 18, 0.115, 10, false),
      darkCastIronMat
    )
    goose.castShadow = true
    root.add(goose)

    // Бронзовая водоохлаждаемая фурма, входящая в стенку горна
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.16, 0.96, 14),
      bronzeTuyereMat
    )
    nozzle.position.set(sa * 2.02, 3.26, ca * 2.02)
    nozzle.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(-sa, -0.05, -ca).normalize()
    )
    root.add(nozzle)

    // На двух крайних передних фурмах (в зоне видимости разреза) показываем огненную струю горячего дутья!
    if (i === 0 || i === tuyereAngles.length - 1) {
      const jetGeo = new THREE.CylinderGeometry(0.32, 0.08, 1.35, 16, 1, true)
      jetGeo.translate(0, 0.675, 0)
      const jet = new THREE.Mesh(jetGeo, tuyereJetMat)
      jet.position.set(sa * 1.62, 3.25, ca * 1.62)
      jet.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(-sa, 0.12, -ca).normalize()
      )
      root.add(jet)
    }
  }

  // 9. Опорные наклонные колонны (6 шт., держат мараторное кольцо на уровне распара y=5.15)
  const colAngles = [0.46 * Math.PI, 0.72 * Math.PI, 0.96 * Math.PI, 1.04 * Math.PI, 1.28 * Math.PI, 1.54 * Math.PI]
  for (const a of colAngles) {
    const pBot = new THREE.Vector3(Math.sin(a) * 4.25, 0.1, Math.cos(a) * 4.25)
    const pTop = new THREE.Vector3(Math.sin(a) * 3.12, 5.15, Math.cos(a) * 3.12)
    const dir = new THREE.Vector3().subVectors(pTop, pBot)
    const len = dir.length()

    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.21, len, 12),
      darkCastIronMat
    )
    col.position.copy(pBot).addScaledVector(dir, 0.5)
    col.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
    col.castShadow = true
    col.receiveShadow = true
    root.add(col)

    // Опорный башмак колонны на полу
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.68), darkCastIronMat)
    foot.position.set(pBot.x, 0.12, pBot.z)
    foot.rotation.y = a
    root.add(foot)
  }

  // 10. Кольцевые площадки обслуживания (галереи с перилами) на уровне распара и верха шахты
  for (const [gy, rInner, rOuter] of [[5.32, 3.18, 4.12], [10.85, 2.28, 3.18]]) {
    const deckPts = [
      new THREE.Vector2(rInner, gy - 0.06),
      new THREE.Vector2(rOuter, gy - 0.06),
      new THREE.Vector2(rOuter, gy + 0.04),
      new THREE.Vector2(rInner, gy + 0.04),
    ]
    const deck = new THREE.Mesh(
      new THREE.LatheGeometry(deckPts, 36, PHI_START + 0.05, PHI_LENGTH - 0.1),
      darkCastIronMat
    )
    deck.castShadow = true
    deck.receiveShadow = true
    root.add(deck)

    // Поручни
    for (const ry of [gy + 0.55, gy + 0.95]) {
      const railPts = [
        new THREE.Vector2(rOuter - 0.04, ry - 0.025),
        new THREE.Vector2(rOuter, ry - 0.025),
        new THREE.Vector2(rOuter, ry + 0.025),
        new THREE.Vector2(rOuter - 0.04, ry + 0.025),
      ]
      const rail = new THREE.Mesh(
        new THREE.LatheGeometry(railPts, 36, PHI_START + 0.05, PHI_LENGTH - 0.1),
        steelMat
      )
      root.add(rail)
    }
    // Стойки перил
    const posts = 14
    for (let i = 0; i <= posts; i++) {
      const a = PHI_START + 0.08 + (i / posts) * (PHI_LENGTH - 0.16)
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.98, 6), steelMat)
      post.position.set(Math.sin(a) * (rOuter - 0.02), gy + 0.5, Math.cos(a) * (rOuter - 0.02))
      root.add(post)
    }
  }

  // 11. Колошник, засыпной аппарат (двойной конус) и газоотвод наверху (y = 12.45..14.6)
  const throatCap = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(2.12, 12.45),
        new THREE.Vector2(1.55, 13.15),
        new THREE.Vector2(1.05, 13.55),
        new THREE.Vector2(1.05, 14.35),
      ],
      32,
      PHI_START,
      PHI_LENGTH
    ),
    steelMat
  )
  root.add(throatCap)

  // Большой и малый конусы засыпного аппарата внутри колошника
  const bigBell = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.72, 24), darkCastIronMat)
  bigBell.position.y = 12.55
  const smallBell = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.45, 20), darkCastIronMat)
  smallBell.position.y = 13.65
  const bellRod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 10), steelMat)
  bellRod.position.y = 13.7
  root.add(bigBell, smallBell, bellRod)

  // Колошниковый газоотвод (слева-сзади)
  const gasPipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.45, 12.15, -0.4),
    new THREE.Vector3(-2.6, 12.95, -0.8),
    new THREE.Vector3(-3.8, 12.35, -1.6),
    new THREE.Vector3(-4.5, 9.2, -2.4),
  ])
  const gasPipe = new THREE.Mesh(
    new THREE.TubeGeometry(gasPipeCurve, 24, 0.36, 12, false),
    steelMat
  )
  root.add(gasPipe)

  // 12. Лётка для чугуна + жёлоб с текущим расплавом + чугуновозный ковш (слева-спереди)
  const runnerGroup = new THREE.Group()
  const streamMat = createMoltenStreamMaterial()

  // Огнеупорный жёлоб от чугунной лётки (y = 1.65) к ковшу слева (компактно, не мешает тексту слева-внизу)
  const troughLen = 2.65
  const troughAngleY = -0.18
  const troughSlope = 0.14

  const troughHolder = new THREE.Group()
  troughHolder.position.set(-1.75, 1.56, 1.05)
  troughHolder.rotation.y = troughAngleY
  troughHolder.rotation.z = troughSlope

  // Боковые стенки и дно жёлоба
  const troughBottom = new THREE.Mesh(new THREE.BoxGeometry(troughLen, 0.14, 0.62), brickMat)
  troughBottom.position.set(-troughLen * 0.5, -0.07, 0)
  const troughWallL = new THREE.Mesh(new THREE.BoxGeometry(troughLen, 0.28, 0.12), darkCastIronMat)
  troughWallL.position.set(-troughLen * 0.5, 0.09, 0.28)
  const troughWallR = new THREE.Mesh(new THREE.BoxGeometry(troughLen, 0.28, 0.12), darkCastIronMat)
  troughWallR.position.set(-troughLen * 0.5, 0.09, -0.28)

  // Поток жидкого чугуна по дну жёлоба
  const streamGeo = new THREE.PlaneGeometry(troughLen - 0.1, 0.38, 24, 4)
  streamGeo.rotateX(-Math.PI / 2)
  // Переворачиваем UV.x чтобы поток шёл от 0 (печь) к 1 (ковш)
  const sUv = streamGeo.attributes.uv
  for (let i = 0; i < sUv.count; i++) sUv.setX(i, 1.0 - sUv.getX(i))
  const streamMesh = new THREE.Mesh(streamGeo, streamMat)
  streamMesh.position.set(-troughLen * 0.5, 0.06, 0)

  troughHolder.add(troughBottom, troughWallL, troughWallR, streamMesh)
  runnerGroup.add(troughHolder)

  // Опоры жёлоба на пол
  for (const dist of [0.95, 2.15]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.3, 0.48), darkCastIronMat)
    const wx = -1.75 - Math.cos(troughAngleY) * dist
    const wz = 1.05 - Math.sin(troughAngleY) * dist
    leg.position.set(wx, 0.62, wz)
    leg.rotation.y = troughAngleY
    runnerGroup.add(leg)
  }

  // Струя расплава, падающая с конца жёлоба в чугуновозный ковш
  const spoutEnd = new THREE.Vector3(-4.28, 1.18, 1.52)
  const pourCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(spoutEnd.x + 0.15, spoutEnd.y + 0.04, spoutEnd.z - 0.05),
    new THREE.Vector3(spoutEnd.x - 0.28, spoutEnd.y - 0.18, spoutEnd.z + 0.1),
    new THREE.Vector3(spoutEnd.x - 0.45, 0.65, spoutEnd.z + 0.15),
  ])
  const pourMesh = new THREE.Mesh(
    new THREE.TubeGeometry(pourCurve, 16, 0.075, 8, false),
    streamMat
  )
  runnerGroup.add(pourMesh)

  // Тёмный стальной ковш для чугуна (создаёт глубину на переднем плане слева)
  const ladle = new THREE.Group()
  ladle.position.set(spoutEnd.x - 0.48, 0, spoutEnd.z + 0.18)
  const ladleShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.68, 1.25, 24, 1, true),
    steelMat
  )
  ladleShell.position.y = 0.64
  ladleShell.castShadow = true
  ladleShell.receiveShadow = true
  const ladleRim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.07, 10, 24), darkCastIronMat)
  ladleRim.rotation.x = Math.PI / 2
  ladleRim.position.y = 1.25
  const ladleMelt = new THREE.Mesh(new THREE.CircleGeometry(0.8, 22), ironMat)
  ladleMelt.rotation.x = -Math.PI / 2
  ladleMelt.position.y = 0.92
  ladle.add(ladleShell, ladleRim, ladleMelt)
  runnerGroup.add(ladle)

  root.add(runnerGroup)

  // 13. Шлаковая лётка (справа, чуть выше чугунной, y = 2.42)
  const slagTrough = new THREE.Group()
  slagTrough.position.set(1.85, 2.34, 1.05)
  slagTrough.rotation.y = 0.32
  slagTrough.rotation.z = -0.18
  const stBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.42), darkCastIronMat)
  stBody.position.set(1.05, 0, 0)
  const stGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.22), slagMat)
  stGlow.rotation.x = -Math.PI / 2
  stGlow.position.set(1.02, 0.1, 0)
  slagTrough.add(stBody, stGlow)
  root.add(slagTrough)

  // 14. Капли расплавленного металла, стекающие сквозь коксовую насадку в заплечиках и горне
  const dropletCount = 26
  const dropletGeo = new THREE.SphereGeometry(0.052, 8, 8)
  dropletGeo.scale(0.65, 1.9, 0.65)
  const dropletMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 1.05, 0.45) })
  const droplets = new THREE.InstancedMesh(dropletGeo, dropletMat, dropletCount)
  const dropletData = []
  for (let i = 0; i < dropletCount; i++) {
    const a = (Math.random() - 0.5) * 1.15
    const r = 0.45 + Math.random() * 1.15
    dropletData.push({
      x: Math.sin(a) * r,
      z: Math.cos(a) * r * 0.72 + 0.55,
      y0: 2.75 + Math.random() * 2.5,
      speed: 1.4 + Math.random() * 1.3,
      phase: Math.random(),
    })
  }
  root.add(droplets)

  // 15. Интерактивные падающие куски шихты (руда / кокс / флюс) для остановки #plavka
  const dropPoolCount = 90
  const dropGeo = new THREE.IcosahedronGeometry(0.15, 0)
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.25,
  })
  const dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, dropPoolCount)
  const dropParticles = []
  const dropColor = new THREE.Color()
  for (let i = 0; i < dropPoolCount; i++) {
    dropParticles.push({ active: false, x: 0, y: -50, z: 0, vy: 0, targetY: 8.5, rot: Math.random() * 6 })
    dropColor.setHex(0x444444)
    dropMesh.setColorAt(i, dropColor)
  }
  dropMesh.instanceColor.needsUpdate = true
  root.add(dropMesh)
  let dropCursor = 0
  let droppedLayers = 0

  function dropChargeLayer(kind) {
    const hex = kind === 'ore' ? 0x6b281c : kind === 'coke' ? 0x1b1c20 : 0xa39e93
    const baseTargetY = 8.4 + Math.min(droppedLayers, 5) * 0.62
    droppedLayers++
    const batch = 26
    for (let k = 0; k < batch; k++) {
      const idx = (dropCursor++) % dropPoolCount
      const p = dropParticles[idx]
      const angle = (Math.random() - 0.5) * 1.1
      const rad = Math.random() * 1.15
      p.active = true
      p.x = Math.sin(angle) * rad
      p.z = Math.cos(angle) * rad * 0.55 + 0.48
      p.y = 12.7 + Math.random() * 1.6
      p.vy = -(2.4 + Math.random() * 1.6)
      p.targetY = baseTargetY + (Math.random() - 0.5) * 0.45
      p.rot = Math.random() * Math.PI * 2
      dropColor.setHex(hex)
      dropMesh.setColorAt(idx, dropColor)
    }
    dropMesh.instanceColor.needsUpdate = true
  }

  function resetDroppedCharge() {
    droppedLayers = 0
    for (const p of dropParticles) {
      p.active = false
      p.y = -50
    }
  }

  // Состояние розжига, дутья и выпуска чугуна
  let heatLevel = 1.0
  let blastLevel = 1.0
  let tapOpen = true

  function setHeatLevel(v) {
    heatLevel = THREE.MathUtils.clamp(v, 0.02, 1.25)
  }

  function setBlastLevel(v) {
    blastLevel = THREE.MathUtils.clamp(v, 0.05, 1.35)
  }

  function setTapOpen(on) {
    tapOpen = !!on
    streamMesh.visible = tapOpen
    pourMesh.visible = tapOpen
    stGlow.visible = tapOpen
  }

  // Именованные 3D-точки привязки всех 7 температурных зон для точных HTML-выносок
  const anchors = {
    koloshnik: new THREE.Vector3(1.18, 11.7, 0.92),
    shahta_top: new THREE.Vector3(1.42, 9.7, 1.05),
    shahta: new THREE.Vector3(1.62, 8.1, 1.18),
    slag_zone: new THREE.Vector3(1.75, 7.0, 1.25),
    raspar: new THREE.Vector3(1.88, 5.9, 1.38),
    zaplechiki: new THREE.Vector3(1.62, 4.42, 1.35),
    gorn: new THREE.Vector3(1.22, 2.18, 1.48),
  }

  const dummy = new THREE.Object3D()

  function update(elapsed, dt = 0.016) {
    const h = heatLevel
    ironMat.uniforms.uTime.value = elapsed
    ironMat.uniforms.uHeat.value = h
    slagMat.uniforms.uTime.value = elapsed
    slagMat.uniforms.uHeat.value = h
    burdenMat.uniforms.uTime.value = elapsed
    burdenMat.uniforms.uBlast.value = blastLevel * h
    burdenChunksMat.uniforms.uTime.value = elapsed
    streamMat.uniforms.uTime.value = elapsed
    tuyereJetMat.uniforms.uTime.value = elapsed
    tuyereJetMat.uniforms.uIntensity.value = blastLevel * h

    // Анимация падающих капель чугуна в зоне заплечиков -> горн
    droplets.visible = h > 0.25
    for (let i = 0; i < dropletCount; i++) {
      const d = dropletData[i]
      const p = (d.phase + elapsed * d.speed * 0.35) % 1
      const y = 5.05 - p * 2.45
      dummy.position.set(d.x, y, d.z)
      const s = (Math.sin(p * Math.PI) * 0.95 + 0.15) * Math.min(1, h)
      dummy.scale.set(s, s * 1.25, s)
      dummy.updateMatrix()
      droplets.setMatrixAt(i, dummy.matrix)
    }
    droplets.instanceMatrix.needsUpdate = true

    // Анимация загружаемой шихты в #plavka
    for (let i = 0; i < dropPoolCount; i++) {
      const p = dropParticles[i]
      if (!p.active) {
        dummy.position.set(0, -50, 0)
        dummy.scale.set(0.001, 0.001, 0.001)
      } else {
        if (p.y > p.targetY) {
          p.vy -= 9.5 * dt
          p.y = Math.max(p.targetY, p.y + p.vy * dt)
          p.rot += 2.6 * dt
        }
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(p.rot, p.rot * 0.7, 0)
        dummy.scale.set(1.15, 0.85, 1.05)
      }
      dummy.updateMatrix()
      dropMesh.setMatrixAt(i, dummy.matrix)
    }
    dropMesh.instanceMatrix.needsUpdate = true
  }

  return {
    root,
    anchors,
    update,
    setHeatLevel,
    setBlastLevel,
    setTapOpen,
    dropChargeLayer,
    resetDroppedCharge,
    materials: { ironMat, slagMat, burdenMat, tuyereJetMat },
  }
}

import * as THREE from 'three'
import { createSoftGlowTexture } from './textures.js'

/**
 * Система частиц ночного цеха:
 * 1) Раскалённые искры из горна, фурм и жёлоба (поднимаются и закручиваются конвекцией)
 * 2) Тонкий тёмный дым / жар, поднимающийся вдоль шахты и над жёлобом
 */
export function buildParticles(scene, { isMobile = false } = {}) {
  const sparkCount = isMobile ? 650 : 2200
  const smokeCount = isMobile ? 90 : 220
  const glowTex = createSoftGlowTexture()

  // --- 1. Искры (Points с кастомным GPU-шейдером) ---
  const spPos = new Float32Array(sparkCount * 3)
  const spVel = new Float32Array(sparkCount * 3)
  const spSeed = new Float32Array(sparkCount * 3) // [phase, size, tempBias]

  for (let i = 0; i < sparkCount; i++) {
    const i3 = i * 3
    const fromRunner = i < sparkCount * 0.22
    if (fromRunner) {
      // Искры над жёлобом и чугунным ковшом
      const t = Math.random()
      spPos[i3] = -1.8 - t * 4.1 + (Math.random() - 0.5) * 0.55
      spPos[i3 + 1] = 0.85 + (1 - t) * 0.75 + Math.random() * 0.35
      spPos[i3 + 2] = 1.2 + t * 1.45 + (Math.random() - 0.5) * 0.55
      spVel[i3] = (Math.random() - 0.5) * 0.75
      spVel[i3 + 1] = 0.9 + Math.random() * 1.85
      spVel[i3 + 2] = (Math.random() - 0.3) * 0.7
    } else {
      // Искры из раскалённого горна, фурм и заплечиков
      const angle = (Math.random() - 0.5) * 1.75
      const rad = 0.35 + Math.random() * 1.75
      spPos[i3] = Math.sin(angle) * rad
      spPos[i3 + 1] = 2.1 + Math.random() * 3.1
      spPos[i3 + 2] = Math.cos(angle) * rad * 0.7 + 0.55 + Math.random() * 0.6
      spVel[i3] = Math.sin(angle) * (0.25 + Math.random() * 0.85) + (Math.random() - 0.5) * 0.4
      spVel[i3 + 1] = 1.25 + Math.random() * 2.8
      spVel[i3 + 2] = 0.35 + Math.random() * 1.15
    }
    spSeed[i3] = Math.random() // фаза жизненного цикла
    spSeed[i3 + 1] = 0.45 + Math.random() * 1.35 // размер
    spSeed[i3 + 2] = 0.45 + Math.random() * 0.55 // начальная температура
  }

  const spGeo = new THREE.BufferGeometry()
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3))
  spGeo.setAttribute('aVel', new THREE.BufferAttribute(spVel, 3))
  spGeo.setAttribute('aSeed', new THREE.BufferAttribute(spSeed, 3))

  const spMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.75) },
      uMap: { value: glowTex },
      uScale: { value: 1.0 },
      uOriginX: { value: 0.0 },
      uBoost: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aVel;
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uScale;
      uniform float uOriginX;
      uniform float uBoost;
      varying float vLife;
      varying float vTemp;

      void main() {
        float lifeSpeed = (0.22 + aSeed.z * 0.28) * (0.75 + 0.45 * uBoost);
        float life = fract(aSeed.x + uTime * lifeSpeed);
        vLife = life;

        vec3 p = position + vec3(uOriginX, 0.0, 0.0) + aVel * (life * (2.4 + uBoost * 0.8));
        // Конвекционное завихрение и лёгкий ветер в цехе
        float swirl = life * 3.8 + aSeed.x * 18.0;
        p.x += sin(swirl + uTime * 1.3) * 0.42 * life;
        p.z += cos(swirl * 0.8 - uTime * 1.1) * 0.35 * life;
        p.y += life * life * (1.1 + uBoost * 0.4);

        vTemp = clamp(aSeed.z * (1.15 - life * 0.85), 0.05, 1.0);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float fade = smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.25, life);
        gl_PointSize = (24.0 * aSeed.y * fade * uPixelRatio * uScale * (0.65 + 0.35 * uBoost)) / max(1.0, -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vLife;
      varying float vTemp;

      vec3 ramp(float t) {
        vec3 c1 = vec3(0.478, 0.122, 0.039);
        vec3 c2 = vec3(1.000, 0.416, 0.102);
        vec3 c3 = vec3(1.000, 0.702, 0.278);
        vec3 c4 = vec3(1.000, 0.945, 0.839);
        if (t < 0.35) return mix(c1, c2, t / 0.35);
        if (t < 0.72) return mix(c2, c3, (t - 0.35) / 0.37);
        return mix(c3, c4, (t - 0.72) / 0.28);
      }

      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float a = tex.a * smoothstep(1.0, 0.25, vLife);
        if (a < 0.02) discard;
        vec3 col = ramp(vTemp) * mix(1.1, 2.4, vTemp);
        gl_FragColor = vec4(col * a, a);
      }
    `,
  })

  const sparks = new THREE.Points(spGeo, spMat)
  sparks.frustumCulled = false
  scene.add(sparks)

  // --- 2. Лёгкая тепловая дымка / подсвеченный дым ---
  const smPos = new Float32Array(smokeCount * 3)
  const smSeed = new Float32Array(smokeCount * 3)
  for (let i = 0; i < smokeCount; i++) {
    const i3 = i * 3
    const overLadle = i < smokeCount * 0.3
    if (overLadle) {
      smPos[i3] = -3.8 + (Math.random() - 0.5) * 3.2
      smPos[i3 + 1] = 1.2 + Math.random() * 2.2
      smPos[i3 + 2] = 1.9 + (Math.random() - 0.5) * 1.8
    } else {
      smPos[i3] = (Math.random() - 0.5) * 4.4
      smPos[i3 + 1] = 4.2 + Math.random() * 6.5
      smPos[i3 + 2] = 0.8 + Math.random() * 2.4
    }
    smSeed[i3] = Math.random()
    smSeed[i3 + 1] = 1.0 + Math.random() * 2.2
    smSeed[i3 + 2] = Math.random()
  }

  const smGeo = new THREE.BufferGeometry()
  smGeo.setAttribute('position', new THREE.BufferAttribute(smPos, 3))
  smGeo.setAttribute('aSeed', new THREE.BufferAttribute(smSeed, 3))

  const smMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.75) },
      uMap: { value: glowTex },
      uOriginX: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uOriginX;
      varying float vAlpha;
      varying float vWarmth;
      void main() {
        float life = fract(aSeed.x + uTime * (0.045 + aSeed.z * 0.035));
        vec3 p = position + vec3(uOriginX, 0.0, 0.0);
        p.y += life * 4.2;
        p.x += sin(life * 3.1 + aSeed.x * 12.0) * 0.75;
        p.z += cos(life * 2.4 + aSeed.z * 9.0) * 0.45;
        vAlpha = sin(life * 3.14159) * 0.055;
        // Ближе к горну дым подсвечен тёплым оранжевым, выше становится тёмно-серым
        vWarmth = clamp(1.0 - (p.y - 2.0) / 8.5, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (240.0 * aSeed.y * (0.65 + life * 0.8) * uPixelRatio) / max(1.5, -mv.z);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying float vAlpha;
      varying float vWarmth;
      void main() {
        float m = texture2D(uMap, gl_PointCoord).a;
        float a = m * vAlpha;
        if (a < 0.004) discard;
        vec3 coldSmoke = vec3(0.08, 0.085, 0.10);
        vec3 warmSmoke = vec3(0.55, 0.20, 0.06);
        vec3 col = mix(coldSmoke, warmSmoke, vWarmth * 0.72);
        gl_FragColor = vec4(col, a);
      }
    `,
  })

  const smoke = new THREE.Points(smGeo, smMat)
  smoke.frustumCulled = false
  scene.add(smoke)

  let targetOriginX = 0
  let targetBoost = 1.0

  function setZone(originX, boost = 1.0) {
    targetOriginX = originX
    targetBoost = boost
  }

  function update(elapsed) {
    spMat.uniforms.uTime.value = elapsed
    smMat.uniforms.uTime.value = elapsed
    spMat.uniforms.uOriginX.value += (targetOriginX - spMat.uniforms.uOriginX.value) * 0.08
    smMat.uniforms.uOriginX.value = spMat.uniforms.uOriginX.value
    spMat.uniforms.uBoost.value += (targetBoost - spMat.uniforms.uBoost.value) * 0.1
  }

  function setPixelRatio(pr) {
    spMat.uniforms.uPixelRatio.value = pr
    smMat.uniforms.uPixelRatio.value = pr
  }

  function setQuality(factor) {
    // Адаптивное снижение частиц при низком FPS
    spGeo.setDrawRange(0, Math.floor(sparkCount * factor))
    smGeo.setDrawRange(0, Math.floor(smokeCount * factor))
  }

  return { sparks, smoke, setZone, update, setPixelRatio, setQuality }
}

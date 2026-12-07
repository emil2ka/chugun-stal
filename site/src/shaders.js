import * as THREE from 'three'

// Общая GLSL-библиотека: быстрый 3D simplex/value noise + честная цветовая температура расплава
const GLSL_NOISE_AND_BLACKBODY = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0,0,0));
  float n100 = hash31(i + vec3(1,0,0));
  float n010 = hash31(i + vec3(0,1,0));
  float n110 = hash31(i + vec3(1,1,0));
  float n001 = hash31(i + vec3(0,0,1));
  float n101 = hash31(i + vec3(1,0,1));
  float n011 = hash31(i + vec3(0,1,1));
  float n111 = hash31(i + vec3(1,1,1));
  return mix(
    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.07 + vec3(13.1, 7.7, 5.3);
    a *= 0.5;
  }
  return v;
}

// Честная шкала цветовой температуры из ТЗ:
// #0a0a0c -> #7a1f0a (тёмно-красный) -> #ff6a1a (оранжевый) -> #ffb347 (янтарь) -> #fff1d6 (бело-жёлтый)
vec3 blackbodyRamp(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.05, 0.025, 0.02);    // остывший уголь/руда
  vec3 c1 = vec3(0.478, 0.122, 0.039);  // #7a1f0a (600-800 °C)
  vec3 c2 = vec3(1.000, 0.416, 0.102);  // #ff6a1a (1000-1200 °C)
  vec3 c3 = vec3(1.000, 0.702, 0.278);  // #ffb347 (1500 °C)
  vec3 c4 = vec3(1.000, 0.945, 0.839);  // #fff1d6 (2000 °C)

  if (t < 0.25) return mix(c0, c1, t / 0.25);
  if (t < 0.55) return mix(c1, c2, (t - 0.25) / 0.30);
  if (t < 0.82) return mix(c2, c3, (t - 0.55) / 0.27);
  return mix(c3, c4, (t - 0.82) / 0.18);
}
`

/**
 * Шейдер жидкого чугуна и шлака в горне (HDR-свечение для избирательного bloom)
 */
export function createMoltenPoolMaterial({ isSlag = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHeat: { value: 1.0 },
      uIsSlag: { value: isSlag ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uIsSlag;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vec3 pos = position;
        // Медленное кипение и конвекция расплава
        float wave = sin(pos.x * 3.1 + uTime * 1.4) * cos(pos.z * 2.8 - uTime * 1.1) * (uIsSlag > 0.5 ? 0.035 : 0.02);
        pos.y += wave;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_AND_BLACKBODY}
      uniform float uTime;
      uniform float uHeat;
      uniform float uIsSlag;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying vec3 vNormal;

      void main() {
        vec3 p = vWorldPos * (uIsSlag > 0.5 ? 1.55 : 1.25);
        float t = uTime * (uIsSlag > 0.5 ? 0.24 : 0.36);

        // Двойной конвекционный поток
        float n1 = fbm(p + vec3(0.0, -t * 0.6, t * 0.4));
        float n2 = fbm(p * 1.9 + vec3(n1 * 1.6, t * 0.5, -n1 * 1.2));
        float crack = smoothstep(0.32, 0.78, n2);

        float temp;
        float hdr;
        if (uIsSlag > 0.5) {
          // Шлак темнее и вязче: глубокий оранжево-красный с тёмной коркой
          temp = mix(0.18, 0.62, crack) * uHeat;
          hdr = mix(0.32, 0.92, crack);
        } else {
          // Жидкий чугун в горне: насыщенный янтарь с раскалёнными бело-жёлтыми жилами
          temp = mix(0.56, 0.96, crack) * uHeat;
          hdr = mix(0.85, 1.52, pow(crack, 1.45));
        }

        // Края возле стенок чуть темнее
        float r = length(vWorldPos.xz);
        float edgeCool = smoothstep(1.75, 0.4, r);
        temp = clamp(temp * (0.82 + 0.22 * edgeCool), 0.0, 1.0);

        vec3 col = blackbodyRamp(temp) * hdr;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    toneMapped: true,
  })
}

/**
 * Шейдер раскалённого столба шихты внутри разреза домны (высота Y -> реальная температура зон 200..2000 °C)
 */
export function createBurdenCoreMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBlast: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_AND_BLACKBODY}
      uniform float uTime;
      uniform float uBlast;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      void main() {
        float y = vLocalPos.y; // y: 2.65 (над шлаком) .. 11.4 (колошник)
        // Нормализованная температура по высоте печи (2000 °C внизу -> 200 °C вверху)
        float hNorm = clamp((y - 2.65) / (11.35 - 2.65), 0.0, 1.0);
        float baseTemp = pow(1.0 - hNorm, 1.28);

        // Яркое ядро у фурм (y ~ 3.25) и мягкий жар в заплечиках (y ~ 4.4)
        float tuyereBoost = exp(-pow((y - 3.25) * 1.45, 2.0)) * 0.22 * uBlast;
        float boshBoost = exp(-pow((y - 4.45) * 0.85, 2.0)) * 0.08 * uBlast;

        // Слои руды / кокса / флюса (горизонтальные волнистые пласты)
        vec3 p = vLocalPos * vec3(1.6, 2.4, 1.6);
        float warp = fbm(p * 0.6 + vec3(0.0, -uTime * 0.06, 0.0));
        float strata = sin(y * 7.2 + warp * 4.5) * 0.5 + 0.5;
        float lumps = fbm(vLocalPos * 4.2 + vec3(0.0, -uTime * 0.12, 0.0));

        // Трещины между кусками кокса раскалены сильнее, чем сами куски
        float crevice = smoothstep(0.22, 0.76, lumps);
        float flicker = 0.95 + 0.05 * sin(uTime * 5.8 + y * 2.4 + warp * 6.0);

        float temp = baseTemp * (0.58 + 0.44 * crevice) + tuyereBoost + boshBoost;
        temp += (strata - 0.5) * 0.09 * (1.0 - hNorm * 0.35);
        temp = clamp(temp * flicker, 0.02, 0.98);

        // Выверенный HDR: bloom мягко подхватывает только ядро горна и горячие трещины заплечиков
        float hdr = mix(0.14, 1.48, pow(temp, 2.05));

        vec3 col = blackbodyRamp(temp) * hdr;

        vec3 L = normalize(vec3(0.15, -0.35, 0.92));
        float ndl = 0.52 + 0.48 * max(0.0, dot(normalize(vNormal), L));
        col *= mix(ndl, 1.0, smoothstep(0.65, 0.96, temp));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * Шейдер потока жидкого чугуна по жёлобу
 */
export function createMoltenStreamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_AND_BLACKBODY}
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float flow = vUv.x * 5.0 - uTime * 2.6;
        float n = fbm(vec3(flow, vUv.y * 3.5, uTime * 0.4));
        float center = 1.0 - abs(vUv.y - 0.5) * 1.9;
        // Ближе к лётке (vUv.x = 0) чугун белее, дальше по жёлобу чуть остывает до оранжевого
        float cool = mix(0.95, 0.62, vUv.x);
        float temp = clamp(cool * (0.78 + 0.28 * n) * (0.65 + 0.4 * max(0.0, center)), 0.15, 1.0);
        float hdr = mix(0.75, 1.55, pow(temp, 1.5));
        gl_FragColor = vec4(blackbodyRamp(temp) * hdr, 1.0);
      }
    `,
  })
}

/**
 * Шейдер струи горячего дутья из фурм (объёмный аддитивный конус)
 */
export function createTuyereJetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_NOISE_AND_BLACKBODY}
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        // vUv.y = 0 у сопла фурмы -> 1 вглубь горна
        float n = fbm(vec3(vUv.x * 6.0, vUv.y * 5.0 - uTime * 5.8, uTime * 0.9));
        float axial = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
        float rim = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.65);
        float alpha = axial * rim * (0.55 + 0.65 * n) * uIntensity;
        float temp = mix(0.98, 0.62, vUv.y);
        vec3 col = blackbodyRamp(temp) * (1.28 * uIntensity);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  })
}

/**
 * Постобработка: тонкое киноплёночное зерно + виньетка (без цветных перекосов)
 */
export const FilmVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.011 },
    uVignette: { value: 0.22 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVignette;
    varying vec2 vUv;

    float rand2(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Мягкая кинематографическая виньетка (не проваливает углы в черноту)
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * (1.35 * uVignette);
      col *= clamp(vig, 0.65, 1.0);

      // Лёгкое плёночное зерно (сильнее в тенях, не пачкает яркий расплав)
      float g = (rand2(vUv * vec2(1280.0, 720.0) + fract(uTime) * 37.0) - 0.5) * uGrain;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col += g * (1.0 - smoothstep(0.4, 1.0, lum));

      gl_FragColor = vec4(max(col, 0.0), tex.a);
    }
  `,
}

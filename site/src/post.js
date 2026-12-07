import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { FilmVignetteShader } from './shaders.js'

/**
 * Постобработка:
 * RenderPass -> избирательный UnrealBloomPass (только на раскалённых HDR-участках) ->
 * FilmVignette (лёгкое зерно и виньетка) -> OutputPass (ACES Filmic Tone Mapping)
 */
export function createPostPipeline(renderer, scene, camera, width, height) {
  // HalfFloat render target для честного HDR bloom (работает в WebGL2, включая Safari iOS)
  const rt = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: 4,
  })

  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))

  // Порог 1.05: избирательный bloom только на самом горячем ядре горна, струях фурм и искрах
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.34, // strength
    0.38, // radius
    1.05  // threshold
  )
  composer.addPass(bloomPass)

  const filmPass = new ShaderPass(FilmVignetteShader)
  composer.addPass(filmPass)

  const outputPass = new OutputPass()
  composer.addPass(outputPass)

  function setSize(w, h) {
    composer.setSize(w, h)
    bloomPass.resolution.set(w, h)
  }

  function setPixelRatio(pr) {
    composer.setPixelRatio(pr)
  }

  function setBloomEnabled(on) {
    bloomPass.enabled = on
  }

  function update(elapsed) {
    filmPass.uniforms.uTime.value = elapsed
  }

  return { composer, bloomPass, filmPass, setSize, setPixelRatio, setBloomEnabled, update }
}

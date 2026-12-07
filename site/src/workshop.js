import * as THREE from 'three'
import { createWetConcreteTextures, createDarkSteelTextures } from './textures.js'

/**
 * Единый ночной металлургический цех вдоль оси X (от -50 до +115):
 * влажный бетонный пол, ритмичные стальные колонны и подкрановые балки,
 * рельсовая колея чугуновоза и энергоэффективный пул тёплого света расплава.
 */
export function buildWorkshop(scene) {
  const group = new THREE.Group()
  group.name = 'Workshop'

  const concrete = createWetConcreteTextures()
  concrete.map.repeat.set(22, 7)
  concrete.bumpMap.repeat.set(22, 7)
  concrete.roughnessMap.repeat.set(22, 7)

  const steel = createDarkSteelTextures()

  // 1. Длинный влажный бетонный пол цеха
  const floorMat = new THREE.MeshStandardMaterial({
    map: concrete.map,
    bumpMap: concrete.bumpMap,
    bumpScale: 0.03,
    roughnessMap: concrete.roughnessMap,
    roughness: 0.56,
    metalness: 0.25,
  })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(210, 68), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(34, 0, 0)
  floor.receiveShadow = true
  group.add(floor)

  const girderMat = new THREE.MeshStandardMaterial({
    map: steel.map,
    roughness: 0.66,
    metalness: 0.74,
    color: new THREE.Color(0x282b33),
  })

  // 2. Пролёт цеха: ритмичный ряд задних стальных колонн (через каждые 14 единиц)
  const colGeo = new THREE.BoxGeometry(0.72, 22, 0.72)
  const colXs = []
  for (let x = -46; x <= 116; x += 14) colXs.push(x)
  const colInst = new THREE.InstancedMesh(colGeo, girderMat, colXs.length)
  const dummy = new THREE.Object3D()
  colXs.forEach((cx, i) => {
    dummy.position.set(cx, 11, -10.4)
    dummy.updateMatrix()
    colInst.setMatrixAt(i, dummy.matrix)
  })
  colInst.instanceMatrix.needsUpdate = true
  group.add(colInst)

  // Подкрановые балки вдоль всего цеха
  const gantry1 = new THREE.Mesh(new THREE.BoxGeometry(176, 0.85, 0.65), girderMat)
  gantry1.position.set(34, 12.8, -9.8)
  const gantry2 = new THREE.Mesh(new THREE.BoxGeometry(176, 0.5, 0.45), girderMat)
  gantry2.position.set(34, 8.2, -10.2)
  group.add(gantry1, gantry2)

  // Каупер (воздухонагреватель) в глубине за доменной печью
  const cowper = new THREE.Group()
  cowper.position.set(7.6, 0, -6.8)
  const cBody = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.75, 15.5, 20), girderMat)
  cBody.position.y = 7.75
  const cDome = new THREE.Mesh(new THREE.SphereGeometry(1.65, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), girderMat)
  cDome.position.y = 15.5
  cowper.add(cBody, cDome)
  group.add(cowper)

  // Непрерывная рельсовая колея для ковша от домны к сталеплавильному пролёту (x = -4 .. +76)
  for (const dz of [-0.55, 0.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(84, 0.08, 0.09), girderMat)
    rail.position.set(36, 0.04, 2.55 + dz)
    group.add(rail)
  }

  scene.add(group)

  // 3. Освещение: 5 производительных источников — 100% в честной тёплой шкале расплава
  const lights = {}

  // Свет горна домны (управляется розжигом и дутьём)
  lights.hearth = new THREE.PointLight(0xffb862, 34, 28, 1.6)
  lights.hearth.position.set(0.0, 2.45, 1.75)
  lights.hearth.castShadow = true
  lights.hearth.shadow.mapSize.set(1024, 1024)
  lights.hearth.shadow.bias = -0.0008
  lights.hearth.shadow.normalBias = 0.04
  scene.add(lights.hearth)

  lights.bosh = new THREE.PointLight(0xff8424, 28, 25, 1.6)
  lights.bosh.position.set(0.1, 4.6, 2.6)
  scene.add(lights.bosh)

  // Подвижный свет активной станции (следует за камерой по цеху — 60 FPS везде!)
  lights.focus = new THREE.PointLight(0xff8c2e, 34, 30, 1.45)
  lights.focus.position.set(0, 5.2, 4.5)
  scene.add(lights.focus)

  lights.rim = new THREE.PointLight(0xff6218, 22, 30, 1.55)
  lights.rim.position.set(-4, 4.2, -3.5)
  scene.add(lights.rim)

  // Тёмный полусферический свет, чтобы сталь и силуэты читались в ночном цехе
  const hemi = new THREE.HemisphereLight(0x232734, 0x260f05, 0.42)
  scene.add(hemi)

  let ignite = 1.0
  const focusTargetPos = new THREE.Vector3(0, 5.2, 4.5)
  const focusTargetColor = new THREE.Color(0xff8c2e)
  let focusTargetInt = 20

  function setIgnite(v) {
    ignite = THREE.MathUtils.clamp(v, 0.02, 1.3)
  }

  function setStationLight(x, y, z, colorHex = 0xff8c2e, intensity = 30) {
    focusTargetPos.set(x, y, z)
    focusTargetColor.setHex(colorHex)
    focusTargetInt = intensity
  }

  function update(elapsed) {
    const f1 = Math.sin(elapsed * 5.2) * 0.045 + Math.sin(elapsed * 11.7) * 0.025
    const f2 = Math.cos(elapsed * 3.9 + 1.2) * 0.05 + Math.sin(elapsed * 8.3) * 0.02

    lights.hearth.intensity = 34 * ignite * (1 + f1)
    lights.bosh.intensity = 28 * ignite * (1 + f2)

    lights.focus.position.lerp(focusTargetPos, 0.08)
    lights.focus.color.lerp(focusTargetColor, 0.08)
    lights.focus.intensity += (focusTargetInt * (1 + f1 * 0.5) - lights.focus.intensity) * 0.08

    lights.rim.position.set(lights.focus.position.x - 4.2, 4.8, -3.2)
    lights.rim.intensity = 18 * Math.max(0.35, ignite)
  }

  return { group, lights, setIgnite, setStationLight, update }
}

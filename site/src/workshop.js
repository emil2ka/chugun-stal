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

  // 1. Влажный бетонный пол цеха (тёмный графитовый бетон с мягкими бликами, без пересвеченного горизонта)
  const floorMat = new THREE.MeshStandardMaterial({
    map: concrete.map,
    bumpMap: concrete.bumpMap,
    bumpScale: 0.03,
    roughnessMap: concrete.roughnessMap,
    roughness: 0.72,
    metalness: 0.14,
    color: new THREE.Color(0x525763),
  })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(220, 64), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.position.set(34, 0, 2)
  floor.receiveShadow = true
  group.add(floor)

  // Задняя стена пролёта цеха (убирает резкий край горизонта, даёт глубину интерьера)
  const wallMat = new THREE.MeshStandardMaterial({
    map: steel.map,
    roughness: 0.85,
    metalness: 0.35,
    color: new THREE.Color(0x20232b),
  })
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(220, 28), wallMat)
  backWall.position.set(34, 14, -12.8)
  group.add(backWall)

  const girderMat = new THREE.MeshStandardMaterial({
    map: steel.map,
    roughness: 0.58,
    metalness: 0.65,
    color: new THREE.Color(0x565d6e),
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

  // 3. Сбалансированное цеховое освещение: тёплый жар расплава + читаемый верхний свет пролёта
  const lights = {}

  // Свет горна домны (управляется розжигом и дутьём)
  lights.hearth = new THREE.PointLight(0xffb862, 42, 32, 1.5)
  lights.hearth.position.set(0.0, 2.45, 1.85)
  lights.hearth.castShadow = true
  lights.hearth.shadow.mapSize.set(1024, 1024)
  lights.hearth.shadow.bias = -0.0008
  lights.hearth.shadow.normalBias = 0.04
  scene.add(lights.hearth)

  lights.bosh = new THREE.PointLight(0xff8a2c, 34, 28, 1.5)
  lights.bosh.position.set(0.1, 4.6, 2.8)
  scene.add(lights.bosh)

  // Подвижный ключевой свет активной станции (всегда чётко подсвечивает текущий агрегат/предметы)
  lights.focus = new THREE.PointLight(0xffb26b, 95, 42, 1.3)
  lights.focus.position.set(0, 5.8, 6.2)
  scene.add(lights.focus)

  // Тёплый контровой свет сбоку/сзади для объёма силуэтов
  lights.rim = new THREE.PointLight(0xff7d32, 46, 38, 1.4)
  lights.rim.position.set(-4.5, 5.2, -3.5)
  scene.add(lights.rim)

  // Направленный верхне-фронтальный свет пролёта цеха — даёт чёткую форму, фаски и текстуры на всех 16 остановках
  lights.keyDir = new THREE.DirectionalLight(0xe4e9f5, 1.25)
  lights.keyDir.position.set(-14, 24, 20)
  scene.add(lights.keyDir)

  // Тёплая встречная подсветка снизу-справа (имитация жара цеха, раскрывает тёмную сталь и кирпич)
  lights.warmDir = new THREE.DirectionalLight(0xff9c52, 0.85)
  lights.warmDir.position.set(16, 7, 14)
  scene.add(lights.warmDir)

  // Полусферический свет (холодный стальной верх + тёплый отблеск пола)
  const hemi = new THREE.HemisphereLight(0x7c879e, 0x5c2c16, 1.05)
  scene.add(hemi)

  let ignite = 1.0
  const focusTargetPos = new THREE.Vector3(0, 5.8, 6.2)
  const focusTargetColor = new THREE.Color(0xffb26b)
  let focusTargetInt = 52

  function setIgnite(v) {
    ignite = THREE.MathUtils.clamp(v, 0.02, 1.3)
  }

  function setStationLight(x, y, z, colorHex = 0xffa858, intensity = 85) {
    focusTargetPos.set(x, y + 0.8, z + 1.8)
    focusTargetColor.setHex(colorHex)
    focusTargetInt = intensity
  }

  function update(elapsed) {
    const f1 = Math.sin(elapsed * 5.2) * 0.04 + Math.sin(elapsed * 11.7) * 0.02
    const f2 = Math.cos(elapsed * 3.9 + 1.2) * 0.04 + Math.sin(elapsed * 8.3) * 0.02

    lights.hearth.intensity = 42 * ignite * (1 + f1)
    lights.bosh.intensity = 34 * ignite * (1 + f2)
    lights.keyDir.intensity = 0.45 + 0.8 * Math.min(1, ignite)
    lights.warmDir.intensity = 0.25 + 0.65 * Math.min(1, ignite)
    hemi.intensity = 0.48 + 0.58 * Math.min(1, ignite)

    lights.focus.position.lerp(focusTargetPos, 0.1)
    lights.focus.color.lerp(focusTargetColor, 0.1)
    lights.focus.intensity += (focusTargetInt * (1 + f1 * 0.4) - lights.focus.intensity) * 0.1

    lights.rim.position.set(lights.focus.position.x - 4.5, 5.4, -3.2)
    lights.rim.intensity = 42 * Math.max(0.45, ignite)
  }

  return { group, lights, setIgnite, setStationLight, update }
}

import {
  STOPS,
  GOAL_TEXT,
  PRODUCTS,
  RAW_MATERIALS,
  IRON_ORES,
  FURNACE_ZONES,
  SMELTING_TASKS,
  FURNACE_METRICS,
  PIG_IRON_CLASSES,
  QUESTIONS_1,
  MARTIN_DATA,
  CONVERTER_DATA,
  ELECTRO_DATA,
  COMPARISON_ROWS,
  QUESTIONS_2,
  TEST_VARIANTS,
  normalizeAnswer,
} from './data.js'
import { renderReportHTML } from './report.js'

/**
 * Управляет всем HTML-интерфейсом поверх единого 3D-холста:
 * - Первый экран с удержанием «Удерживай, чтобы разжечь» (pointer + Enter/Space) + «Войти без эффекта»
 * - Верхняя строка, выдвижной список остановок (+) и точки справа
 * - Компактная панель активной остановки (не более 5 элементов на экране)
 * - 8-секундная подсказка при бездействии (пульсирующая белая рамка вокруг нужной кнопки)
 * - Все интерактивы: шихта/дутьё/лётка, развилка, мартен, конвертер, электропечь, тест, печатный отчёт А4
 */
export function createUI({
  isFast,
  onNavigate,
  onIgniteProgress,
  onIgniteComplete,
  onProductSelect,
  onRawSelect,
  onOreSelect,
  onFurnaceZoneSelect,
  onDropCharge,
  onBlastChange,
  onTapOpen,
  onMartinValve,
  onMartinHeat,
  onConverterAngle,
  onConverterBlow,
  onElectroDepth,
  onElectroMode,
}) {
  const stagePanel = document.getElementById('stage-panel')
  const overlayPanel = document.getElementById('overlay-panel')
  const drawerEl = document.getElementById('stop-drawer')
  const dotsEl = document.getElementById('stop-dots')
  const menuBtn = document.getElementById('menu-btn')
  const menuCounter = document.getElementById('menu-counter')
  const coverGate = document.getElementById('cover-gate')
  const igniteBtn = document.getElementById('ignite-btn')
  const igniteFill = document.getElementById('ignite-fill')
  const ignitePct = document.getElementById('ignite-pct')
  const skipBtn = document.getElementById('skip-btn')

  // Состояние всех остановок
  const state = {
    stopIdx: 0,
    ignited: false,
    drawerOpen: false,
    productIdx: 0,
    rawIdx: 0,
    oreIdx: 0,
    furnaceZoneIdx: 5, // стартуем в #domna с 1500 °C Заплечики или 200 °C — в #domna идём сверху вниз (0..6), а на #domna показываем все 7!
    // Интерактив #plavka
    chargeDone: { ore: false, coke: false, flux: false },
    blastTemp: 200,
    blastDone: false,
    tapOpened: false,
    // Развилка #stal
    visitedUnits: new Set(),
    // Мартен #martin
    martinDir: 1,
    martinTimer: 0,
    martinRunning: false,
    // Конвертер #konverter
    convDeg: 0,
    convCarbon: 4.0,
    convBlowProgress: 0,
    convBlowing: false,
    // Электропечь #elektro
    electroDepth: 20,
    electroMode: 'remelt',
    // Чугун #chugun
    pigClassIdx: 0,
    // Тест #test
    testVariant: 1,
    testInputs: {},
    testChecked: false,
  }

  // --- Построение списка остановок (+) и точек справа ---
  function buildNav() {
    drawerEl.innerHTML = `
      <div class="drawer-head">
        <span class="mono-dim">ПУТЬ ТОННЫ МЕТАЛЛА</span>
        <button type="button" class="drawer-close" id="drawer-close" aria-label="Закрыть меню">×</button>
      </div>
      <ol class="drawer-list">
        ${STOPS.map(
          (s, i) => `
          <li>
            <button type="button" class="drawer-item" data-stop="${i}">
              <span class="mono-dim">[${s.num}]</span>
              <span>${s.title}</span>
            </button>
          </li>`
        ).join('')}
      </ol>
    `
    drawerEl.querySelector('#drawer-close').addEventListener('click', () => setDrawer(false))
    drawerEl.querySelectorAll('.drawer-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.stop)
        if (!state.ignited) finishIgnite(true)
        setDrawer(false)
        onNavigate(idx)
      })
    })

    dotsEl.innerHTML = STOPS.map(
      (s, i) => `
      <button type="button" class="dot-btn" data-stop="${i}" aria-label="${s.num} ${s.title}" title="${s.num} · ${s.title}">
        <span class="dot-tick"></span>
      </button>`
    ).join('')
    dotsEl.querySelectorAll('.dot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.stop)
        if (!state.ignited) finishIgnite(true)
        onNavigate(idx)
      })
    })
  }

  function setDrawer(open) {
    state.drawerOpen = open
    drawerEl.hidden = !open
    menuBtn.setAttribute('aria-expanded', String(open))
  }

  menuBtn.addEventListener('click', () => setDrawer(!state.drawerOpen))

  // --- Таймер бездействия (8 секунд -> белая рамка вокруг нужной кнопки) ---
  let idleTimer = null
  const IDLE_MS = isFast ? 2000 : 8000

  function resetIdle() {
    document.querySelectorAll('.idle-pulse').forEach((el) => el.classList.remove('idle-pulse'))
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      if (!state.ignited && igniteBtn) {
        igniteBtn.classList.add('idle-pulse')
        return
      }
      const target = document.querySelector('[data-primary-action]')
      if (target) target.classList.add('idle-pulse')
    }, IDLE_MS)
  }

  ;['pointerdown', 'keydown', 'wheel', 'input'].forEach((ev) => {
    window.addEventListener(ev, resetIdle, { passive: true })
  })

  // --- Логика первого экрана «Удерживай, чтобы разжечь» ---
  let igniteVal = 0
  let holdingIgnite = false

  function finishIgnite(instant = false) {
    if (state.ignited) return
    state.ignited = true
    holdingIgnite = false
    igniteVal = 1
    onIgniteProgress(1)
    coverGate.classList.add('is-done')
    setTimeout(() => {
      coverGate.hidden = true
    }, instant ? 60 : 750)
    onIgniteComplete()
    renderStop(state.stopIdx)
    resetIdle()
  }

  function startHoldIgnite(e) {
    if (state.ignited) return
    if (e && e.preventDefault) e.preventDefault()
    holdingIgnite = true
    igniteBtn.classList.add('is-holding')
  }
  function stopHoldIgnite() {
    holdingIgnite = false
    if (igniteBtn) igniteBtn.classList.remove('is-holding')
  }

  igniteBtn.addEventListener('pointerdown', startHoldIgnite)
  window.addEventListener('pointerup', stopHoldIgnite)
  window.addEventListener('pointercancel', stopHoldIgnite)
  skipBtn.addEventListener('click', () => finishIgnite(true))

  window.addEventListener('keydown', (e) => {
    if (!state.ignited && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault()
      holdingIgnite = true
      igniteBtn.classList.add('is-holding')
    }
  })
  window.addEventListener('keyup', (e) => {
    if (!state.ignited && (e.code === 'Space' || e.code === 'Enter')) {
      holdingIgnite = false
      igniteBtn.classList.remove('is-holding')
    }
  })

  // --- Удержание «Дутьё» в #plavka и «Продувка O₂» в #konverter ---
  let holdingBlast = false
  let holdingBlow = false
  window.addEventListener('pointerup', () => {
    if (holdingBlast) {
      holdingBlast = false
      onBlastChange(state.blastDone ? 1.0 : 0.25)
    }
    if (holdingBlow) {
      holdingBlow = false
      state.convBlowing = false
      onConverterBlow(0)
    }
  })

  // Ежекадровое обновление длительных удержаний (розжиг, дутьё, продувка O₂, таймер мартена)
  function tick(dt) {
    const mult = isFast ? 4.0 : 1.0

    // 1) Розжиг на обложке
    if (!state.ignited) {
      if (holdingIgnite) {
        igniteVal = Math.min(1, igniteVal + dt * 0.72 * mult)
      } else {
        igniteVal = Math.max(0, igniteVal - dt * 0.95 * mult)
      }
      onIgniteProgress(igniteVal)
      const pct = Math.round(igniteVal * 100)
      igniteFill.style.width = `${pct}%`
      ignitePct.textContent = `${pct}%`
      coverGate.style.setProperty('--ignite', igniteVal.toFixed(3))
      if (igniteVal >= 1) finishIgnite(false)
    }

    // 2) Дутьё в #plavka
    if (holdingBlast && state.stopIdx === 5) {
      state.blastTemp = Math.min(2000, state.blastTemp + dt * 520 * mult)
      const norm = (state.blastTemp - 200) / 1800
      onBlastChange(0.35 + norm * 0.95)
      const tEl = document.getElementById('blast-temp-val')
      const barEl = document.getElementById('blast-bar-fill')
      const zoneEl = document.getElementById('blast-zone-live')
      if (tEl) tEl.textContent = `${Math.round(state.blastTemp)} °C`
      if (barEl) barEl.style.width = `${Math.round(norm * 100)}%`
      // Находим текущую зону по температуре
      const z = [...FURNACE_ZONES].reverse().find((item) => state.blastTemp >= item.tempNum - 80) || FURNACE_ZONES[0]
      if (zoneEl) zoneEl.innerHTML = `<span class="mono">${z.zone} · ${z.reactions[0]}</span>`
      if (state.blastTemp >= 2000 && !state.blastDone) {
        state.blastDone = true
        holdingBlast = false
        onBlastChange(1.0)
        renderStop(5)
      }
    }

    // 3) Ускоренная плавка Мартена (3…6 ч за 8 секунд)
    if (state.martinRunning && state.stopIdx === 9) {
      state.martinTimer = Math.min(1, state.martinTimer + (dt / 8) * mult)
      onMartinHeat(0.25 + state.martinTimer * 0.75)
      const hrs = (state.martinTimer * 5.5).toFixed(1).replace('.', ',')
      const mEl = document.getElementById('martin-timer-val')
      const mBar = document.getElementById('martin-bar-fill')
      if (mEl) mEl.textContent = `${hrs} ч / 3…6 ч`
      if (mBar) mBar.style.width = `${Math.round(state.martinTimer * 100)}%`
      if (state.martinTimer >= 1) {
        state.martinRunning = false
      }
    }

    // 4) Продувка O₂ в конвертере (#konverter)
    if (holdingBlow && state.stopIdx === 10) {
      state.convBlowProgress = Math.min(1, state.convBlowProgress + dt * 0.34 * mult)
      state.convCarbon = 4.0 - state.convBlowProgress * 2.25 // 4.0% -> 1.75% (< 2.14%)
      onConverterBlow(1.0)
      const cEl = document.getElementById('conv-carbon-val')
      const cBar = document.getElementById('conv-carbon-fill')
      if (cEl) {
        const label = state.convCarbon < 2.14 ? 'СТАЛЬ (< 2,14%)' : 'ЧУГУН'
        cEl.textContent = `C = ${state.convCarbon.toFixed(2).replace('.', ',')}% · ${label}`
      }
      if (cBar) cBar.style.width = `${Math.round((state.convCarbon / 4.2) * 100)}%`

      // Поочерёдно подсвечиваем 5 реакций конвертера
      const activeCount = Math.ceil(state.convBlowProgress * 5)
      document.querySelectorAll('.conv-rx-item').forEach((el, idx) => {
        el.classList.toggle('is-lit', idx < activeCount)
      })
      if (state.convBlowProgress >= 1) {
        holdingBlow = false
        state.convBlowing = false
        onConverterBlow(0.15)
      }
    }
  }

  // --- Рендер компактного интерфейса текущей остановки ---
  function renderStop(idx) {
    state.stopIdx = idx
    const stop = STOPS[idx]

    menuCounter.textContent = `[${stop.num} / 15]`
    drawerEl.querySelectorAll('.drawer-item').forEach((el, i) => el.classList.toggle('is-active', i === idx))
    dotsEl.querySelectorAll('.dot-btn').forEach((el, i) => el.classList.toggle('is-active', i === idx))

    // Полноэкранные текстовые/табличные остановки (#voprosy1, #sravnenie, #voprosy2, #test, #otchet)
    const isOverlay = idx === 7 || idx === 12 || idx === 13 || idx === 14 || idx === 15
    overlayPanel.hidden = !isOverlay
    stagePanel.hidden = isOverlay || (!state.ignited && idx === 0)

    if (!isOverlay) {
      overlayPanel.innerHTML = ''
    }

    const head = `
      <div class="stage-meta">
        <span class="mono-dim">[${stop.num}]</span>
        <span>${stop.short.toUpperCase()}</span>
      </div>
    `

    // 00: #start (после розжига — цели работы)
    if (idx === 0) {
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">Путь тонны металла</h1>
        <p class="stage-desc">${GOAL_TEXT}</p>
        <div class="action-row">
          <button type="button" class="btn-act btn-act--primary" data-primary-action id="btn-begin">Начать путь ↓</button>
        </div>
      `
      stagePanel.querySelector('#btn-begin').addEventListener('click', () => onNavigate(1))
      return
    }

    // 01: #primenenie
    if (idx === 1) {
      const cur = PRODUCTS[state.productIdx]
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">Из чугуна и стали</h1>
        <p class="stage-desc"><strong>${cur.name}</strong> — ${cur.note}.</p>
        <div class="chip-grid">
          ${PRODUCTS.map(
            (p, i) => `<button type="button" class="chip ${i === state.productIdx ? 'is-on' : ''}" data-prod="${i}" ${i === (state.productIdx + 1) % PRODUCTS.length ? 'data-primary-action' : ''}>${p.name}</button>`
          ).join('')}
        </div>
      `
      stagePanel.querySelectorAll('[data-prod]').forEach((b) =>
        b.addEventListener('click', () => {
          state.productIdx = Number(b.dataset.prod)
          onProductSelect(state.productIdx)
          renderStop(1)
        })
      )
      return
    }

    // 02: #syrye
    if (idx === 2) {
      const cur = RAW_MATERIALS[state.rawIdx]
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">${cur.name}</h1>
        <p class="stage-desc">${cur.desc}</p>
        <div class="chip-grid">
          ${RAW_MATERIALS.map(
            (m, i) => `<button type="button" class="chip ${i === state.rawIdx ? 'is-on' : ''}" data-raw="${i}" ${i === (state.rawIdx + 1) % RAW_MATERIALS.length ? 'data-primary-action' : ''}>${m.name}</button>`
          ).join('')}
        </div>
      `
      stagePanel.querySelectorAll('[data-raw]').forEach((b) =>
        b.addEventListener('click', () => {
          state.rawIdx = Number(b.dataset.raw)
          onRawSelect(state.rawIdx)
          renderStop(2)
        })
      )
      return
    }

    // 03: #rudy
    if (idx === 3) {
      const cur = IRON_ORES[state.oreIdx]
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">${cur.name}</h1>
        <p class="stage-desc">
          <span class="mono formula-inline">${cur.formula}</span>
          ${cur.formulaRef ? '<span class="ref-tag">справочно</span>' : ''}
          <br>${cur.desc}
        </p>
        <div class="chip-grid">
          ${IRON_ORES.map(
            (o, i) => `<button type="button" class="chip ${i === state.oreIdx ? 'is-on' : ''}" data-ore="${i}" ${i === (state.oreIdx + 1) % IRON_ORES.length ? 'data-primary-action' : ''}>${o.name}</button>`
          ).join('')}
        </div>
      `
      stagePanel.querySelectorAll('[data-ore]').forEach((b) =>
        b.addEventListener('click', () => {
          state.oreIdx = Number(b.dataset.ore)
          onOreSelect(state.oreIdx)
          renderStop(3)
        })
      )
      return
    }

    // 04: #domna — разрез и 7 зон сверху вниз
    if (idx === 4) {
      const z = FURNACE_ZONES[state.furnaceZoneIdx]
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">${z.zone} · <span class="mono">${z.temp}</span></h1>
        <p class="stage-desc">${z.note} <span class="mono-dim">Шихта в печи: ${FURNACE_METRICS.stay}; кампания: ${FURNACE_METRICS.campaign}.</span></p>
        <div class="zone-strip">
          ${FURNACE_ZONES.map(
            (item, i) => `<button type="button" class="chip mono ${i === state.furnaceZoneIdx ? 'is-on' : ''}" data-zone="${i}" ${i === (state.furnaceZoneIdx + 1) % FURNACE_ZONES.length ? 'data-primary-action' : ''}>${item.temp}</button>`
          ).join('')}
        </div>
      `
      stagePanel.querySelectorAll('[data-zone]').forEach((b) =>
        b.addEventListener('click', () => {
          state.furnaceZoneIdx = Number(b.dataset.zone)
          onFurnaceZoneSelect(state.furnaceZoneIdx)
          renderStop(4)
        })
      )
      return
    }

    // 05: #plavka — Ты оператор: Шихта (3/3) -> Дутьё (удержание) -> Лётка
    if (idx === 5) {
      const cnt = Object.values(state.chargeDone).filter(Boolean).length
      const phase = cnt < 3 ? 1 : !state.blastDone ? 2 : 3
      let controls = ''
      if (phase === 1) {
        controls = `
          <div class="op-meta mono">ШАГ 1 / 3 · ШИХТА ${cnt}/3</div>
          <div class="action-row">
            <button type="button" class="btn-act ${state.chargeDone.ore ? 'is-done' : ''}" data-charge="ore" ${!state.chargeDone.ore ? 'data-primary-action' : ''}>Руда</button>
            <button type="button" class="btn-act ${state.chargeDone.coke ? 'is-done' : ''}" data-charge="coke" ${state.chargeDone.ore && !state.chargeDone.coke ? 'data-primary-action' : ''}>Кокс</button>
            <button type="button" class="btn-act ${state.chargeDone.flux ? 'is-done' : ''}" data-charge="flux" ${state.chargeDone.ore && state.chargeDone.coke && !state.chargeDone.flux ? 'data-primary-action' : ''}>Флюс</button>
          </div>
        `
      } else if (phase === 2) {
        const pct = Math.round(((state.blastTemp - 200) / 1800) * 100)
        controls = `
          <div class="op-meta mono">ШАГ 2 / 3 · ГОРЯЧЕЕ ДУТЬЁ · <span id="blast-temp-val">${Math.round(state.blastTemp)} °C</span></div>
          <div class="meter-track"><div class="meter-fill" id="blast-bar-fill" style="width:${pct}%"></div></div>
          <div class="live-rx" id="blast-zone-live"><span class="mono">Удерживайте кнопку, чтобы разогреть горн до 2000 °C</span></div>
          <div class="action-row">
            <button type="button" class="btn-act btn-act--primary" id="btn-blast" data-primary-action>Удерживай: Дутьё</button>
          </div>
        `
      } else {
        controls = `
          <div class="op-meta mono">ШАГ 3 / 3 · ВЫПУСК ${state.tapOpened ? '· C ≥ 2,14%' : ''}</div>
          <div class="action-row">
            <button type="button" class="btn-act btn-act--primary ${state.tapOpened ? 'is-done' : ''}" id="btn-tap" ${!state.tapOpened ? 'data-primary-action' : ''}>${state.tapOpened ? 'Лётка открыта · Чугун в ковше' : 'Открыть лётку'}</button>
            ${state.tapOpened ? '<button type="button" class="btn-act" id="btn-plavka-next" data-primary-action>К чугуну →</button>' : ''}
          </div>
        `
      }

      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">Ты оператор: выплавка</h1>
        <p class="stage-desc">${SMELTING_TASKS[phase === 3 ? 1 : 0]}</p>
        ${controls}
      `

      stagePanel.querySelectorAll('[data-charge]').forEach((b) =>
        b.addEventListener('click', () => {
          const kind = b.dataset.charge
          state.chargeDone[kind] = true
          onDropCharge(kind)
          renderStop(5)
        })
      )
      const blastBtn = stagePanel.querySelector('#btn-blast')
      if (blastBtn) {
        blastBtn.addEventListener('pointerdown', (e) => {
          e.preventDefault()
          holdingBlast = true
        })
      }
      const tapBtn = stagePanel.querySelector('#btn-tap')
      if (tapBtn) {
        tapBtn.addEventListener('click', () => {
          state.tapOpened = true
          onTapOpen(true)
          renderStop(5)
        })
      }
      const nextBtn = stagePanel.querySelector('#btn-plavka-next')
      if (nextBtn) nextBtn.addEventListener('click', () => onNavigate(6))
      return
    }

    // 06: #chugun
    if (idx === 6) {
      const c = PIG_IRON_CLASSES[state.pigClassIdx]
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">${c.name} · <span class="mono">${c.share}</span></h1>
        <p class="stage-desc">
          Чугун — сплав железа с углеродом (<span class="mono">2,14–4,5% C</span>). ${c.desc}<br>
          <span class="mono-dim">Марки: ${c.grades}</span>
        </p>
        <div class="chip-grid">
          ${PIG_IRON_CLASSES.map(
            (item, i) => `<button type="button" class="chip ${i === state.pigClassIdx ? 'is-on' : ''}" data-pig="${i}">${item.name} (${item.share})</button>`
          ).join('')}
        </div>
      `
      stagePanel.querySelectorAll('[data-pig]').forEach((b) =>
        b.addEventListener('click', () => {
          state.pigClassIdx = Number(b.dataset.pig)
          renderStop(6)
        })
      )
      return
    }

    // 07: #voprosy1
    if (idx === 7) {
      overlayPanel.innerHTML = `
        <div class="overlay-card">
          ${head}
          <h1 class="stage-title">Вопросы по доменному процессу</h1>
          <div class="qa-list">
            ${QUESTIONS_1.map(
              (item, i) => `
              <details class="qa-item" ${i === 0 ? 'open' : ''}>
                <summary><span class="mono-dim">0${i + 1}</span> ${item.q}</summary>
                <p>${item.a}</p>
              </details>`
            ).join('')}
          </div>
          <div class="action-row">
            <button type="button" class="btn-act btn-act--primary" id="btn-q1-next" data-primary-action>К выплавке стали →</button>
          </div>
        </div>
      `
      overlayPanel.querySelector('#btn-q1-next').addEventListener('click', () => onNavigate(8))
      return
    }

    // 08: #stal (развилка к 3 агрегатам)
    if (idx === 8) {
      const units = [
        { stop: 9, name: 'Мартеновская печь' },
        { stop: 10, name: 'Конвертер' },
        { stop: 11, name: 'Электропечь' },
      ]
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">От чугуна к стали</h1>
        <p class="stage-desc">В современной металлургии сталь выплавляют в мартеновских печах, конвертерах и электрических печах. Выберите агрегат на развилке:</p>
        <div class="action-row">
          ${units
            .map(
              (u, i) =>
                `<button type="button" class="btn-act ${state.visitedUnits.has(u.stop) ? 'is-done' : ''}" data-go-unit="${u.stop}" ${i === 0 ? 'data-primary-action' : ''}>${u.name}${state.visitedUnits.has(u.stop) ? ' ✓' : ''}</button>`
            )
            .join('')}
        </div>
      `
      stagePanel.querySelectorAll('[data-go-unit]').forEach((b) =>
        b.addEventListener('click', () => {
          const t = Number(b.dataset.goUnit)
          state.visitedUnits.add(t)
          onNavigate(t)
        })
      )
      return
    }

    // 09: #martin
    if (idx === 9) {
      state.visitedUnits.add(9)
      const dirLabel = state.martinDir > 0 ? 'Левый регенератор отдаёт · правый греется' : 'Правый регенератор отдаёт · левый греется'
      const hrs = (state.martinTimer * 5.5).toFixed(1).replace('.', ',')
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">Мартеновская печь</h1>
        <p class="stage-desc">
          <span class="mono-dim">${MARTIN_DATA.years}.</span> ${MARTIN_DATA.summary}
          <span class="mono-dim">Вместимость: 200…900 т · 3…6 ч (до 12 ч) · 400…600 плавок · 10 т/м²·сут · 80 кг/т.</span>
        </p>
        <div class="op-meta mono">${dirLabel} · <span id="martin-timer-val">${hrs} ч / 3…6 ч</span></div>
        <div class="meter-track"><div class="meter-fill" id="martin-bar-fill" style="width:${Math.round(state.martinTimer * 100)}%"></div></div>
        <div class="action-row">
          <button type="button" class="btn-act btn-act--primary" id="btn-valve" data-primary-action>Перекидной клапан</button>
          <button type="button" class="btn-act" id="btn-martin-run">${state.martinRunning ? 'Идёт плавка…' : 'Запустить плавку (8 с)'}</button>
        </div>
      `
      stagePanel.querySelector('#btn-valve').addEventListener('click', () => {
        state.martinDir *= -1
        onMartinValve(state.martinDir)
        renderStop(9)
      })
      stagePanel.querySelector('#btn-martin-run').addEventListener('click', () => {
        state.martinTimer = 0
        state.martinRunning = true
        renderStop(9)
      })
      return
    }

    // 10: #konverter
    if (idx === 10) {
      state.visitedUnits.add(10)
      const cLabel = state.convCarbon < 2.14 ? 'СТАЛЬ (< 2,14%)' : 'ЧУГУН'
      const activeCount = Math.ceil(state.convBlowProgress * 5)
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">Кислородный конвертер</h1>
        <p class="stage-desc">
          Вместимость <span class="mono">130…350 т</span>, поворот <span class="mono">360°</span>, плавка <span class="mono">25…30 мин</span>.
        </p>
        <div class="op-meta mono" id="conv-carbon-val">C = ${state.convCarbon.toFixed(2).replace('.', ',')}% · ${cLabel}</div>
        <div class="meter-track"><div class="meter-fill" id="conv-carbon-fill" style="width:${Math.round((state.convCarbon / 4.2) * 100)}%"></div></div>
        <div class="slider-row">
          <label class="mono-dim" for="conv-angle">Поворот 360°:</label>
          <input id="conv-angle" type="range" min="-180" max="180" value="${state.convDeg}">
          <span class="mono" id="conv-deg-val">${state.convDeg}°</span>
        </div>
        <div class="chip-grid">
          ${CONVERTER_DATA.positions
            .map((p) => `<button type="button" class="chip ${Math.abs(state.convDeg - p.angleDeg) < 8 ? 'is-on' : ''}" data-cpos="${p.angleDeg}">${p.label}</button>`)
            .join('')}
        </div>
        <div class="action-row">
          <button type="button" class="btn-act btn-act--primary" id="btn-blow" data-primary-action>Удерживай: Продувка O₂</button>
        </div>
        <ul class="conv-rx-list mono">
          ${CONVERTER_DATA.reactions
            .map((r, i) => `<li class="conv-rx-item ${i < activeCount ? 'is-lit' : ''}">${r.eq}${r.note ? ` <span class="ref-tag">${r.note}</span>` : ''}</li>`)
            .join('')}
        </ul>
      `
      const slider = stagePanel.querySelector('#conv-angle')
      slider.addEventListener('input', () => {
        state.convDeg = Number(slider.value)
        const dv = stagePanel.querySelector('#conv-deg-val')
        if (dv) dv.textContent = `${state.convDeg}°`
        onConverterAngle(state.convDeg)
      })
      stagePanel.querySelectorAll('[data-cpos]').forEach((b) =>
        b.addEventListener('click', () => {
          state.convDeg = Number(b.dataset.cpos)
          onConverterAngle(state.convDeg)
          renderStop(10)
        })
      )
      const blowBtn = stagePanel.querySelector('#btn-blow')
      blowBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        state.convDeg = 0
        onConverterAngle(0)
        holdingBlow = true
        state.convBlowing = true
      })
      return
    }

    // 11: #elektro
    if (idx === 11) {
      state.visitedUnits.add(11)
      const curMode = ELECTRO_DATA.modes.find((m) => m.id === state.electroMode) || ELECTRO_DATA.modes[0]
      const arcOn = state.electroDepth > 62
      stagePanel.innerHTML = `
        ${head}
        <h1 class="stage-title">Дуговая электропечь</h1>
        <p class="stage-desc">
          Вместимость <span class="mono">${ELECTRO_DATA.capacity}</span> · 3 графитовых электрода.
          <strong>${curMode.title}:</strong> ${curMode.desc}
        </p>
        <div class="slider-row">
          <label class="mono-dim" for="el-depth">Электроды ${arcOn ? '· ДУГА ГОРИТ' : '· ПОДНЯТЫ'}:</label>
          <input id="el-depth" type="range" min="0" max="100" value="${state.electroDepth}" data-primary-action>
          <span class="mono" id="el-depth-val">${state.electroDepth}%</span>
        </div>
        <div class="action-row">
          ${ELECTRO_DATA.modes
            .map((m) => `<button type="button" class="btn-act ${m.id === state.electroMode ? 'btn-act--primary' : ''}" data-emode="${m.id}">${m.label}</button>`)
            .join('')}
        </div>
        <ul class="adv-list">
          ${ELECTRO_DATA.advantages.map((a) => `<li>${a}</li>`).join('')}
        </ul>
      `
      const sl = stagePanel.querySelector('#el-depth')
      sl.addEventListener('input', () => {
        state.electroDepth = Number(sl.value)
        const v = stagePanel.querySelector('#el-depth-val')
        if (v) v.textContent = `${state.electroDepth}%`
        onElectroDepth(state.electroDepth / 100)
      })
      stagePanel.querySelectorAll('[data-emode]').forEach((b) =>
        b.addEventListener('click', () => {
          state.electroMode = b.dataset.emode
          onElectroMode(state.electroMode)
          renderStop(11)
        })
      )
      return
    }

    // 12: #sravnenie
    if (idx === 12) {
      overlayPanel.innerHTML = `
        <div class="overlay-card overlay-card--wide">
          ${head}
          <h1 class="stage-title">Сравнение сталеплавильных агрегатов</h1>
          <div class="table-wrap">
            <table class="dark-table">
              <thead>
                <tr>
                  <th>Показатель</th>
                  <th>Мартеновская печь</th>
                  <th>Конвертер</th>
                  <th>Электропечь</th>
                </tr>
              </thead>
              <tbody>
                ${COMPARISON_ROWS.map(
                  (r) => `
                  <tr>
                    <td>${r.metric}</td>
                    <td class="mono">${r.martin}</td>
                    <td class="mono">${r.converter}</td>
                    <td class="mono">${r.electro}</td>
                  </tr>`
                ).join('')}
              </tbody>
            </table>
          </div>
          <div class="action-row">
            <button type="button" class="btn-act btn-act--primary" id="btn-comp-next">К вопросам →</button>
          </div>
        </div>
      `
      overlayPanel.querySelector('#btn-comp-next').addEventListener('click', () => onNavigate(13))
      return
    }

    // 13: #voprosy2
    if (idx === 13) {
      overlayPanel.innerHTML = `
        <div class="overlay-card">
          ${head}
          <h1 class="stage-title">Вопросы по выплавке стали</h1>
          <div class="qa-list">
            ${QUESTIONS_2.map(
              (item, i) => `
              <details class="qa-item" ${i === 0 ? 'open' : ''}>
                <summary><span class="mono-dim">0${i + 1}</span> ${item.q}</summary>
                <p>${item.a}${item.ref ? ' <span class="ref-tag">справочно</span>' : ''}</p>
              </details>`
            ).join('')}
          </div>
          <div class="action-row">
            <button type="button" class="btn-act btn-act--primary" id="btn-q2-next" data-primary-action>Перейти к тесту →</button>
          </div>
        </div>
      `
      overlayPanel.querySelector('#btn-q2-next').addEventListener('click', () => onNavigate(14))
      return
    }

    // 14: #test — 2 варианта по 5 заданий, мягкая проверка с синонимами, ответы справочные
    if (idx === 14) {
      const qs = TEST_VARIANTS[state.testVariant]
      let score = 0
      const rows = qs
        .map((q) => {
          const val = state.testInputs[q.id] || ''
          const ok = state.testChecked ? q.match(normalizeAnswer(val)) : null
          if (ok) score++
          return `
          <div class="test-q ${ok === true ? 'is-ok' : ok === false ? 'is-err' : ''}">
            <label for="inp-${q.id}">${q.prompt}</label>
            <input id="inp-${q.id}" type="text" class="test-input" value="${val.replace(/"/g, '&quot;')}" placeholder="${q.placeholder}" autocomplete="off">
            <div class="hint-chips">
              ${q.hints.map((h) => `<button type="button" class="hint-chip" data-fill="${q.id}" data-val="${h.replace(/"/g, '&quot;')}">${h}</button>`).join('')}
            </div>
            ${
              state.testChecked
                ? `<div class="test-fb mono">
                    ${ok ? 'верно' : 'подумай ещё'} · ориентир: ${q.answerDisplay}
                    <span class="ref-tag">справочно</span>
                  </div>`
                : ''
            }
          </div>`
        })
        .join('')

      overlayPanel.innerHTML = `
        <div class="overlay-card overlay-card--wide">
          ${head}
          <div class="test-head">
            <h1 class="stage-title">Тест по лабораторной работе №5</h1>
            <div class="action-row">
              <button type="button" class="chip ${state.testVariant === 1 ? 'is-on' : ''}" data-var="1">Вариант 1</button>
              <button type="button" class="chip ${state.testVariant === 2 ? 'is-on' : ''}" data-var="2">Вариант 2</button>
            </div>
          </div>
          <p class="test-note">Ответы проверочного блока приведены <span class="ref-tag">справочно</span> — сверь с преподавателем.</p>
          <div class="test-grid">${rows}</div>
          <div class="action-row">
            <button type="button" class="btn-act btn-act--primary" id="btn-check-test" data-primary-action>Проверить ответы</button>
            <button type="button" class="btn-act" id="btn-reset-test">Сбросить</button>
            ${state.testChecked ? `<span class="mono test-score">Итог: ${score} / ${qs.length}</span>` : ''}
            <button type="button" class="btn-act" id="btn-to-report">К отчёту А4 →</button>
          </div>
        </div>
      `
      overlayPanel.querySelectorAll('[data-var]').forEach((b) =>
        b.addEventListener('click', () => {
          state.testVariant = Number(b.dataset.var)
          state.testChecked = false
          renderStop(14)
        })
      )
      qs.forEach((q) => {
        const inp = overlayPanel.querySelector(`#inp-${q.id}`)
        if (inp) {
          inp.addEventListener('input', () => {
            state.testInputs[q.id] = inp.value
          })
        }
      })
      overlayPanel.querySelectorAll('[data-fill]').forEach((b) =>
        b.addEventListener('click', () => {
          const id = b.dataset.fill
          state.testInputs[id] = b.dataset.val
          const inp = overlayPanel.querySelector(`#inp-${id}`)
          if (inp) inp.value = b.dataset.val
        })
      )
      overlayPanel.querySelector('#btn-check-test').addEventListener('click', () => {
        state.testChecked = true
        renderStop(14)
      })
      overlayPanel.querySelector('#btn-reset-test').addEventListener('click', () => {
        qs.forEach((q) => delete state.testInputs[q.id])
        state.testChecked = false
        renderStop(14)
      })
      overlayPanel.querySelector('#btn-to-report').addEventListener('click', () => onNavigate(15))
      return
    }

    // 15: #otchet — печатный отчёт А4
    if (idx === 15) {
      overlayPanel.innerHTML = `<div class="report-wrap">${renderReportHTML()}</div>`
      const pb = overlayPanel.querySelector('#btn-print-report')
      if (pb) pb.addEventListener('click', () => window.print())
    }
  }

  buildNav()
  resetIdle()

  return {
    state,
    renderStop,
    tick,
    finishIgnite,
    setDrawer,
  }
}

import {
  GOAL_TEXT,
  FURNACE_ZONES,
  COMPARISON_ROWS,
  CONVERTER_DATA,
  FURNACE_METRICS,
} from './data.js'

/**
 * Генерирует HTML печатного отчёта А4 (раздел #otchet и fallback без WebGL).
 * Рассчитан на 2 аккуратные печатные страницы А4. Без имён авторов и без эмодзи.
 */
export function renderReportHTML() {
  const zonesRows = FURNACE_ZONES.map(
    (z) => `
      <tr>
        <td class="mono nowrap">${z.temp}</td>
        <td><strong>${z.zone}</strong></td>
        <td class="mono">${z.reactions.join('<br>')}</td>
      </tr>`
  ).join('')

  const compRows = COMPARISON_ROWS.map(
    (r) => `
      <tr>
        <td>${r.metric}</td>
        <td class="mono">${r.martin}</td>
        <td class="mono">${r.converter}</td>
        <td class="mono">${r.electro}</td>
      </tr>`
  ).join('')

  const convReacts = CONVERTER_DATA.reactions
    .map(
      (r) =>
        `<li><span class="mono">${r.eq}</span>${r.note ? ` <span class="print-tag">${r.note}</span>` : ''} — ${r.desc}</li>`
    )
    .join('')

  return `
  <div class="report-toolbar no-print">
    <div>
      <span class="mono-dim">[15 / 15]</span>
      <span class="report-tb-title">Конспект и печатный отчёт (формат A4 · 2 страницы)</span>
    </div>
    <button type="button" class="btn-print" id="btn-print-report">Печать / PDF</button>
  </div>

  <article class="a4-sheet">
    <section class="a4-page">
      <header class="a4-head">
        <div>
          <div class="a4-kicker mono">ЛАБОРАТОРНАЯ РАБОТА №5 · ХИМИЯ</div>
          <h2 class="a4-title">Получение чугуна и стали</h2>
        </div>
        <div class="a4-fields mono">
          <div>Ф. И.: ___________________________</div>
          <div>Дата: ___________________________</div>
        </div>
      </header>

      <div class="a4-block">
        <h3>1. Цель работы</h3>
        <p>${GOAL_TEXT}</p>
      </div>

      <div class="a4-block">
        <h3>2. Схема пути тонны металла</h3>
        <svg class="a4-diagram" viewBox="0 0 740 88" role="img" aria-label="Схема: руда, кокс и флюсы -> доменная печь -> чугун -> сталеплавильные агрегаты -> сталь">
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#1a1c22"/>
            </marker>
          </defs>
          <rect x="4" y="14" width="150" height="58" rx="3" fill="#f7f7f8" stroke="#1a1c22" stroke-width="1.2"/>
          <text x="79" y="37" text-anchor="middle" font-size="11" font-weight="600" fill="#111">Шихта</text>
          <text x="79" y="55" text-anchor="middle" font-size="9.5" fill="#444">Руда + кокс + флюсы</text>

          <line x1="154" y1="43" x2="188" y2="43" stroke="#1a1c22" stroke-width="1.3" marker-end="url(#arr)"/>

          <rect x="192" y="14" width="150" height="58" rx="3" fill="#f7f7f8" stroke="#1a1c22" stroke-width="1.2"/>
          <text x="267" y="37" text-anchor="middle" font-size="11" font-weight="600" fill="#111">Доменная печь</text>
          <text x="267" y="55" text-anchor="middle" font-size="9.5" fill="#444">200…2000 °C · 5–6 ч</text>

          <line x1="342" y1="43" x2="376" y2="43" stroke="#1a1c22" stroke-width="1.3" marker-end="url(#arr)"/>

          <rect x="380" y="14" width="128" height="58" rx="3" fill="#fff6ee" stroke="#b84210" stroke-width="1.3"/>
          <text x="444" y="37" text-anchor="middle" font-size="11" font-weight="600" fill="#111">Чугун</text>
          <text x="444" y="55" text-anchor="middle" font-size="9.5" fill="#444">C: 2,14–4,5%</text>

          <line x1="508" y1="43" x2="542" y2="43" stroke="#1a1c22" stroke-width="1.3" marker-end="url(#arr)"/>

          <rect x="546" y="14" width="190" height="58" rx="3" fill="#f7f7f8" stroke="#1a1c22" stroke-width="1.2"/>
          <text x="641" y="35" text-anchor="middle" font-size="11" font-weight="600" fill="#111">Сталь (&lt; 2,14% C)</text>
          <text x="641" y="53" text-anchor="middle" font-size="9.2" fill="#444">Мартен · Конвертер · Электропечь</text>
        </svg>
        <p class="a4-small">
          Эффективность доменной печи: пребывание шихты <span class="mono">${FURNACE_METRICS.stay}</span>, кампания — <span class="mono">${FURNACE_METRICS.campaign}</span>.
          Огнеупорность футеровки — не ниже <span class="mono">1580 °C</span>; сухая перегонка угля в кокс — <span class="mono">1000 °C</span>.
        </p>
      </div>

      <div class="a4-block">
        <h3>3. Температурные зоны и реакции в доменной печи</h3>
        <table class="a4-table">
          <thead>
            <tr>
              <th>Температура</th>
              <th>Зона</th>
              <th>Основные реакции</th>
            </tr>
          </thead>
          <tbody>${zonesRows}</tbody>
        </table>
      </div>
    </section>

    <section class="a4-page a4-page-break">
      <div class="a4-block">
        <h3>4. Сравнение чугуна и стали <span class="print-tag">справочно</span></h3>
        <table class="a4-table">
          <thead>
            <tr>
              <th>Параметр</th>
              <th>Чугун</th>
              <th>Сталь</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Содержание углерода</td>
              <td class="mono">2,14–4,5%</td>
              <td class="mono">менее 2,14% <span class="print-tag">справочно</span></td>
            </tr>
            <tr>
              <td>Механические свойства <span class="print-tag">справочно</span></td>
              <td>Хрупкий, твёрдый, не куётся, хорошие литейные свойства</td>
              <td>Прочная, пластичная, поддаётся ковке, прокату и сварке</td>
            </tr>
            <tr>
              <td>Классы / применение</td>
              <td>Передельный (80–90%: М-1, М-2, Б-1, Б-2, Т-1), литейный (8–17%: ЛК-00…ЛК-5), специальный (2–3%); сковороды, трубы, отливки</td>
              <td>Рельсы, болты и гайки, трубы, плуги, вёдра (оцинкованные), детали тракторов, инструмент и балки</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="a4-block">
        <h3>5. Сравнение сталеплавильных агрегатов</h3>
        <table class="a4-table">
          <thead>
            <tr>
              <th>Характеристика</th>
              <th>Мартеновская печь</th>
              <th>Конвертер</th>
              <th>Электропечь</th>
            </tr>
          </thead>
          <tbody>${compRows}</tbody>
        </table>
      </div>

      <div class="a4-block">
        <h3>6. Реакции кислородно-конвертерного процесса</h3>
        <ol class="a4-list">${convReacts}</ol>
      </div>

      <div class="a4-block a4-conclusion">
        <h3>7. Вывод по лабораторной работе</h3>
        <div class="a4-lines">
          <div></div>
          <div></div>
          <div></div>
        </div>
        <div class="a4-sign mono">
          <span>Подпись студента: ___________________</span>
          <span>Оценка / проверка преподавателя: ___________________</span>
        </div>
      </div>
    </section>
  </article>
  `
}

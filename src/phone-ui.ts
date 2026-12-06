import { CHORD_LIBRARY } from './chords-data'
import type { ExerciseConfig } from './exercise'
import { TIME_SIGNATURES, type TimeSignature } from './metronome'

type Status = 'connecting' | 'listening' | 'error'

export interface PhoneUiHooks {
  onExerciseConfig(config: ExerciseConfig): void
  onExerciseStart(): void
  onExerciseStop(): void
  onMetronomeConfig(config: { bpm: number; signature: TimeSignature; click: boolean }): void
  onMetronomeStart(): void
  onMetronomeStop(): void
}

let statusEl: HTMLDivElement
let previewEl: HTMLPreElement
let durationEl: HTMLSelectElement
let diagramEl: HTMLInputElement
let chordBoxes: HTMLInputElement[] = []
let bpmEl: HTMLInputElement
let signatureEl: HTMLSelectElement
let clickEl: HTMLInputElement

function selectedChords(): string[] {
  return CHORD_LIBRARY.filter((_, i) => chordBoxes[i]?.checked).map(c => c.name)
}

function metronomeConfig(): { bpm: number; signature: TimeSignature; click: boolean } {
  return {
    bpm: parseInt(bpmEl?.value ?? '92', 10),
    signature: (signatureEl?.value ?? '4/4') as TimeSignature,
    click: clickEl?.checked ?? true,
  }
}

function currentConfig(): ExerciseConfig {
  return {
    durationSec: parseInt(durationEl?.value ?? '60', 10),
    chords: selectedChords(),
    showDiagram: diagramEl?.checked ?? false,
  }
}

export function mountPhoneUi(hooks: PhoneUiHooks): void {
  const app = document.querySelector<HTMLDivElement>('#app')!
  const chordChecks = CHORD_LIBRARY.map(c => {
    const id = `chord-${c.name.replace('#', 's')}`
    const checked = ['Em', 'Am', 'C', 'G', 'D'].includes(c.name) ? 'checked' : ''
    return `<label class="check"><input type="checkbox" id="${id}" ${checked}> ${c.name}</label>`
  }).join('')

  app.innerHTML = `
    <main class="panel">
      <h1>Even Tuner</h1>
      <div id="status" class="status">Connecting...</div>

      <section class="card">
        <h2>Chord wheel exercise</h2>
        <div class="row">
          <label class="field">Duration
            <select id="duration">
              <option value="30">30s</option>
              <option value="60" selected>60s</option>
              <option value="90">90s</option>
              <option value="120">120s</option>
            </select>
          </label>
          <label class="check"><input type="checkbox" id="diagram"> Show chord diagram</label>
        </div>
        <div class="pool">${chordChecks}</div>
        <div class="row">
          <button id="start" class="btn btn-start">Start</button>
          <button id="stop" class="btn">Stop</button>
        </div>
      </section>

      <section class="card">
        <h2>Metronome</h2>
        <div class="row">
          <label class="field">Tempo
            <input type="range" id="bpm-range" min="40" max="208" value="92">
            <input type="number" id="bpm" min="40" max="208" value="92" class="bpm-num">
          </label>
          <label class="field">Time
            <select id="signature">
              ${TIME_SIGNATURES.map(s => `<option value="${s}" ${s === '4/4' ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </label>
          <label class="check"><input type="checkbox" id="click" checked> Click</label>
        </div>
        <div class="row">
          <button id="metro-start" class="btn btn-start">Start</button>
          <button id="metro-stop" class="btn">Stop</button>
        </div>
      </section>

      <pre id="preview"></pre>
      <footer>Tap glasses: switch mode &middot; Swipe: strings / exercise start-stop &middot; Double-tap: exit</footer>
    </main>
  `

  statusEl = app.querySelector<HTMLDivElement>('#status')!
  previewEl = app.querySelector<HTMLPreElement>('#preview')!
  durationEl = app.querySelector<HTMLSelectElement>('#duration')!
  diagramEl = app.querySelector<HTMLInputElement>('#diagram')!
  chordBoxes = CHORD_LIBRARY.map(c =>
    app.querySelector<HTMLInputElement>(`#chord-${c.name.replace('#', 's')}`)!,
  )
  bpmEl = app.querySelector<HTMLInputElement>('#bpm')!
  signatureEl = app.querySelector<HTMLSelectElement>('#signature')!
  clickEl = app.querySelector<HTMLInputElement>('#click')!

  const pushConfig = () => hooks.onExerciseConfig(currentConfig())
  durationEl.addEventListener('change', pushConfig)
  diagramEl.addEventListener('change', pushConfig)
  chordBoxes.forEach(box => box.addEventListener('change', pushConfig))
  app.querySelector<HTMLButtonElement>('#start')!.addEventListener('click', hooks.onExerciseStart)
  app.querySelector<HTMLButtonElement>('#stop')!.addEventListener('click', hooks.onExerciseStop)

  const pushMetronomeConfig = () => hooks.onMetronomeConfig(metronomeConfig())
  const bpmRange = app.querySelector<HTMLInputElement>('#bpm-range')!
  bpmRange.addEventListener('input', () => {
    bpmEl.value = bpmRange.value
    pushMetronomeConfig()
  })
  bpmEl.addEventListener('input', () => {
    bpmRange.value = bpmEl.value
    pushMetronomeConfig()
  })
  signatureEl.addEventListener('change', pushMetronomeConfig)
  clickEl.addEventListener('change', pushMetronomeConfig)
  app.querySelector<HTMLButtonElement>('#metro-start')!.addEventListener('click', hooks.onMetronomeStart)
  app.querySelector<HTMLButtonElement>('#metro-stop')!.addEventListener('click', hooks.onMetronomeStop)

  injectStyles()
}

export function setPhoneStatus(kind: Status, text: string): void {
  if (!statusEl) return
  statusEl.className = `status status-${kind}`
  statusEl.textContent = text
}

export function setPreview(content: string): void {
  if (previewEl) previewEl.textContent = content
}

function injectStyles(): void {
  const css = `
    :root { color-scheme: dark; }
    html, body { margin: 0; height: 100%; background: #232323; color: #E5E5E5;
      font: 16px/1.4 -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
      touch-action: manipulation; -webkit-text-size-adjust: 100%;
      overscroll-behavior: none; }
    #app { display: flex; height: 100%; }
    .panel { display: flex; flex-direction: column; gap: 16px;
      width: 100%; max-width: 640px; margin: 0 auto; padding: 24px;
      box-sizing: border-box; overflow: auto; }
    h1 { font-size: 18px; font-weight: 600; margin: 0; letter-spacing: 0.02em; }
    h2 { font-size: 14px; font-weight: 600; margin: 0 0 10px; }
    .status { font-size: 12px; padding: 4px 10px; border-radius: 999px;
      border: 1px solid #3E3E3E; color: #A7A7A7; letter-spacing: 0.04em;
      text-transform: uppercase; align-self: flex-start; }
    .status-listening { color: #3CFA44; border-color: #3CFA44;
      background: rgba(60,250,68,0.08); }
    .status-error { color: #FF453A; border-color: #FF453A;
      background: rgba(255,69,58,0.08); }
    .card { background: #2E2E2E; border: 1px solid #3E3E3E; border-radius: 12px;
      padding: 16px; }
    .row { display: flex; align-items: center; gap: 16px; margin: 10px 0; }
    .field { display: flex; align-items: center; gap: 8px; font-size: 13px; }
    select { background: #232323; color: #E5E5E5; border: 1px solid #3E3E3E;
      border-radius: 8px; padding: 6px 10px; font-size: 14px; }
    .pool { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
    .check { display: inline-flex; align-items: center; gap: 6px; font-size: 13px;
      background: #232323; border: 1px solid #3E3E3E; border-radius: 8px;
      padding: 6px 10px; }
    .btn { background: #3E3E3E; color: #E5E5E5; border: none; border-radius: 8px;
      padding: 8px 20px; font-size: 14px; }
    .btn-start { background: #3CFA44; color: #142d15; font-weight: 600; }
    input[type='range'] { accent-color: #3CFA44; }
    .bpm-num { width: 64px; background: #232323; color: #E5E5E5;
      border: 1px solid #3E3E3E; border-radius: 8px; padding: 6px 8px;
      font-size: 14px; }
    pre { flex: 1; overflow: auto; background: #2E2E2E; border: 1px solid #3E3E3E;
      color: #3CFA44; border-radius: 12px; padding: 20px; font-size: 18px;
      line-height: 1.5; min-height: 180px; white-space: pre-wrap; }
    footer { font-size: 12px; color: #7B7B7B; text-align: center; }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
}

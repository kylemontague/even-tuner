import { CHORD_LIBRARY } from './chords-data'
import type { ExerciseConfig } from './exercise'
import { TIME_SIGNATURES, type TimeSignature } from './metronome'
import { TUNINGS } from './tunings'
import { PROFILES } from './profiles'
import { SCALES } from './dsp/scales'
import { NOTE_NAMES } from './dsp/notes'

type Status = 'connecting' | 'listening' | 'error'
export type AudioSource = 'glasses' | 'phone'

export interface PhoneUiHooks {
  onExerciseConfig(config: ExerciseConfig): void
  onExerciseStart(): void
  onExerciseStop(): void
  onMetronomeConfig(config: { bpm: number; signature: TimeSignature; click: boolean }): void
  onMetronomeStart(): void
  onMetronomeStop(): void
  onProfile(profileId: string): void
  onTuning(tuningId: string): void
  onGuided(enabled: boolean): void
  onSource(source: AudioSource): void
  onAutoSwitch(enabled: boolean): void
  onScaleConfig(config: { root: number; scaleId: string }): void
  onJumpMode(mode: string): void
  onCalibrate(): void
}

let statusEl: HTMLDivElement
let previewEl: HTMLPreElement
let durationEl: HTMLSelectElement
let diagramEl: HTMLInputElement
let chordBoxes: HTMLInputElement[] = []
let bpmEl: HTMLInputElement
let signatureEl: HTMLSelectElement
let clickEl: HTMLInputElement
let bestEl: HTMLDivElement
let calResultEl: HTMLDivElement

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

const MODE_BUTTONS: Array<{ mode: string; label: string }> = [
  { mode: 'tuner', label: 'Tuner' },
  { mode: 'chords', label: 'Chords' },
  { mode: 'library', label: 'Library' },
  { mode: 'exercise', label: 'Exercise' },
  { mode: 'scales', label: 'Scales' },
  { mode: 'metronome', label: 'Metro' },
]

export function mountPhoneUi(hooks: PhoneUiHooks): void {
  const app = document.querySelector<HTMLDivElement>('#app')!
  const chordChecks = CHORD_LIBRARY.map(c => {
    const id = `chord-${c.name.replace('#', 's')}`
    const checked = ['Em', 'Am', 'C', 'G', 'D'].includes(c.name) ? 'checked' : ''
    return `<label class="check"><input type="checkbox" id="${id}" ${checked}> ${c.name}</label>`
  }).join('')

  app.innerHTML = `
    <main class="panel">
      <h1>FretLens</h1>
      <div id="status" class="status">Connecting...</div>

      <section class="card">
        <h2>Setup</h2>
        <div class="row">
          <label class="field">Instrument
            <select id="profile">
              ${PROFILES.map(p => `<option value="${p.id}" ${p.id === 'guitar' ? 'selected' : ''}>${p.label}</option>`).join('')}
            </select>
          </label>
          <label class="field">Tuning
            <select id="tuning">
              ${TUNINGS.map(t => `<option value="${t.id}">${t.label}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="row">
          <label class="check"><input type="checkbox" id="guided" checked> Guided string tuning</label>
          <label class="check"><input type="checkbox" id="autoswitch"> Auto mode switch</label>
        </div>
        <div class="row">
          <label class="field">Mic
            <select id="source">
              <option value="glasses" selected>Glasses</option>
              <option value="phone">Phone</option>
            </select>
          </label>
          <button id="cal-run" class="btn">Run sync test</button>
        </div>
        <div id="cal-result" class="hint"></div>
      </section>

      <section class="card">
        <h2>Jump to mode</h2>
        <div class="pool">
          ${MODE_BUTTONS.map(b => `<button class="btn mode-btn" data-mode="${b.mode}">${b.label}</button>`).join('')}
        </div>
      </section>

      <section class="card">
        <h2>Scale trainer</h2>
        <div class="row">
          <label class="field">Root
            <select id="scale-root">
              ${NOTE_NAMES.map((n, i) => `<option value="${i}" ${i === 9 ? 'selected' : ''}>${n}</option>`).join('')}
            </select>
          </label>
          <label class="field">Scale
            <select id="scale-type">
              ${SCALES.map(s => `<option value="${s.id}" ${s.id === 'minor-pent' ? 'selected' : ''}>${s.label}</option>`).join('')}
            </select>
          </label>
        </div>
      </section>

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

      <div id="best" class="hint"></div>
      <pre id="preview"></pre>
      <footer>Tap glasses: switch mode &middot; Swipe: strings / browse / start-stop &middot; Double-tap: exit</footer>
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
  bestEl = app.querySelector<HTMLDivElement>('#best')!
  calResultEl = app.querySelector<HTMLDivElement>('#cal-result')!

  const pushConfig = () => {
    hooks.onExerciseConfig(currentConfig())
    setBestText(null)
  }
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

  const profileEl = app.querySelector<HTMLSelectElement>('#profile')!
  const tuningEl = app.querySelector<HTMLSelectElement>('#tuning')!
  profileEl.addEventListener('change', () => {
    const profile = PROFILES.find(p => p.id === profileEl.value) ?? PROFILES[0]
    tuningEl.value = profile.tuningId
    hooks.onProfile(profile.id)
    hooks.onTuning(profile.tuningId)
  })
  tuningEl.addEventListener('change', () => hooks.onTuning(tuningEl.value))
  app.querySelector<HTMLInputElement>('#guided')!.addEventListener('change', e =>
    hooks.onGuided((e.target as HTMLInputElement).checked),
  )
  app.querySelector<HTMLInputElement>('#autoswitch')!.addEventListener('change', e =>
    hooks.onAutoSwitch((e.target as HTMLInputElement).checked),
  )
  app.querySelector<HTMLSelectElement>('#source')!.addEventListener('change', e =>
    hooks.onSource((e.target as HTMLSelectElement).value as AudioSource),
  )
  app.querySelector<HTMLButtonElement>('#cal-run')!.addEventListener('click', hooks.onCalibrate)

  const rootEl = app.querySelector<HTMLSelectElement>('#scale-root')!
  const typeEl = app.querySelector<HTMLSelectElement>('#scale-type')!
  const pushScale = () => hooks.onScaleConfig({ root: parseInt(rootEl.value, 10), scaleId: typeEl.value })
  rootEl.addEventListener('change', pushScale)
  typeEl.addEventListener('change', pushScale)

  app.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach(btn =>
    btn.addEventListener('click', () => hooks.onJumpMode(btn.dataset.mode!)),
  )

  injectStyles()
}

function setBestText(text: string | null): void {
  if (bestEl) bestEl.textContent = text ?? ''
}

export function setBestDisplay(text: string): void {
  setBestText(text)
}

export function setCalibrationResult(text: string): void {
  if (calResultEl) calResultEl.textContent = text
}

export function setPhoneStatus(kind: Status, text: string): void {
  if (!statusEl) return
  statusEl.className = `status status-${kind}`
  statusEl.textContent = text
}

export function setPreview(content: string): void {
  if (previewEl) previewEl.textContent = content
}

export function setScalePreview(canvas: HTMLCanvasElement | null): void {
  document.getElementById('scale-preview')?.remove()
  if (!canvas || !previewEl) return
  canvas.id = 'scale-preview'
  canvas.setAttribute('aria-label', 'Fretboard, high strings at the top; filled notes are roots')
  canvas.style.cssText = 'display:block;width:100%;height:auto;margin-top:16px;background:#000'
  previewEl.before(canvas)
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
    .row { display: flex; align-items: center; gap: 16px; margin: 10px 0; flex-wrap: wrap; }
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
    .hint { font-size: 12px; color: #A7A7A7; min-height: 16px; }
    pre { flex: 1; overflow: auto; background: #2E2E2E; border: 1px solid #3E3E3E;
      color: #3CFA44; border-radius: 12px; padding: 20px; font-size: 18px;
      line-height: 1.5; min-height: 180px; white-space: pre-wrap; }
    footer { font-size: 12px; color: #7B7B7B; text-align: center; }
  `
  const style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
}

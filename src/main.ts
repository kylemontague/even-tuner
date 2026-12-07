import {
  waitForEvenAppBridge,
  AudioInputSource,
  TextContainerProperty,
  CreateStartUpPageContainer,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk'
import { AudioPipeline, type AnalysisFrame } from './audio/pipeline'
import { AppState, type Mode, AUTO_STRING } from './state'
import { ExerciseGame } from './exercise'
import { MetronomeEngine } from './metronome'
import { GuidedTuner } from './tuner'
import { AutoSwitch } from './autoswitch'
import { SyncCalibration, calibrationPlan } from './calibration'
import { startPhoneMic, type PhoneMicHandle } from './phone-mic'
import { profileById } from './profiles'
import { tuningById } from './tunings'
import { centsBetween, midiFromName, midiToFreq } from './dsp/notes'
import { renderScreen, screenDiagram } from './screens'
import { mountPhoneUi, setPhoneStatus, setPreview, setScalePreview, setBestDisplay, setCalibrationResult } from './phone-ui'
import { GlassesDisplay } from './glasses-display'
import { RecognitionFilter } from './recognition'

const state = new AppState()
const recognition = new RecognitionFilter()
let lastFrame: AnalysisFrame | null = null
const exercise = new ExerciseGame()
const guidedTuner = new GuidedTuner()
const autoswitch = new AutoSwitch()
const calibration = new SyncCalibration()
const metronome = new MetronomeEngine(event => {
  if (metronome.currentConfig.click) playClick(event.isDownbeat)
  flushRender()
})

let audioCtx: AudioContext | null = null
let phoneMic: PhoneMicHandle | null = null

function resumeAudio(): void {
  if (!audioCtx) audioCtx = new AudioContext()
  void audioCtx.resume()
}

function playClickAt(when: number, downbeat: boolean): void {
  if (!audioCtx) return
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.frequency.value = downbeat ? 1600 : 1100
  gain.gain.setValueAtTime(0.25, when)
  gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05)
  osc.connect(gain)
  gain.connect(audioCtx.destination)
  osc.start(when)
  osc.stop(when + 0.06)
}

function playClick(downbeat: boolean): void {
  if (!audioCtx) return
  playClickAt(audioCtx.currentTime, downbeat)
}

function metroSnapshot() {
  return metronome.snapshot(Date.now())
}

function guidedInfo() {
  if (!state.guided || state.mode !== 'tuner' || state.stringIndex === AUTO_STRING) return null
  const strings = tuningById(state.tuningId).strings
  guidedTuner.configure(strings)
  return {
    marks: strings.map((_, i) => guidedTuner.isDone(i)),
    active: state.stringIndex,
    progress: guidedTuner.progress(),
  }
}

function currentScreen(): string {
  return renderScreen(state, lastFrame, exercise.snapshot(Date.now()), metroSnapshot(), guidedInfo())
}

function bestKey(durationSec: number): string {
  return `fretlens-best-${durationSec}`
}

function loadBest(durationSec: number): number | null {
  try {
    const raw = window.localStorage.getItem(bestKey(durationSec))
    return raw === null ? null : parseInt(raw, 10)
  } catch {
    return null
  }
}

function saveBest(durationSec: number, score: number): void {
  try {
    window.localStorage.setItem(bestKey(durationSec), String(score))
  } catch {
    /* storage unavailable */
  }
}

mountPhoneUi({
  onExerciseConfig: config => {
    exercise.configure(config)
    exercise.setBest(loadBest(config.durationSec) ?? 0)
  },
  onExerciseStart: () => {
    exercise.start(Date.now())
    scheduleGlassesRender()
  },
  onExerciseStop: () => {
    exercise.stop()
    scheduleGlassesRender()
  },
  onMetronomeConfig: config => metronome.configure(config),
  onMetronomeStart: () => {
    resumeAudio()
    metronome.start(Date.now())
    flushRender()
  },
  onMetronomeStop: () => {
    metronome.stop()
    flushRender()
  },
  onProfile: profileId => {
    recognition.reset()
    lastFrame = null
    const profile = profileById(profileId)
    pipeline.setRange(profile.minFreq, profile.maxFreq)
  },
  onTuning: tuningId => {
    recognition.reset()
    lastFrame = null
    state.tuningId = tuningId
    state.stringIndex = AUTO_STRING
    guidedTuner.reset()
    guidedTuner.configure(tuningById(tuningId).strings)
    scheduleGlassesRender()
  },
  onGuided: enabled => {
    state.guided = enabled
    scheduleGlassesRender()
  },
  onSource: async source => {
    recognition.reset()
    lastFrame = null
    if (source === 'phone') {
      await bridge.audioControl(false)
      phoneMic = await startPhoneMic(pcm => pipeline.pushPcm(pcm))
      setPhoneStatus(
        phoneMic ? 'listening' : 'error',
        phoneMic ? 'Phone microphone live' : 'Phone mic denied - using glasses',
      )
      if (!phoneMic) {
        await bridge.audioControl(true, AudioInputSource.Glasses)
      }
    } else {
      phoneMic?.stop()
      phoneMic = null
      pipeline.reset()
      const ok = await bridge.audioControl(true, AudioInputSource.Glasses)
      setPhoneStatus(ok ? 'listening' : 'error', ok ? 'Glasses microphone live' : 'Mic failed to start')
    }
  },
  onAutoSwitch: enabled => {
    autoswitch.reset()
    autoSwitchEnabled = enabled
  },
  onScaleConfig: ({ root, scaleId }) => {
    state.scaleRoot = root
    state.scaleId = scaleId
    scheduleGlassesRender()
  },
  onJumpMode: mode => {
    state.setMode(mode as Mode)
    scheduleGlassesRender()
  },
  onCalibrate: () => {
    resumeAudio()
    if (!audioCtx) return
    calibration.reset()
    setCalibrationResult('Running...')
    const base = audioCtx.currentTime + 0.15
    const pulses = calibrationPlan(6, 600)
    pulses.forEach((offset, i) => {
      const when = base + offset / 1000
      playClickAt(when, true)
      window.setTimeout(() => {
        void sendTextNow('SYNC TEST\n\nCLICK', false)
        calibration.record((audioCtx!.currentTime - when) * 1000)
        if (i === pulses.length - 1) {
          window.setTimeout(() => {
            const report = calibration.report()
            setCalibrationResult(
              `App-side timing gap: mean ${report.meanMs}ms (min ${report.minMs}, max ${report.maxMs}, n=${report.count}). ` +
              'Watch the lens: each CLICK pulse should appear as the phone click sounds.',
            )
            scheduleGlassesRender()
          }, 700)
        }
      }, (0.15 + offset / 1000) * 1000)
    })
  },
})

const bridge = await waitForEvenAppBridge()

const mainContainer = new TextContainerProperty({
  xPosition: 0,
  yPosition: 0,
  width: 576,
  height: 288,
  borderWidth: 0,
  borderColor: 5,
  paddingLength: 4,
  containerID: 1,
  containerName: 'tuner',
  content: currentScreen(),
  isEventCapture: 1,
})

const created = await bridge.createStartUpPageContainer(
  new CreateStartUpPageContainer({ containerTotalNum: 1, textObject: [mainContainer] }),
)
if (created !== 0) {
  setPhoneStatus('error', `startup page failed: ${created}`)
  console.error('createStartUpPageContainer failed:', created)
}

const display = new GlassesDisplay(bridge, setScalePreview)
let lastRender = renderKey(currentScreen())
let renderTimer: number | null = null
let autoSwitchEnabled = false
let exerciseWasRunning = false

function renderKey(content: string, bitmap = true): string {
  return JSON.stringify([content, bitmap ? screenDiagram(state, exercise.snapshot(Date.now()), lastFrame) : null])
}

async function sendTextNow(content: string, bitmap = true): Promise<void> {
  lastRender = renderKey(content, bitmap)
  setPreview(content)
  try {
    await display.render({ content, diagram: bitmap ? screenDiagram(state, exercise.snapshot(Date.now()), lastFrame) : undefined })
  } catch (error) {
    lastRender = ''
    setPhoneStatus('error', 'Display update failed; retrying')
    console.error('Display update failed:', error)
  }
}

function flushRender(): void {
  if (renderTimer !== null) {
    window.clearTimeout(renderTimer)
    renderTimer = null
  }
  const content = currentScreen()
  if (renderKey(content) !== lastRender) void sendTextNow(content)
}

function scheduleGlassesRender(): void {
  if (renderTimer !== null) return
  renderTimer = window.setTimeout(() => {
    renderTimer = null
    const content = currentScreen()
    if (renderKey(content) === lastRender) return
    void sendTextNow(content)
  }, 150)
}

const pipeline = new AudioPipeline((frame: AnalysisFrame) => {
  lastFrame = recognition.update(frame, performance.now())
  exercise.onFrame(frame)

  if (state.mode === 'tuner' && state.guided && state.stringIndex !== AUTO_STRING && frame.pitch > 0) {
    const targetMidi = midiFromName(state.targetLabel)
    const cents = centsBetween(frame.pitch, midiToFreq(targetMidi))
    const action = guidedTuner.update(cents, state.stringIndex)
    if (action === 'advance') {
      state.stringIndex = guidedTuner.nextPending(state.stringIndex)
    }
  }

  if (autoSwitchEnabled) {
    const action = autoswitch.update(frame, state.mode)
    if (action === 'to-chords') state.setMode('chords')
    else if (action === 'to-tuner') state.setMode('tuner')
  }

  scheduleGlassesRender()
})

const micStarted = await bridge.audioControl(true, AudioInputSource.Glasses)
setPhoneStatus(micStarted ? 'listening' : 'error', micStarted ? 'Microphone live' : 'Mic failed to start')
if (!micStarted) console.error('audioControl(true) returned false')

exercise.setBest(loadBest(60) ?? 0)

window.setInterval(() => {
  if (metronome.tick(Date.now()) > 0) flushRender()
  if (exercise.tick(Date.now())) {
    flushRender()
    const snap = exercise.snapshot(Date.now())
    if (!snap.running && snap.finished) {
      const prevBest = loadBest(snap.config.durationSec)
      if (snap.score > 0 && (prevBest === null || snap.score > prevBest)) {
        saveBest(snap.config.durationSec, snap.score)
      }
      setBestDisplay(`Best (60s): ${loadBest(60) ?? '-'}`)
    }
  }
  if (exercise.isRunning !== exerciseWasRunning) {
    exerciseWasRunning = exercise.isRunning
    if (!exercise.isRunning) flushRender()
  }
  if (exercise.isRunning && state.mode === 'exercise') {
    const secs = exercise.snapshot(Date.now()).remainingSec
    if (secs !== lastShownSecond) {
      lastShownSecond = secs
      scheduleGlassesRender()
    }
  }
}, 25)

let lastShownSecond = -1

function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

let cleanedUp = false
function cleanup(): void {
  if (cleanedUp) return
  cleanedUp = true
  void bridge.audioControl(false)
  phoneMic?.stop()
  phoneMic = null
  unsubscribe()
}

const unsubscribe = bridge.onEvenHubEvent(event => {
  const pcm = event.audioEvent?.audioPcm
  if (pcm && !phoneMic) pipeline.pushPcm(pcm)

  const sysType = eventTypeOf(event.sysEvent)
  const textType = eventTypeOf(event.textEvent)

  if (sysType === OsEventTypeList.DOUBLE_CLICK_EVENT || textType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    void bridge.shutDownPageContainer(1)
    return
  }

  if (sysType === OsEventTypeList.CLICK_EVENT || textType === OsEventTypeList.CLICK_EVENT) {
    state.tap()
    scheduleGlassesRender()
    return
  }

  if (textType === OsEventTypeList.SCROLL_TOP_EVENT) {
    if (state.mode === 'exercise') {
      exercise.start(Date.now())
    } else if (state.mode === 'metronome') {
      resumeAudio()
      metronome.start(Date.now())
      flushRender()
    } else {
      state.swipe(1)
    }
    scheduleGlassesRender()
    return
  }

  if (textType === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
    if (state.mode === 'exercise') {
      exercise.stop()
      flushRender()
    } else if (state.mode === 'metronome') {
      metronome.stop()
      flushRender()
    } else {
      state.swipe(-1)
    }
    scheduleGlassesRender()
    return
  }

  if (sysType === OsEventTypeList.SYSTEM_EXIT_EVENT || sysType === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    cleanup()
  }
})

window.addEventListener('beforeunload', cleanup)

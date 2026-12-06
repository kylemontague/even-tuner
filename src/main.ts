import {
  waitForEvenAppBridge,
  AudioInputSource,
  TextContainerProperty,
  CreateStartUpPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk'
import { AudioPipeline, type AnalysisFrame } from './audio/pipeline'
import { AppState } from './state'
import { ExerciseGame } from './exercise'
import { MetronomeEngine } from './metronome'
import { renderScreen } from './screens'
import { mountPhoneUi, setPhoneStatus, setPreview } from './phone-ui'

const state = new AppState()
const exercise = new ExerciseGame()
const metronome = new MetronomeEngine(event => {
  if (metronome.currentConfig.click) playClick(event.isDownbeat)
})

let audioCtx: AudioContext | null = null

function resumeAudio(): void {
  if (!audioCtx) audioCtx = new AudioContext()
  void audioCtx.resume()
}

function playClick(downbeat: boolean): void {
  if (!audioCtx) return
  const t = audioCtx.currentTime
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.frequency.value = downbeat ? 1600 : 1100
  gain.gain.setValueAtTime(0.25, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05)
  osc.connect(gain)
  gain.connect(audioCtx.destination)
  osc.start(t)
  osc.stop(t + 0.06)
}

function metroSnapshot() {
  return metronome.snapshot(Date.now())
}

mountPhoneUi({
  onExerciseConfig: config => exercise.configure(config),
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
    scheduleGlassesRender()
  },
  onMetronomeStop: () => {
    metronome.stop()
    scheduleGlassesRender()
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
  content: renderScreen(state, null, exercise.snapshot(Date.now()), metroSnapshot()),
  isEventCapture: 1,
})

const created = await bridge.createStartUpPageContainer(
  new CreateStartUpPageContainer({ containerTotalNum: 1, textObject: [mainContainer] }),
)
if (created !== 0) {
  setPhoneStatus('error', `startup page failed: ${created}`)
  console.error('createStartUpPageContainer failed:', created)
}

let lastFrame: AnalysisFrame | null = null
let lastRender = renderScreen(state, null, exercise.snapshot(Date.now()), metroSnapshot())
let renderTimer: number | null = null

function scheduleGlassesRender(): void {
  if (renderTimer !== null) return
  renderTimer = window.setTimeout(() => {
    renderTimer = null
    const content = renderScreen(state, lastFrame, exercise.snapshot(Date.now()), metroSnapshot())
    if (content === lastRender) return
    lastRender = content
    setPreview(content)
    void bridge.textContainerUpgrade(
      new TextContainerUpgrade({ containerID: 1, containerName: 'tuner', content }),
    )
  }, 150)
}

const pipeline = new AudioPipeline((frame: AnalysisFrame) => {
  lastFrame = frame
  exercise.onFrame(frame)
  scheduleGlassesRender()
})

const micStarted = await bridge.audioControl(true, AudioInputSource.Glasses)
setPhoneStatus(micStarted ? 'listening' : 'error', micStarted ? 'Microphone live' : 'Mic failed to start')
if (!micStarted) console.error('audioControl(true) returned false')

window.setInterval(() => {
  if (metronome.tick(Date.now()) > 0) scheduleGlassesRender()
  if (exercise.tick(Date.now())) scheduleGlassesRender()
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
  unsubscribe()
}

const unsubscribe = bridge.onEvenHubEvent(event => {
  const pcm = event.audioEvent?.audioPcm
  if (pcm) pipeline.pushPcm(pcm)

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
    } else {
      state.swipe(1)
    }
    scheduleGlassesRender()
    return
  }

  if (textType === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
    if (state.mode === 'exercise') {
      exercise.stop()
    } else if (state.mode === 'metronome') {
      metronome.stop()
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

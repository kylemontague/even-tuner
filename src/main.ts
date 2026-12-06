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
import { renderScreen } from './screens'
import { mountPhoneUi, setPhoneStatus, setPreview } from './phone-ui'

mountPhoneUi()

const bridge = await waitForEvenAppBridge()
const state = new AppState()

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
  content: renderScreen(state, null),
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
let lastRender = renderScreen(state, null)
let renderTimer: number | null = null

function scheduleGlassesRender(): void {
  if (renderTimer !== null) return
  renderTimer = window.setTimeout(() => {
    renderTimer = null
    const content = renderScreen(state, lastFrame)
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
  scheduleGlassesRender()
})

const micStarted = await bridge.audioControl(true, AudioInputSource.Glasses)
setPhoneStatus(micStarted ? 'listening' : 'error', micStarted ? 'Microphone live' : 'Mic failed to start')
if (!micStarted) console.error('audioControl(true) returned false')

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
    state.swipe(1)
    scheduleGlassesRender()
    return
  }

  if (textType === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
    state.swipe(-1)
    scheduleGlassesRender()
    return
  }

  if (sysType === OsEventTypeList.SYSTEM_EXIT_EVENT || sysType === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    cleanup()
  }
})

window.addEventListener('beforeunload', cleanup)

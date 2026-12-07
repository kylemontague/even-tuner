import { afterEach, expect, it, vi } from 'vitest'

const bridge = vi.hoisted(() => ({
  createStartUpPageContainer: vi.fn().mockResolvedValue(0),
  audioControl: vi.fn().mockResolvedValue(true),
  onEvenHubEvent: vi.fn().mockReturnValue(() => {}),
}))

vi.mock('@evenrealities/even_hub_sdk', async importOriginal => ({
  ...await importOriginal<typeof import('@evenrealities/even_hub_sdk')>(),
  waitForEvenAppBridge: vi.fn().mockResolvedValue(bridge),
}))

vi.mock('../src/phone-ui', () => ({
  mountPhoneUi: vi.fn(),
  setPhoneStatus: vi.fn(),
  setPreview: vi.fn(),
  setScalePreview: vi.fn(),
  setBestDisplay: vi.fn(),
  setCalibrationResult: vi.fn(),
}))

afterEach(() => vi.unstubAllGlobals())

it('creates the initial glasses display and starts listening for audio and input', async () => {
  // Load SDK models without starting its browser bridge in this Node test.
  await vi.importActual('@evenrealities/even_hub_sdk')
  vi.stubGlobal('window', {
    localStorage: { getItem: vi.fn().mockReturnValue(null) },
    setInterval: vi.fn(),
    addEventListener: vi.fn(),
  })

  await import('../src/main')

  expect(bridge.createStartUpPageContainer).toHaveBeenCalledOnce()
  const page = bridge.createStartUpPageContainer.mock.calls[0][0]
  expect(page.textObject[0].content).toContain('TUNER')
  expect(bridge.audioControl).toHaveBeenCalledWith(true, expect.anything())
  expect(bridge.onEvenHubEvent).toHaveBeenCalledOnce()
})

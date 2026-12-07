import { describe, expect, it, vi } from 'vitest'
import { ImageRawDataUpdateResult, validateEvenHubPageContainer } from '@evenrealities/even_hub_sdk'
import { GlassesDisplay } from '../src/glasses-display'

function setup() {
  const bridge = {
    rebuildPageContainer: vi.fn().mockResolvedValue(true),
    textContainerUpgrade: vi.fn().mockResolvedValue(true),
    updateImageRawData: vi.fn().mockResolvedValue(ImageRawDataUpdateResult.success),
  }
  const bitmap = vi.fn().mockReturnValue({} as HTMLCanvasElement)
  const tiles = vi.fn().mockResolvedValue(Array.from({ length: 4 }, () => new Uint8Array([137, 80, 78, 71])))
  const preview = vi.fn()
  return { bridge, bitmap, tiles, preview, display: new GlassesDisplay(bridge, preview, bitmap, tiles) }
}

const scaleFrame = {
  content: 'SCALE A min pent\nFilled: root   Ring: scale\nplay the scale',
  diagram: { tuningId: 'standard', root: 9, scaleId: 'minor-pent' },
}

describe('bitmap glasses display', () => {
  it('replaces only changed chord tiles and keeps the existing page for exercises', async () => {
    const { bridge, display, tiles, bitmap } = setup()
    await display.render({ content: 'LIBRARY C\nFilled: root\nswipe to browse', diagram: { chordName: 'C' } })
    const original = await tiles.mock.results[0].value as Uint8Array[]
    tiles.mockResolvedValueOnce(original.map((tile, index) => index === 1 ? new Uint8Array([1, 2, 3]) : tile))
    await display.render({ content: 'LIBRARY Am\nFilled: root\nswipe to browse', diagram: { chordName: 'Am' } })
    expect(bridge.updateImageRawData).toHaveBeenCalledTimes(5)
    expect(bridge.updateImageRawData).toHaveBeenLastCalledWith(expect.objectContaining({ containerID: 4 }))
    expect(bridge.rebuildPageContainer).toHaveBeenCalledOnce()

    await display.render({ content: 'EX 0:30 pts 2\nAm\nFilled: root', diagram: { chordName: 'Am' } })
    expect(bitmap).toHaveBeenCalledTimes(2)
    expect(bridge.updateImageRawData).toHaveBeenCalledTimes(5)
    expect(bridge.rebuildPageContainer).toHaveBeenCalledOnce()
  })

  it('creates a valid image page and sends tiles once, keeping live feedback as text', async () => {
    const { bridge, bitmap, display } = setup()
    await display.render(scaleFrame)
    const page = bridge.rebuildPageContainer.mock.calls[0][0]
    expect(validateEvenHubPageContainer(page).valid).toBe(true)
    expect(page.containerTotalNum).toBe(6)
    expect(page.imageObject).toHaveLength(4)
    expect(page.imageObject.map((image: { width: number; height: number }) => [image.width, image.height]))
      .toEqual([[144, 144], [144, 144], [144, 144], [144, 144]])
    expect(bridge.updateImageRawData.mock.calls.map(([image]) => image.containerID)).toEqual([3, 4, 5, 6])
    await display.render({ ...scaleFrame, content: 'SCALE A min pent\nFilled: root   Ring: scale\nA3  in scale' })
    expect(bridge.rebuildPageContainer).toHaveBeenCalledOnce()
    expect(bitmap).toHaveBeenCalledOnce()
    expect(bridge.updateImageRawData).toHaveBeenCalledTimes(4)
    expect(bridge.textContainerUpgrade).toHaveBeenCalledWith(expect.objectContaining({
      containerID: 2, content: 'A3  in scale',
    }))
    expect(bridge.textContainerUpgrade).toHaveBeenCalledOnce()
  })

  it('redraws for tuning changes and restores the text page when leaving scales', async () => {
    const { bridge, preview, tiles, display } = setup()
    await display.render(scaleFrame)
    tiles.mockResolvedValueOnce(Array.from({ length: 4 }, () => new Uint8Array([1, 2, 3])))
    await display.render({ ...scaleFrame, diagram: { ...scaleFrame.diagram, tuningId: 'bass' } })
    expect(bridge.updateImageRawData).toHaveBeenCalledTimes(8)
    await display.render({ content: 'TUNER' })
    expect(bridge.rebuildPageContainer.mock.calls[1][0]).toMatchObject({ containerTotalNum: 1, imageObject: [] })
    expect(preview).toHaveBeenLastCalledWith(null)
    await display.render(scaleFrame)
    expect(bridge.updateImageRawData).toHaveBeenCalledTimes(12)
  })

  it('rebuilds and retries after an image transfer failure', async () => {
    const { bridge, display } = setup()
    bridge.updateImageRawData.mockResolvedValueOnce(ImageRawDataUpdateResult.sendFailed)
    await expect(display.render(scaleFrame)).rejects.toThrow('Fretboard image failed')
    await display.render(scaleFrame)
    expect(bridge.rebuildPageContainer).toHaveBeenCalledTimes(2)
    expect(bridge.updateImageRawData).toHaveBeenCalledTimes(5)
  })

  it('finishes the current transfer before sending the newest requested mode', async () => {
    const { bridge, display } = setup()
    let release!: (value: boolean) => void
    bridge.rebuildPageContainer.mockReturnValueOnce(new Promise<boolean>(resolve => { release = resolve }))
    const rendering = display.render(scaleFrame)
    void display.render({ content: 'CHORDS' })
    void display.render({ content: 'LIBRARY' })
    release(true)
    await rendering
    expect(bridge.rebuildPageContainer.mock.calls[1][0].textObject[0].content).toBe('LIBRARY')
    expect(bridge.rebuildPageContainer).toHaveBeenCalledTimes(2)
  })
})

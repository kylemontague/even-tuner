import {
  type EvenAppBridge, ImageContainerProperty, ImageRawDataUpdate, ImageRawDataUpdateResult,
  RebuildPageContainer, TextContainerProperty, TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk'
import { BOARD_HEIGHT, BOARD_Y, TILE_WIDTH, drawFretboardBitmap, fretboardBitmapTiles, type FretboardDiagram } from './fretboard-bitmap'

export interface DisplayFrame {
  content: string
  diagram?: FretboardDiagram
}

type DisplayBridge = Pick<EvenAppBridge, 'rebuildPageContainer' | 'textContainerUpgrade' | 'updateImageRawData'>

export class GlassesDisplay {
  private layout: 'text' | 'bitmap' | null = 'text'
  private boardKey = ''
  private boardTiles: Uint8Array[] = []
  private text = ''
  private pending: DisplayFrame | null = null
  private running: Promise<void> | null = null

  constructor(
    private bridge: DisplayBridge,
    private preview: (canvas: HTMLCanvasElement | null) => void,
    private bitmap = drawFretboardBitmap,
    private tiles = fretboardBitmapTiles,
  ) {}

  render(frame: DisplayFrame): Promise<void> {
    // Retain the newest frame while BLE is busy, rather than queueing audio frames.
    this.pending = frame
    if (!this.running) this.running = this.drain().finally(() => { this.running = null })
    return this.running
  }

  private async drain(): Promise<void> {
    while (this.pending) {
      const frame = this.pending
      this.pending = null
      try {
        await this.send(frame)
      } catch (error) {
        this.layout = null
        this.boardKey = ''
        this.boardTiles = []
        this.text = ''
        throw error
      }
    }
  }

  private async send(frame: DisplayFrame): Promise<void> {
    const layout = frame.diagram ? 'bitmap' : 'text'
    const changed = layout !== this.layout
    const lines = frame.content.split('\n')
    const heading = lines.slice(0, -1).join('\n')
    const status = lines[lines.length - 1]
    if (changed) {
      const textObject = layout === 'bitmap' ? [
        new TextContainerProperty({ xPosition: 0, yPosition: 0, width: 576, height: 64,
          containerID: 1, containerName: 'tuner', content: heading, isEventCapture: 1, paddingLength: 4 }),
        new TextContainerProperty({ xPosition: 0, yPosition: 224, width: 576, height: 64,
          containerID: 2, containerName: 'board-status', content: status, paddingLength: 4 }),
      ] : [new TextContainerProperty({ xPosition: 0, yPosition: 0, width: 576, height: 288,
        containerID: 1, containerName: 'tuner', content: frame.content, isEventCapture: 1, paddingLength: 4 })]
      const imageObject = frame.diagram ? Array.from({ length: 4 }, (_, index) =>
        new ImageContainerProperty({ xPosition: index * TILE_WIDTH, yPosition: BOARD_Y,
          width: TILE_WIDTH, height: BOARD_HEIGHT, containerID: index + 3, containerName: `board-${index}` })) : []
      if (!await this.bridge.rebuildPageContainer(new RebuildPageContainer({
        containerTotalNum: textObject.length + imageObject.length, textObject, imageObject,
      }))) throw new Error('Could not switch the glasses display')
      this.layout = layout
      this.boardKey = ''
      this.boardTiles = []
      this.text = frame.content
      if (!frame.diagram) this.preview(null)
    }

    if (frame.diagram) {
      const key = JSON.stringify(frame.diagram)
      if (key !== this.boardKey) {
        const canvas = this.bitmap(frame.diagram)
        const tiles = await this.tiles(canvas)
        for (let index = 0; index < tiles.length; index++) {
          const previous = this.boardTiles[index]
          const tile = tiles[index]
          // The SDK replaces whole containers. Preserve unchanged containers on-device.
          if (previous?.length === tile.length && tile.every((byte, offset) => byte === previous[offset])) continue
          const result = await this.bridge.updateImageRawData(new ImageRawDataUpdate({
            containerID: index + 3, containerName: `board-${index}`, imageData: tile,
          }))
          if (!ImageRawDataUpdateResult.isSuccess(result)) throw new Error(`Fretboard image failed: ${result}`)
          this.boardTiles[index] = tile
        }
        this.boardKey = key
        this.preview(canvas)
      }
    }

    if (this.text !== frame.content) {
      const oldLines = this.text.split('\n')
      const updates = frame.diagram ? [
        ...(heading !== oldLines.slice(0, -1).join('\n') ? [{ containerID: 1, containerName: 'tuner', content: heading }] : []),
        ...(status !== oldLines[oldLines.length - 1] ? [{ containerID: 2, containerName: 'board-status', content: status }] : []),
      ] : [{ containerID: 1, containerName: 'tuner', content: frame.content }]
      for (const update of updates) {
        if (!await this.bridge.textContainerUpgrade(new TextContainerUpgrade(update))) {
          throw new Error('Could not update the glasses text')
        }
      }
      this.text = frame.content
    }
  }
}

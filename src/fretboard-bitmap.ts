import { midiFromName, NOTE_NAMES } from './dsp/notes'
import { scaleById, scalePitchClasses } from './dsp/scales'
import { tuningById } from './tunings'
import { CHORD_LIBRARY } from './chords-data'
import { CHORD_SHAPES } from './dsp/chords'

export interface ScaleDiagram {
  tuningId: string
  root: number
  scaleId: string
}

export interface ChordDiagram {
  chordName: string
  /** Detected chords use this tuning; library/exercise grips use standard guitar. */
  tuningId?: string
}

export type FretboardDiagram = ScaleDiagram | ChordDiagram

export const BOARD_WIDTH = 576
export const BOARD_HEIGHT = 144
export const TILE_WIDTH = 144
export const BOARD_Y = 70

export function scaleDiagramRows(diagram: ScaleDiagram) {
  const pcs = scalePitchClasses(diagram.root, scaleById(diagram.scaleId))
  return [...tuningById(diagram.tuningId).strings].reverse().map(string => {
    const midi = midiFromName(string)
    return {
      string,
      notes: Array.from({ length: 13 }, (_, fret) => {
        const pc = (midi + fret) % 12
        return { fret, label: NOTE_NAMES[pc], root: pc === diagram.root, visible: pcs.includes(pc) }
      }),
    }
  })
}

// Draw at native lens resolution so the phone preview and transmitted tiles match.
export function chordDiagramRows(name: string) {
  const chord = CHORD_LIBRARY.find(chord => chord.name === name)
  if (!chord) throw new Error(`Unknown chord: ${name}`)
  const rootName = /^[A-G]#?/.exec(name)![0]
  const root = NOTE_NAMES.indexOf(rootName as (typeof NOTE_NAMES)[number])
  return [...tuningById('standard').strings].reverse().map((string, index) => {
    const fret = chord.frets[5 - index]
    return {
      string,
      muted: fret === 'x',
      notes: Array.from({ length: 6 }, (_, position) => {
        const pc = (midiFromName(string) + position) % 12
        return { fret: position, label: NOTE_NAMES[pc], root: pc === root, visible: fret === position }
      }),
    }
  })
}

export function chordUsesShape(diagram: ChordDiagram): boolean {
  return (!diagram.tuningId || diagram.tuningId === 'standard') && CHORD_LIBRARY.some(chord => chord.name === diagram.chordName)
}

// For chords without a built-in grip, show all chord tones, as in the scale view.
// This supports every recognition template and every instrument/alternate tuning.
export function detectedChordRows(diagram: ChordDiagram) {
  if (chordUsesShape(diagram)) return chordDiagramRows(diagram.chordName)
  const match = /^([A-G]#?)(.*)$/.exec(diagram.chordName)
  const shape = match && CHORD_SHAPES.find(shape => shape.suffix === match[2])
  if (!match || !shape) throw new Error(`Unknown chord: ${diagram.chordName}`)
  const root = NOTE_NAMES.indexOf(match[1] as (typeof NOTE_NAMES)[number])
  const pcs = shape.intervals.map(interval => (root + interval) % 12)
  return [...tuningById(diagram.tuningId ?? 'standard').strings].reverse().map(string => ({
    string,
    muted: false,
    notes: Array.from({ length: 13 }, (_, fret) => {
      const pc = (midiFromName(string) + fret) % 12
      return { fret, label: NOTE_NAMES[pc], root: pc === root, visible: pcs.includes(pc) }
    }),
  }))
}

export function drawFretboardBitmap(diagram: FretboardDiagram): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = BOARD_WIDTH
  canvas.height = BOARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not create the fretboard bitmap')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const chord = 'chordName' in diagram
  const rows = chord ? detectedChordRows(diagram) : scaleDiagramRows(diagram)
  const maxFret = rows[0].notes.length - 1
  const openX = 47
  const nutX = 64
  const fretWidth = 492 / maxFret
  const top = 26
  const bottom = 134
  const noteX = (fret: number) => fret === 0 ? openX : nutX + (fret - 0.5) * fretWidth

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '14px sans-serif'
  ctx.fillStyle = '#ddd'
  for (let fret = 0; fret <= maxFret; fret++) ctx.fillText(String(fret), noteX(fret), 8)

  ctx.strokeStyle = '#777'
  ctx.lineWidth = 1
  for (let fret = 0; fret <= maxFret; fret++) {
    const x = nutX + fret * fretWidth + 0.5
    ctx.beginPath()
    ctx.moveTo(x, top - 9)
    ctx.lineTo(x, bottom + 9)
    ctx.stroke()
  }
  ctx.fillStyle = '#fff'
  ctx.fillRect(nutX - 1, top - 9, 3, bottom - top + 18)

  rows.forEach((row, index) => {
    const y = top + index * (bottom - top) / (rows.length - 1)
    ctx.strokeStyle = '#999'
    ctx.beginPath()
    ctx.moveTo(nutX, y + 0.5)
    ctx.lineTo(nutX + maxFret * fretWidth, y + 0.5)
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 15px sans-serif'
    // Octaves distinguish the two E strings and support alternate tunings.
    ctx.fillText(row.string, 17, y)
    if ('muted' in row && row.muted) ctx.fillText('x', openX, y)
    row.notes.forEach(note => {
      if (!note.visible) return
      const x = noteX(note.fret)
      ctx.beginPath()
      ctx.arc(x, y, 9, 0, Math.PI * 2)
      ctx.fillStyle = note.root ? '#fff' : '#000'
      ctx.fill()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.fillStyle = note.root ? '#000' : '#fff'
      ctx.font = 'bold 11px sans-serif'
      ctx.fillText(note.label, x, y)
    })
  })
  return canvas
}

export async function fretboardBitmapTiles(canvas: HTMLCanvasElement): Promise<Uint8Array[]> {
  const tiles: Uint8Array[] = []
  // Four 144×144 PNGs stay within the image container limits. Send serially.
  for (let index = 0; index < 4; index++) {
    const tile = document.createElement('canvas')
    tile.width = TILE_WIDTH
    tile.height = BOARD_HEIGHT
    const ctx = tile.getContext('2d')
    if (!ctx) throw new Error('Could not create a scale image tile')
    ctx.drawImage(canvas, index * TILE_WIDTH, 0, TILE_WIDTH, BOARD_HEIGHT, 0, 0, TILE_WIDTH, BOARD_HEIGHT)
    const blob = await new Promise<Blob>((resolve, reject) => {
      tile.toBlob(value => value ? resolve(value) : reject(new Error('Could not encode the scale bitmap')), 'image/png')
    })
    tiles.push(new Uint8Array(await blob.arrayBuffer()))
  }
  return tiles
}

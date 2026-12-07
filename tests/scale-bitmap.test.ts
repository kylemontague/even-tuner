import { describe, expect, it } from 'vitest'
import { chordDiagramRows, detectedChordRows, scaleDiagramRows } from '../src/fretboard-bitmap'
import { CHORD_SHAPES } from '../src/dsp/chords'
import { NOTE_NAMES, midiFromName } from '../src/dsp/notes'

describe('scale bitmap notes', () => {
  it('keeps standard guitar strings high to low and places A minor pentatonic roots correctly', () => {
    const rows = scaleDiagramRows({ tuningId: 'standard', root: 9, scaleId: 'minor-pent' })
    expect(rows.map(row => row.string)).toEqual(['E4', 'B3', 'G3', 'D3', 'A2', 'E2'])
    expect(rows[0].notes.filter(note => note.visible).map(note => note.fret)).toEqual([0, 3, 5, 8, 10, 12])
    expect(rows[0].notes.filter(note => note.root).map(note => note.fret)).toEqual([5])
    expect(rows[4].notes[0]).toMatchObject({ label: 'A', root: true, visible: true })
    expect(rows[0].notes[1].visible).toBe(false)
  })

  it('uses the active tuning and supports four-string instruments', () => {
    const drop = scaleDiagramRows({ tuningId: 'drop-d', root: 2, scaleId: 'major' })
    expect(drop[5].notes[0]).toMatchObject({ label: 'D', root: true, visible: true })
    const bass = scaleDiagramRows({ tuningId: 'bass', root: 0, scaleId: 'major' })
    expect(bass.map(row => row.string)).toEqual(['G2', 'D2', 'A1', 'E1'])
    expect(bass[3].notes[1].visible).toBe(true)
    expect(bass[3].notes[2].visible).toBe(false)
  })
})

describe('chord bitmap notes', () => {
  it('supports all detected chord types and roots in an alternate tuning', () => {
    for (const [root, name] of NOTE_NAMES.entries()) {
      for (const shape of CHORD_SHAPES) {
        const rows = detectedChordRows({ chordName: name + shape.suffix, tuningId: 'drop-d' })
        expect(rows).toHaveLength(6)
        for (const row of rows) {
          expect(row.notes).toHaveLength(13)
          expect(row.notes.some(note => note.root && note.visible)).toBe(true)
          for (const note of row.notes) {
            expect(note.visible).toBe(shape.intervals.includes((midiFromName(row.string) + note.fret - root + 120) % 12))
          }
        }
      }
    }
  })

  it('uses standard grips for familiar guitar chords and chord tones for bass', () => {
    expect(detectedChordRows({ chordName: 'Am', tuningId: 'standard' })[0].notes).toHaveLength(6)
    const bass = detectedChordRows({ chordName: 'Am', tuningId: 'bass' })
    expect(bass).toHaveLength(4)
    expect(bass[0].notes).toHaveLength(13)
  })

  it('shows C fingering high to low with muted low E and the correct roots', () => {
    const rows = chordDiagramRows('C')
    expect(rows.map(row => row.string)).toEqual(['E4', 'B3', 'G3', 'D3', 'A2', 'E2'])
    expect(rows.map(row => row.muted)).toEqual([false, false, false, false, false, true])
    expect(rows.map(row => row.notes.filter(note => note.visible).map(note => note.fret)))
      .toEqual([[0], [1], [0], [2], [3], []])
    expect(rows[1].notes[1]).toMatchObject({ label: 'C', root: true, visible: true })
    expect(rows[3].notes[2]).toMatchObject({ label: 'E', root: false, visible: true })
  })

  it('shows all six fretted strings for the F barre shape', () => {
    expect(chordDiagramRows('F').map(row => row.notes.find(note => note.visible)?.fret))
      .toEqual([1, 1, 2, 3, 3, 1])
  })
})

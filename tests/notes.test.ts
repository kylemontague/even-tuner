import { describe, expect, it } from 'vitest'
import {
  centsBetween,
  freqToMidiFloat,
  freqToNearestNote,
  midiFromName,
  midiToFreq,
  noteLabel,
} from '../src/dsp/notes'

describe('notes', () => {
  it('round-trips midi to frequency', () => {
    for (let midi = 21; midi <= 108; midi++) {
      const freq = midiToFreq(midi)
      expect(freqToMidiFloat(freq)).toBeCloseTo(midi, 9)
    }
  })

  it('classifies A4 = 440 Hz exactly', () => {
    const note = freqToNearestNote(440)
    expect(note.name).toBe('A')
    expect(note.octave).toBe(4)
    expect(note.cents).toBe(0)
    expect(noteLabel(note)).toBe('A4')
  })

  it('names sharps like G#2', () => {
    const note = freqToNearestNote(midiToFreq(midiFromName('G#2')))
    expect(noteLabel(note)).toBe('G#2')
  })

  it('computes cents deviation flat and sharp', () => {
    expect(centsBetween(435, 440)).toBe(-20)
    expect(centsBetween(445, 440)).toBe(20)
    expect(freqToNearestNote(435).cents).toBe(-20)
    expect(freqToNearestNote(445).cents).toBe(20)
  })

  it('parses note names to midi numbers', () => {
    expect(midiFromName('A4')).toBe(69)
    expect(midiFromName('E2')).toBe(40)
    expect(midiFromName('C7')).toBe(96)
    expect(midiFromName('G#2')).toBe(44)
    expect(midiFromName('bb3')).toBe(58)
  })

  it('rejects invalid note names', () => {
    expect(() => midiFromName('H4')).toThrow()
    expect(() => midiFromName('guitar')).toThrow()
  })
})

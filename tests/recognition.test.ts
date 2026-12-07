import { describe, expect, it } from 'vitest'
import { RecognitionFilter } from '../src/recognition'
import type { AnalysisFrame } from '../src/audio/pipeline'
import { midiToFreq } from '../src/dsp/notes'
import { AppState } from '../src/state'
import { renderTunerScreen, renderChordScreen, screenDiagram } from '../src/screens'
import { ExerciseGame } from '../src/exercise'

function frame(overrides: Partial<AnalysisFrame> = {}): AnalysisFrame {
  return { rms: 0.1, pitch: 220, pitchProbability: 0.99, chroma: null,
    chords: [{ name: 'Am', root: 9, score: 0.96 }, { name: 'C', root: 0, score: 0.8 }], ...overrides }
}
const otherChord = frame({ chords: [{ name: 'E', root: 4, score: 0.97 }, { name: 'Am', root: 9, score: 0.6 }] })
const silence = frame({ rms: 0, pitch: 0, pitchProbability: 0, chords: [] })
function acquire(filter: RecognitionFilter) {
  for (const now of [0, 128, 256, 384]) filter.update(frame(), now)
}

describe('recognition display persistence', () => {
  it('waits for agreement on an initial note/chord and ignores one-frame octave and chord errors', () => {
    const filter = new RecognitionFilter()
    expect(filter.update(frame(), 0)).toMatchObject({ pitch: 0, chords: [] })
    acquire(filter)
    const transient = filter.update({ ...otherChord, pitch: 440 }, 512)
    expect(transient.pitch).toBeCloseTo(220)
    expect(transient.pitchMidi).toBe(57)
    expect(filter.update(frame(), 640).chords[0].name).toBe('Am')
  })

  it('accepts a sustained new pluck and a sustained new strum', () => {
    const filter = new RecognitionFilter()
    acquire(filter)
    const next = { ...otherChord, pitch: midiToFreq(64) }
    filter.update(next, 512)
    expect(filter.update(next, 640).pitchMidi).toBe(57)
    expect(filter.update(next, 768).pitchMidi).toBe(64)
    expect(filter.update(next, 896).chords[0].name).toBe('Am')
    expect(filter.update(next, 1024).chords[0].name).toBe('E')
  })

  it('smooths cents jitter while retaining note identity near a semitone boundary', () => {
    const filter = new RecognitionFilter()
    acquire(filter)
    let result = frame()
    for (const [index, cents] of [-8, 9, -7, 6, -4, 7].entries()) {
      result = filter.update(frame({ pitch: 220 * 2 ** (cents / 1200) }), 512 + index * 128)
      expect(Math.abs(1200 * Math.log2(result.pitch / 220))).toBeLessThan(5)
      expect(result.pitchMidi).toBe(57)
    }
    for (let index = 0; index < 12; index++) {
      result = filter.update(frame({ pitch: 220 * 2 ** (54 / 1200) }), 1408 + index * 128)
    }
    expect(result.pitchMidi).toBe(57)
    const text = renderTunerScreen(new AppState(), result)
    expect(text).toContain('A3')
    expect(text).not.toContain('A#3')
  })

  it('bridges short dropouts then clears silence instead of retaining a stale result forever', () => {
    const filter = new RecognitionFilter()
    acquire(filter)
    expect(filter.update(silence, 768).pitch).toBeCloseTo(220)
    expect(filter.update(silence, 1100).pitch).toBe(0)
    expect(filter.update(silence, 1100).chords[0].name).toBe('Am')
    expect(filter.update(silence, 1600).chords).toEqual([])
  })

  it('holds through ambiguous chord rankings and fading harmonics, then permits a quieter new chord', () => {
    const filter = new RecognitionFilter()
    acquire(filter)
    const ambiguous = frame({ chords: [{ name: 'C', root: 0, score: 0.95 }, { name: 'Am', root: 9, score: 0.92 }] })
    for (const now of [512, 640, 768, 896]) expect(filter.update(ambiguous, now).chords[0].name).toBe('Am')
    const quiet = { ...otherChord, rms: 0.02 }
    for (const now of [1024, 1152, 1280, 1408, 1536]) expect(filter.update(quiet, now).chords[0].name).toBe('Am')
    let result = frame()
    for (let now = 1664; now <= 2560; now += 128) result = filter.update(quiet, now)
    expect(result.chords[0].name).toBe('E')
  })

  it('rejects weak/conflicting guesses and resets cleanly for a different audio source', () => {
    const filter = new RecognitionFilter()
    for (let i = 0; i < 12; i++) {
      const result = filter.update(frame({ pitchProbability: 0.2,
        chords: [{ name: i % 2 ? 'C' : 'Am', root: 0, score: 0.9 }] }), i * 128)
      expect(result).toMatchObject({ pitch: 0, chords: [] })
    }
    filter.reset()
    acquire(filter)
    filter.reset()
    expect(filter.update(silence, 1000)).toMatchObject({ pitch: 0, chords: [] })
  })

  it('leaves original analysis and chroma untouched for scoring', () => {
    const filter = new RecognitionFilter()
    const raw = frame({ chroma: new Float64Array(12) })
    const displayed = filter.update(raw, 0)
    expect(displayed.chroma).toBe(raw.chroma)
    expect(raw.pitch).toBe(220)
    expect(raw.chords[0].name).toBe('Am')
    expect(displayed.chords).toEqual([])
  })
})

describe('detected chord screens', () => {
  it('shows the held chord on a fretboard in the active tuning and removes it after silence', () => {
    const state = new AppState()
    state.mode = 'chords'
    state.tuningId = 'bass'
    const exercise = new ExerciseGame().snapshot(0)
    expect(screenDiagram(state, exercise, frame())).toEqual({ chordName: 'Am', tuningId: 'bass' })
    expect(renderChordScreen(state, frame())).toContain('Chord tones')
    expect(screenDiagram(state, exercise, silence)).toBeUndefined()
    expect(renderChordScreen(state, silence)).toContain('strum and let it ring')
  })
})

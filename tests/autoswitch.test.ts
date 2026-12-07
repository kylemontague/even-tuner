import { describe, expect, it } from 'vitest'
import { AutoSwitch, AUTO_SWITCH_DEFAULTS } from '../src/autoswitch'
import type { AnalysisFrame } from '../src/audio/pipeline'

function frame(overrides: Partial<AnalysisFrame> = {}): AnalysisFrame {
  return {
    rms: 0.1,
    pitch: 0,
    pitchProbability: 0,
    chroma: null,
    chords: [],
    ...overrides,
  }
}

describe('AutoSwitch', () => {
  it('switches to chords after a sustained confident match', () => {
    const s = new AutoSwitch()
    const f = frame({ chords: [{ name: 'Am', score: 0.9, root: 9 }] })
    for (let i = 0; i < AUTO_SWITCH_DEFAULTS.chordFrames - 1; i++) {
      expect(s.update(f, 'tuner')).toBe('none')
    }
    expect(s.update(f, 'tuner')).toBe('to-chords')
  })

  it('ignores power chords while tuning single strings', () => {
    const s = new AutoSwitch()
    const f = frame({ chords: [{ name: 'E5', score: 0.95, root: 4 }] })
    for (let i = 0; i < AUTO_SWITCH_DEFAULTS.chordFrames + 2; i++) {
      expect(s.update(f, 'tuner')).toBe('none')
    }
  })

  it('requires the signal to be audible', () => {
    const s = new AutoSwitch()
    const f = frame({ rms: 0.001, chords: [{ name: 'Am', score: 0.9, root: 9 }] })
    for (let i = 0; i < AUTO_SWITCH_DEFAULTS.chordFrames + 2; i++) {
      expect(s.update(f, 'tuner')).toBe('none')
    }
  })

  it('returns to tuner on a stable single note in chords mode', () => {
    const s = new AutoSwitch()
    const f = frame({ pitch: 110, pitchProbability: 0.8, chords: [{ name: 'C', score: 0.5, root: 0 }] })
    for (let i = 0; i < AUTO_SWITCH_DEFAULTS.pitchFrames - 1; i++) {
      expect(s.update(f, 'chords')).toBe('none')
    }
    expect(s.update(f, 'chords')).toBe('to-tuner')
  })

  it('does nothing in other modes and resets on mode change', () => {
    const s = new AutoSwitch()
    const f = frame({ chords: [{ name: 'Am', score: 0.9, root: 9 }] })
    for (let i = 0; i < AUTO_SWITCH_DEFAULTS.chordFrames; i++) s.update(f, 'tuner')
    expect(s.update(f, 'exercise')).toBe('none')
    expect(s.update(f, 'tuner')).toBe('none')
  })
})

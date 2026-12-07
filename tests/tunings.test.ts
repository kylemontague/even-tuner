import { describe, expect, it } from 'vitest'
import { TUNINGS, tuningById } from '../src/tunings'
import { PROFILES, profileById } from '../src/profiles'
import { midiFromName, midiToFreq } from '../src/dsp/notes'

describe('tunings', () => {
  it('has unique ids and parseable string names', () => {
    const ids = TUNINGS.map(t => t.id)
    expect(new Set(ids).size).toBe(TUNINGS.length)
    for (const tuning of TUNINGS) {
      expect(tuning.strings.length).toBeGreaterThan(0)
      for (const s of tuning.strings) expect(() => midiFromName(s)).not.toThrow()
    }
  })

  it('falls back to standard tuning for unknown ids', () => {
    expect(tuningById('nope').id).toBe('standard')
  })

  it('covers the advertised presets', () => {
    expect(tuningById('drop-d').strings[0]).toBe('D2')
    expect(tuningById('bass').strings).toHaveLength(4)
    expect(tuningById('ukulele').strings).toEqual(['G4', 'C4', 'E4', 'A4'])
  })

  it('low bass E is audible above the bass profile minimum', () => {
    expect(midiToFreq(midiFromName('E1'))).toBeGreaterThan(profileById('bass').minFreq)
  })
})

describe('profiles', () => {
  it('defaults to guitar for unknown ids', () => {
    expect(profileById('nope').id).toBe('guitar')
  })

  it('sets a narrower range for bass than guitar', () => {
    const bass = profileById('bass')
    const guitar = profileById('guitar')
    expect(bass.minFreq).toBeLessThan(guitar.minFreq)
    expect(bass.maxFreq).toBeLessThan(guitar.maxFreq)
  })

  it('profile tunings resolve', () => {
    for (const p of PROFILES) expect(() => tuningById(p.tuningId)).not.toThrow()
  })
})

import { describe, expect, it } from 'vitest'
import { SCALES, scaleById, scalePitchClasses, inScale } from '../src/dsp/scales'

describe('scales', () => {
  it('builds A minor pentatonic', () => {
    expect(scalePitchClasses(9, scaleById('minor-pent'))).toEqual([9, 0, 2, 4, 7])
  })

  it('major scale has seven notes', () => {
    expect(scalePitchClasses(0, scaleById('major'))).toHaveLength(7)
  })

  it('membership test normalises pitch classes', () => {
    const pcs = scalePitchClasses(9, scaleById('minor-pent'))
    expect(inScale(21, pcs)).toBe(true)
    expect(inScale(-3, pcs)).toBe(true)
    expect(inScale(1, pcs)).toBe(false)
  })

  it('unknown scale ids fall back to major', () => {
    expect(scaleById('nope').id).toBe('major')
  })

  it('blues scale adds the flat five', () => {
    expect(scaleById('blues').steps).toContain(6)
    expect(SCALES.length).toBeGreaterThanOrEqual(5)
  })
})

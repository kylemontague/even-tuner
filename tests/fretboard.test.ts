import { describe, expect, it } from 'vitest'
import { renderFretboard } from '../src/fretboard'
import { scalePitchClasses, scaleById } from '../src/dsp/scales'
import { tuningById } from '../src/tunings'

const STANDARD = tuningById('standard').strings

describe('renderFretboard', () => {
  it('renders one row per string, high string first', () => {
    const rows = renderFretboard(STANDARD, 9, [9, 0, 2, 5, 7])
    expect(rows).toHaveLength(6)
    expect(rows[0].startsWith('E |')).toBe(true)
    expect(rows[rows.length - 1].startsWith('E |')).toBe(true)
  })

  it('marks the root with O and scale notes with o', () => {
    const pcs = scalePitchClasses(9, scaleById('minor-pent'))
    const rows = renderFretboard(STANDARD, 9, pcs)
    const lowE = rows[rows.length - 1]
    const cells = lowE.split('|').slice(1)
    expect(cells[0]).toBe('o')
    expect(cells[5]).toBe('O')
    expect(cells[1]).toBe('-')
  })

  it('rows share a consistent width', () => {
    const rows = renderFretboard(STANDARD, 0, [0, 4, 7, 5])
    expect(new Set(rows.map(r => r.length)).size).toBe(1)
  })

  it('works for four-string tunings', () => {
    const rows = renderFretboard(tuningById('bass').strings, 7, [7, 0, 2, 5])
    expect(rows).toHaveLength(4)
    expect(rows[0].startsWith('G |')).toBe(true)
  })
})

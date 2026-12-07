import { describe, expect, it } from 'vitest'
import { GuidedTuner } from '../src/tuner'

describe('GuidedTuner', () => {
  it('advances after holding the target in tune', () => {
    const t = new GuidedTuner()
    t.configure(['E2', 'A2', 'D3'])
    for (let i = 0; i < 7; i++) expect(t.update(2, 0)).toBe('stay')
    expect(t.update(2, 0)).toBe('advance')
    expect(t.isDone(0)).toBe(true)
    expect(t.nextPending(0)).toBe(1)
  })

  it('resets the hold when cents drift out of tolerance', () => {
    const t = new GuidedTuner()
    t.configure(['E2', 'A2'])
    for (let i = 0; i < 5; i++) t.update(3, 0)
    expect(t.update(30, 0)).toBe('stay')
    for (let i = 0; i < 7; i++) expect(t.update(3, 0)).toBe('stay')
    expect(t.update(3, 0)).toBe('advance')
  })

  it('reports complete when every string is done', () => {
    const t = new GuidedTuner()
    t.configure(['E2', 'A2'])
    for (let i = 0; i < 8; i++) t.update(0, 0)
    for (let i = 0; i < 7; i++) t.update(0, 1)
    expect(t.update(0, 1)).toBe('complete')
    expect(t.progress()).toEqual({ done: 2, total: 2, allDone: true })
  })

  it('ignores updates while on AUTO or a done string', () => {
    const t = new GuidedTuner()
    t.configure(['E2'])
    expect(t.update(0, -1)).toBe('stay')
    t.mark(0)
    expect(t.update(0, 0)).toBe('stay')
  })

  it('reset clears progress', () => {
    const t = new GuidedTuner()
    t.configure(['E2', 'A2'])
    t.mark(0)
    t.mark(1)
    t.reset()
    expect(t.progress().done).toBe(0)
    expect(t.nextPending(0)).toBe(1)
  })
})

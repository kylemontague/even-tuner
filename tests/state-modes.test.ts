import { describe, expect, it } from 'vitest'
import { AppState, AUTO_STRING } from '../src/state'
import { CHORD_LIBRARY } from '../src/chords-data'

describe('AppState modes', () => {
  it('cycles through all six modes on tap', () => {
    const s = new AppState()
    const visited: string[] = []
    for (let i = 0; i < 6; i++) {
      visited.push(s.mode)
      s.tap()
    }
    expect(visited).toEqual(['tuner', 'chords', 'library', 'exercise', 'scales', 'metronome'])
    expect(s.mode).toBe('tuner')
  })

  it('setMode ignores unknown modes', () => {
    const s = new AppState()
    s.setMode('library' as never)
    expect(s.mode).toBe('library')
    s.setMode('bogus' as never)
    expect(s.mode).toBe('library')
  })

  it('swipes wrap through AUTO and all strings', () => {
    const s = new AppState()
    expect(s.targetLabel).toBe('AUTO')
    s.swipe(1)
    expect(s.targetLabel).toBe('E2')
    s.swipe(-1)
    expect(s.targetLabel).toBe('AUTO')
    s.swipe(-1)
    expect(s.targetLabel).toBe('E4')
    s.swipe(1)
    expect(s.targetLabel).toBe('AUTO')
  })

  it('targetLabel follows the selected tuning', () => {
    const s = new AppState()
    s.tuningId = 'bass'
    s.stringIndex = AUTO_STRING
    s.swipe(1)
    expect(s.targetLabel).toBe('E1')
    s.swipe(1)
    s.swipe(1)
    s.swipe(1)
    s.swipe(1)
    expect(s.targetLabel).toBe('AUTO')
  })

  it('library swipes cycle chords', () => {
    const s = new AppState()
    s.setMode('library')
    expect(s.libraryIndex).toBe(0)
    s.swipe(-1)
    expect(s.libraryIndex).toBe(CHORD_LIBRARY.length - 1)
    s.swipe(1)
    expect(s.libraryIndex).toBe(0)
    s.swipe(1)
    expect(s.libraryIndex).toBe(1)
  })

  it('swipe does nothing outside tuner and library', () => {
    const s = new AppState()
    s.setMode('scales')
    s.swipe(1)
    expect(s.libraryIndex).toBe(0)
  })
})

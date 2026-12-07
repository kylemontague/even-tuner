import { describe, expect, it } from 'vitest'
import { ExerciseGame, MISS_FRAMES } from '../src/exercise'
import { renderExerciseScreen } from '../src/screens'
import { CHORD_SHAPES } from '../src/dsp/chords'
import { NOTE_NAMES } from '../src/dsp/notes'

function parseChord(name: string): { root: number; intervals: number[] } {
  const m = /^([A-G]#?)(.*)$/.exec(name)
  if (!m) throw new Error(`bad chord name: ${name}`)
  const root = NOTE_NAMES.indexOf(m[1] as (typeof NOTE_NAMES)[number])
  const shape = CHORD_SHAPES.find(s => s.suffix === m[2])
  if (!shape) throw new Error(`no shape for ${name}`)
  return { root, intervals: shape.intervals }
}

function templateChroma(name: string): Float64Array {
  const { root, intervals } = parseChord(name)
  const chroma = new Float64Array(12)
  for (const interval of intervals) chroma[(root + interval) % 12] = 1
  for (let i = 0; i < 12; i++) chroma[i] /= intervals.length
  return chroma
}

function makeGame(): ExerciseGame {
  const game = new ExerciseGame(() => 0)
  game.configure({ durationSec: 60, chords: ['C'], showDiagram: false })
  game.start(0)
  return game
}

describe('exercise streaks and misses', () => {
  it('tracks streak and best streak on consecutive hits', () => {
    const game = makeGame()
    const chroma = templateChroma('C')
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 2; i++) game.onFrame({ chroma })
      for (let i = 0; i < 3; i++) game.onFrame({ chroma: new Float64Array(12) })
    }
    const snap = game.snapshot(0)
    expect(snap.score).toBe(3)
    expect(snap.streak).toBe(3)
    expect(snap.bestStreak).toBe(3)
  })

  it('counts a miss and breaks the streak after a timeout', () => {
    const game = makeGame()
    const chroma = templateChroma('C')
    for (let i = 0; i < 2; i++) game.onFrame({ chroma })
    for (let i = 0; i < 3; i++) game.onFrame({ chroma: new Float64Array(12) })
    for (let i = 0; i < MISS_FRAMES; i++) game.onFrame({ chroma: new Float64Array(12) })
    const snap = game.snapshot(0)
    expect(snap.attempts).toBe(2)
    expect(snap.streak).toBe(0)
    expect(snap.bestStreak).toBe(1)
    expect(snap.target).toBe('C')
  })

  it('reports the best score passed from storage', () => {
    const game = makeGame()
    expect(game.snapshot(0).best).toBeNull()
    game.setBest(21)
    expect(game.snapshot(0).best).toBe(21)
    game.stop()
    expect(game.snapshot(0).best).toBe(21)
  })

  it('renders accuracy, streaks and best on the done screen', () => {
    const game = makeGame()
    game.setBest(9)
    const chroma = templateChroma('C')
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 2; i++) game.onFrame({ chroma })
      for (let i = 0; i < 3; i++) game.onFrame({ chroma: new Float64Array(12) })
    }
    game.stop()
    const text = renderExerciseScreen(game.snapshot(0))
    expect(text).toContain('pts 2/2')
    expect(text).toContain('100%')
    expect(text).toContain('streak 2')
    expect(text).toContain('top 2')
    expect(text).toContain('best 9')
  })

  it('renders the best line on the idle screen', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 30, chords: ['C'], showDiagram: false })
    game.setBest(7)
    const text = renderExerciseScreen(game.snapshot(0))
    expect(text).toContain('best 7')
  })
})

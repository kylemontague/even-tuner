import { describe, expect, it } from 'vitest'
import { ExerciseGame, HOLD_FRAMES, COOLDOWN_FRAMES } from '../src/exercise'
import { renderExerciseScreen, screenDiagram } from '../src/screens'
import { AppState } from '../src/state'
import { CHORD_LIBRARY, chordDiagram } from '../src/chords-data'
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
  for (const interval of intervals) {
    chroma[(root + interval) % 12] = 1
  }
  const total = intervals.length
  for (let i = 0; i < 12; i++) chroma[i] /= total
  return chroma
}

function deterministicRng(sequence: number[]): () => number {
  let i = 0
  return () => sequence[i++ % sequence.length]
}

describe('ExerciseGame', () => {
  it('starts with a target from the configured pool', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 30, chords: ['Em', 'Am', 'C'], showDiagram: false })
    game.start(0)
    const snap = game.snapshot(0)
    expect(snap.running).toBe(true)
    expect(['Em', 'Am', 'C']).toContain(snap.target)
  })

  it('scores a point after holding the target chord and moves on', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 60, chords: ['Em', 'Am', 'C'], showDiagram: false })
    game.start(0)
    const first = game.snapshot(0).target!

    for (let i = 0; i < HOLD_FRAMES; i++) game.onFrame({ chroma: templateChroma(first) })

    const snap = game.snapshot(0)
    expect(snap.score).toBe(1)
    expect(snap.attempts).toBe(1)
    expect(snap.target).not.toBe(first)
  })

  it('does not score for non-matching chords', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 60, chords: ['Em', 'Am'], showDiagram: false })
    game.start(0)
    const target = game.snapshot(0).target!
    const other = target === 'Em' ? 'Am' : 'Em'

    for (let i = 0; i < 10; i++) game.onFrame({ chroma: templateChroma(other) })

    expect(game.snapshot(0).score).toBe(0)
  })

  it('requires silence-free confirmation: cooldown delays the next point', () => {
    const game = new ExerciseGame(deterministicRng([0, 0.999, 0, 0.999]))
    game.configure({ durationSec: 60, chords: ['Em', 'Am', 'C'], showDiagram: false })
    game.start(0)
    const first = game.snapshot(0).target!

    for (let i = 0; i < HOLD_FRAMES; i++) game.onFrame({ chroma: templateChroma(first) })
    const second = game.snapshot(0).target!

    for (let i = 0; i < COOLDOWN_FRAMES + HOLD_FRAMES - 1; i++) {
      game.onFrame({ chroma: templateChroma(second) })
    }
    expect(game.snapshot(0).score).toBe(1)

    game.onFrame({ chroma: templateChroma(second) })
    expect(game.snapshot(0).score).toBe(2)
  })

  it('ends when the timer expires', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 10, chords: ['Em', 'Am'], showDiagram: false })
    game.start(0)
    game.tick(9999)
    expect(game.snapshot(0).running).toBe(true)
    game.tick(10000)
    const snap = game.snapshot(20000)
    expect(snap.running).toBe(false)
    expect(snap.finished).toBe(true)
    expect(snap.remainingSec).toBe(0)
  })

  it('stop() finishes the round', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 60, chords: ['Em', 'Am'], showDiagram: false })
    game.start(0)
    game.stop()
    const snap = game.snapshot(0)
    expect(snap.running).toBe(false)
    expect(snap.finished).toBe(true)
    expect(snap.target).toBeNull()
  })

  it('ignores reconfiguration while running', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 60, chords: ['Em', 'Am'], showDiagram: false })
    game.start(0)
    game.configure({ durationSec: 5, chords: ['C'], showDiagram: true })
    expect(game.snapshot(0).config.chords).toEqual(['Em', 'Am'])
  })

  it('supports a single-chord pool', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 60, chords: ['Em'], showDiagram: false })
    game.start(0)
    expect(game.snapshot(0).target).toBe('Em')
    for (let i = 0; i < HOLD_FRAMES; i++) game.onFrame({ chroma: templateChroma('Em') })
    expect(game.snapshot(0).score).toBe(1)
    expect(game.snapshot(0).target).toBe('Em')
  })

  it('never repeats the same chord when the pool has alternatives', () => {
    const game = new ExerciseGame(() => 0.5)
    game.configure({
      durationSec: 60,
      chords: ['Em', 'Am', 'C', 'G', 'D', 'A', 'E', 'Dm'],
      showDiagram: false,
    })
    game.start(0)
    let previous = game.snapshot(0).target
    for (let i = 0; i < 20; i++) {
      for (let h = 0; h < COOLDOWN_FRAMES + HOLD_FRAMES; h++) {
        game.onFrame({ chroma: templateChroma(previous!) })
      }
      const snap = game.snapshot(0)
      expect(snap.target).not.toBe(previous)
      previous = snap.target
    }
  })
})

describe('exercise screen', () => {
  it('renders the idle prompt', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 30, chords: ['Em', 'Am'], showDiagram: false })
    const text = renderExerciseScreen(game.snapshot(0))
    expect(text).toContain('EXERCISE')
    expect(text).toContain('swipe up to start')
  })

  it('shows the diagram only when enabled', () => {
    const game = new ExerciseGame(() => 0)
    game.configure({ durationSec: 60, chords: ['C'], showDiagram: true })
    game.start(0)
    const withDiagram = renderExerciseScreen(game.snapshot(0))
    expect(withDiagram).toContain('C')
    const state = new AppState()
    state.mode = 'exercise'
    expect(screenDiagram(state, game.snapshot(0))).toEqual({ chordName: 'C' })
    expect(withDiagram).not.toContain('e 0----')

    game.stop()
    expect(screenDiagram(state, game.snapshot(0))).toBeUndefined()
    game.configure({ durationSec: 60, chords: ['C'], showDiagram: false })
    game.start(0)
    const without = renderExerciseScreen(game.snapshot(0))
    expect(without).not.toContain('e 0----')
    expect(screenDiagram(state, game.snapshot(0))).toBeUndefined()
  })
})

describe('chord library', () => {
  it('every library chord has a matching recognition template and a diagram', () => {
    for (const chord of CHORD_LIBRARY) {
      expect(() => templateChroma(chord.name)).not.toThrow()
      expect(chordDiagram(chord.name)).not.toBeNull()
      expect(chordDiagram(chord.name)).toHaveLength(6)
    }
  })

  it('renders the C diagram with muted low E and fret 3 on A', () => {
    const lines = chordDiagram('C')!
    expect(lines).toEqual([
      'e 0----',
      'B 1----',
      'G 0----',
      'D -2---',
      'A --3--',
      'E x----',
    ])
  })
})

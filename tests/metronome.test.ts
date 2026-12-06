import { describe, expect, it } from 'vitest'
import {
  MetronomeEngine,
  MAX_BPM,
  MIN_BPM,
  type BeatEvent,
} from '../src/metronome'
import { renderMetronomeScreen } from '../src/screens'

function collector(): { events: BeatEvent[]; engine: MetronomeEngine } {
  const events: BeatEvent[] = []
  const engine = new MetronomeEngine(e => events.push(e))
  return { events, engine }
}

describe('MetronomeEngine', () => {
  it('fires the downbeat immediately on start, then on the absolute grid', () => {
    const { events, engine } = collector()
    engine.configure({ bpm: 60, signature: '4/4' })
    engine.start(0)

    expect(engine.tick(0)).toBe(1)
    expect(events[0]).toMatchObject({ beat: 0, isDownbeat: true, time: 0 })

    expect(engine.tick(999)).toBe(0)
    expect(engine.tick(3000)).toBe(3)
    expect(events.slice(1).map(e => e.beat)).toEqual([1, 2, 3])
    expect(events[3].time).toBe(3000)
  })

  it('keeps absolute grid timing with no cumulative drift', () => {
    const { events, engine } = collector()
    engine.configure({ bpm: 60, signature: '4/4' })
    engine.start(0)
    engine.tick(0)

    engine.tick(1234)
    engine.tick(5678)
    engine.tick(10000)

    const times = events.map(e => e.time)
    expect(times).toEqual([0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000])

    expect(engine.tick(10500)).toBe(0)
    engine.tick(11000)
    expect(events[events.length - 1].time).toBe(11000)
  })

  it('counts bars on downbeat wraps', () => {
    const { engine } = collector()
    engine.configure({ bpm: 60, signature: '4/4' })
    engine.start(0)
    engine.tick(0)
    expect(engine.snapshot(0).bar).toBe(1)
    engine.tick(4000)
    expect(engine.snapshot(0).bar).toBe(2)
    expect(engine.snapshot(0).beat).toBe(0)
  })

  it('handles 6/8 as six eighth pulses at half the quarter-note interval', () => {
    const { events, engine } = collector()
    engine.configure({ bpm: 60, signature: '6/8' })
    expect(engine.beatIntervalMs()).toBe(500)
    engine.start(0)
    engine.tick(0)
    engine.tick(3000)
    expect(events.map(e => e.beat)).toEqual([0, 1, 2, 3, 4, 5, 0])
    expect(engine.snapshot(0).bar).toBe(2)
  })

  it('changes tempo on the fly without losing the grid position', () => {
    const { events, engine } = collector()
    engine.configure({ bpm: 60, signature: '4/4' })
    engine.start(0)
    engine.tick(0)
    engine.tick(1000)
    engine.configure({ bpm: 120 })
    engine.tick(2000)
    expect(engine.beatIntervalMs()).toBe(500)
    engine.tick(2500)
    expect(events[events.length - 1].time).toBe(2500)
  })

  it('clamps bpm to the 40-208 range', () => {
    const { engine } = collector()
    engine.configure({ bpm: 999 })
    expect(engine.currentConfig.bpm).toBe(MAX_BPM)
    engine.configure({ bpm: 1 })
    expect(engine.currentConfig.bpm).toBe(MIN_BPM)
  })

  it('changing signature mid-run clamps the beat into the new bar', () => {
    const { engine } = collector()
    engine.configure({ bpm: 60, signature: '4/4' })
    engine.start(0)
    engine.tick(3000)
    expect(engine.snapshot(0).beat).toBe(3)
    engine.configure({ signature: '2/4' })
    expect(engine.snapshot(0).beat).toBe(1)
    expect(engine.snapshot(0).beatsPerBar).toBe(2)
    engine.tick(4000)
    expect(engine.snapshot(0).beat).toBe(0)
  })

  it('does nothing when stopped', () => {
    const { events, engine } = collector()
    engine.configure({ bpm: 60 })
    engine.start(0)
    engine.tick(0)
    engine.stop()
    expect(engine.tick(5000)).toBe(0)
    expect(events).toHaveLength(1)
  })

  it('resyncs after a long suspension instead of firing a burst of catch-up clicks', () => {
    const { events, engine } = collector()
    engine.configure({ bpm: 60, signature: '4/4' })
    engine.start(0)
    engine.tick(0)
    const firedOnResync = engine.tick(60000)
    expect(firedOnResync).toBe(1)
    expect(events.map(e => e.time)).toEqual([0, 60000])
    expect(engine.snapshot(60000).running).toBe(true)
    engine.tick(61000)
    expect(events).toHaveLength(3)
    expect(events[2].time).toBe(61000)
  })

  it('rejects invalid time signatures', () => {
    const { engine } = collector()
    engine.configure({ signature: '7/8' as never })
    expect(engine.beatsPerBar).toBe(4)
  })
})

describe('metronome screen', () => {
  it('renders the idle prompt', () => {
    const engine = new MetronomeEngine()
    const text = renderMetronomeScreen(engine.snapshot(0))
    expect(text).toContain('METRO')
    expect(text).toContain('swipe up to start')
  })

  it('shows beat position, bar count and the pulse row while running', () => {
    const { engine } = collector()
    engine.configure({ bpm: 92, signature: '4/4' })
    engine.start(0)
    engine.tick(0)
    engine.tick(1000)

    const text = renderMetronomeScreen(engine.snapshot(1000))
    expect(text).toContain('92bpm 4/4')
    expect(text).toContain('bar 1')
    expect(text).toContain('beat 2/4')
    expect(text).toContain('▄█──')
  })

  it('shows the downbeat marker in the row before the first beat fires', () => {
    const { engine } = collector()
    engine.configure({ bpm: 92, signature: '3/4' })
    engine.start(0)
    const text = renderMetronomeScreen(engine.snapshot(0))
    expect(text).toContain('▄──')
  })
})

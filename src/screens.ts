import { centsBetween, freqToNearestNote, midiFromName, midiToFreq, noteLabel } from './dsp/notes'
import type { AnalysisFrame } from './audio/pipeline'
import type { AppState } from './state'
import type { ExerciseSnapshot } from './exercise'
import type { MetronomeSnapshot } from './metronome'
import { chordDiagram } from './chords-data'

export function meterBar(cents: number, slots = 21): string {
  const clamped = Math.max(-50, Math.min(50, cents))
  const pos = Math.round(((clamped + 50) / 100) * (slots - 1))
  let bar = ''
  for (let i = 0; i < slots; i++) bar += i === pos ? '█' : '─'
  return bar
}

function signCents(cents: number): string {
  return `${cents > 0 ? '+' : ''}${cents}c`
}

function tuneIndicator(cents: number): string {
  if (Math.abs(cents) <= 5) return 'OK'
  return cents < 0 ? '<< flat' : 'sharp >>'
}

export function renderTunerScreen(state: AppState, frame: AnalysisFrame | null): string {
  const target = state.targetLabel === 'AUTO' ? null : midiFromName(state.targetLabel)
  const lines: string[] = []
  lines.push(`TUNER  target ${state.targetLabel}`)

  if (!frame || frame.pitch <= 0) {
    lines.push('')
    lines.push(target ? `play ${state.targetLabel}` : 'play a note')
    lines.push('')
    lines.push('listening...')
    return lines.join('\n')
  }

  const note = freqToNearestNote(frame.pitch)
  const cents = target ? centsBetween(frame.pitch, midiToFreq(target)) : note.cents
  lines.push(`${noteLabel(note)}   ${signCents(cents)}`)
  lines.push(tuneIndicator(cents))
  lines.push('')
  lines.push(`-50 ${meterBar(cents)} +50`)
  return lines.join('\n')
}

export function renderChordScreen(_state: AppState, frame: AnalysisFrame | null): string {
  const lines: string[] = []
  lines.push('CHORDS')
  const best = frame?.chords[0]
  const second = frame?.chords[1]

  if (!best) {
    lines.push('')
    lines.push('play a chord')
    return lines.join('\n')
  }

  lines.push(`${best.name}   ${Math.round(best.score * 100)}%`)
  if (second) {
    lines.push(`also ${second.name} ${Math.round(second.score * 100)}%`)
  }
  return lines.join('\n')
}

function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function renderExerciseScreen(snapshot: ExerciseSnapshot): string {
  const lines: string[] = []

  if (!snapshot.running && !snapshot.finished) {
    lines.push('EXERCISE')
    lines.push('')
    lines.push(`${snapshot.config.chords.length} chords - ${snapshot.config.durationSec}s`)
    lines.push('')
    lines.push('swipe up to start')
    return lines.join('\n')
  }

  if (snapshot.finished) {
    lines.push(`DONE  pts ${snapshot.score}/${snapshot.attempts}`)
    lines.push('')
    lines.push('swipe up to go again')
    return lines.join('\n')
  }

  lines.push(`EX ${formatClock(snapshot.remainingSec)}  pts ${snapshot.score}`)

  if (snapshot.target === null) {
    lines.push('')
    lines.push('...')
    return lines.join('\n')
  }

  lines.push(snapshot.target)
  if (snapshot.config.showDiagram) {
    const diagram = chordDiagram(snapshot.target)
    if (diagram) lines.push(...diagram)
  }

  return lines.join('\n')
}

function beatRow(beat: number, beatsPerBar: number): string {
  let row = ''
  for (let i = 0; i < beatsPerBar; i++) {
    if (i === beat) row += '█'
    else if (i === 0) row += '▄'
    else row += '─'
  }
  return row
}

export function renderMetronomeScreen(snapshot: MetronomeSnapshot): string {
  const lines: string[] = []
  lines.push(`METRO  ${snapshot.bpm}bpm ${snapshot.signature}`)

  if (!snapshot.running) {
    lines.push('')
    lines.push('swipe up to start')
    return lines.join('\n')
  }

  const beat = snapshot.beat >= 0 ? snapshot.beat : 0
  lines.push(`bar ${snapshot.bar}  beat ${beat + 1}/${snapshot.beatsPerBar}`)
  lines.push(beatRow(snapshot.beat, snapshot.beatsPerBar))
  lines.push('')
  lines.push('swipe down to stop')
  return lines.join('\n')
}

export function renderScreen(
  state: AppState,
  frame: AnalysisFrame | null,
  exercise: ExerciseSnapshot,
  metronome: MetronomeSnapshot,
): string {
  if (state.mode === 'tuner') return renderTunerScreen(state, frame)
  if (state.mode === 'chords') return renderChordScreen(state, frame)
  if (state.mode === 'exercise') return renderExerciseScreen(exercise)
  return renderMetronomeScreen(metronome)
}

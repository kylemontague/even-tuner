import { centsBetween, freqToNearestNote, midiFromName, midiToFreq, noteLabel, NOTE_NAMES } from './dsp/notes'
import type { AnalysisFrame } from './audio/pipeline'
import { AppState, AUTO_STRING } from './state'
import type { ExerciseSnapshot } from './exercise'
import type { MetronomeSnapshot } from './metronome'
import { CHORD_LIBRARY } from './chords-data'
import { chordUsesShape, type FretboardDiagram } from './fretboard-bitmap'
import { tuningById } from './tunings'
import { scaleById, scalePitchClasses, inScale } from './dsp/scales'

export interface GuidedInfo {
  marks: boolean[]
  active: number
  progress: { done: number; total: number }
}

export function meterBar(cents: number, slots = 21): string {
  const clamped = Math.max(-50, Math.min(50, cents))
  const pos = Math.round(((clamped + 50) / 100) * (slots - 1))
  let bar = ''
  for (let i = 0; i < slots; i++) bar += i === pos ? '\u2588' : '\u2500'
  return bar
}

function signCents(cents: number): string {
  return `${cents > 0 ? '+' : ''}${cents}c`
}

function tuneIndicator(cents: number): string {
  if (Math.abs(cents) <= 5) return 'OK'
  return cents < 0 ? '<< flat' : 'sharp >>'
}

function stringLetter(note: string): string {
  return note.replace(/(\d+)$/, '')
}

function displayedNote(frame: AnalysisFrame) {
  const note = freqToNearestNote(frame.pitchMidi === undefined ? frame.pitch : midiToFreq(frame.pitchMidi))
  return { ...note, cents: centsBetween(frame.pitch, midiToFreq(note.midi)) }
}

export function renderTunerScreen(state: AppState, frame: AnalysisFrame | null, guided: GuidedInfo | null = null): string {
  const target = state.targetLabel === 'AUTO' ? null : midiFromName(state.targetLabel)
  const lines: string[] = []

  const guidedActive = guided !== null && guided.progress.total > 0 && state.stringIndex !== AUTO_STRING
  if (guidedActive) {
    lines.push(`TUNER  ${state.targetLabel}  ${guided.progress.done}/${guided.progress.total}`)
  } else {
    lines.push(`TUNER  target ${state.targetLabel}`)
  }

  if (!frame || frame.pitch <= 0) {
    lines.push('')
    lines.push(target ? `play ${state.targetLabel}` : 'play a note')
    lines.push('')
    lines.push('listening...')
    if (guidedActive) lines.push(marksRow(state, guided))
    return lines.join('\n')
  }

  const note = displayedNote(frame)
  const cents = target ? centsBetween(frame.pitch, midiToFreq(target)) : note.cents
  lines.push(`${noteLabel(note)}   ${signCents(cents)}`)
  lines.push(tuneIndicator(cents))
  if (guidedActive) lines.push(marksRow(state, guided))
  lines.push('')
  lines.push(`-50 ${meterBar(cents)} +50`)
  return lines.join('\n')
}

function marksRow(state: AppState, guided: GuidedInfo): string {
  const strings = tuningById(state.tuningId).strings
  return strings
    .map((s, i) => {
      const mark = guided.marks[i] ? '*' : i === state.stringIndex ? '>' : '.'
      return `${stringLetter(s)}${mark}`
    })
    .join(' ')
}

export function renderChordScreen(state: AppState, frame: AnalysisFrame | null): string {
  const best = frame?.chords[0]
  if (!best) return 'CHORDS\n\nstrum and let it ring'
  const grip = chordUsesShape({ chordName: best.name, tuningId: state.tuningId })
  return [
    `CHORDS  ${best.name}   ${Math.round(best.score * 100)}%`,
    grip ? 'Standard guitar shape' : `${tuningById(state.tuningId).label} / frets 0-12`,
    grip ? 'Filled: root   x: muted' : 'Chord tones   Filled: root',
  ].join('\n')
}

export function renderLibraryScreen(state: AppState): string {
  const chord = CHORD_LIBRARY[state.libraryIndex] ?? CHORD_LIBRARY[0]
  const lines: string[] = []
  lines.push(`LIBRARY  ${state.libraryIndex + 1}/${CHORD_LIBRARY.length}   ${chord.name}`)
  lines.push('Filled: root   x: muted')
  lines.push('swipe to browse')
  return lines.join('\n')
}

export function renderScalesScreen(state: AppState, frame: AnalysisFrame | null): string {
  const scale = scaleById(state.scaleId)
  const pcs = scalePitchClasses(state.scaleRoot, scale)
  const lines: string[] = []
  lines.push(`SCALE  ${NOTE_NAMES[state.scaleRoot]} ${scale.label}`)
  lines.push('Filled: root   Ring: scale')

  const note = frame && frame.pitch > 0 ? displayedNote(frame) : null
  if (note) {
    const verdict = inScale(((note.midi % 12) + 12) % 12, pcs) ? 'in scale' : 'off scale'
    lines.push(`${noteLabel(note)}  ${verdict}`)
  } else {
    lines.push('play the scale')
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
    lines.push(`best ${snapshot.best ?? '-'}`)
    lines.push('')
    lines.push('swipe up to start')
    return lines.join('\n')
  }

  if (snapshot.finished) {
    const acc = snapshot.attempts > 0 ? Math.round((snapshot.score / snapshot.attempts) * 100) : 0
    lines.push(`DONE  pts ${snapshot.score}/${snapshot.attempts}`)
    lines.push(`${acc}%  streak ${snapshot.streak}  top ${snapshot.bestStreak}`)
    lines.push(`best ${snapshot.best ?? '-'}`)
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
    lines.push('Filled: root   x: muted')
  }

  return lines.join('\n')
}

export function screenDiagram(state: AppState, exercise: ExerciseSnapshot, frame: AnalysisFrame | null = null): FretboardDiagram | undefined {
  if (state.mode === 'chords' && frame?.chords[0]) {
    return { chordName: frame.chords[0].name, tuningId: state.tuningId }
  }
  if (state.mode === 'scales') {
    return { tuningId: state.tuningId, root: state.scaleRoot, scaleId: state.scaleId }
  }
  if (state.mode === 'library') {
    return { chordName: (CHORD_LIBRARY[state.libraryIndex] ?? CHORD_LIBRARY[0]).name }
  }
  if (state.mode === 'exercise' && exercise.running && exercise.config.showDiagram && exercise.target) {
    return { chordName: exercise.target }
  }
  return undefined
}

function beatRow(beat: number, beatsPerBar: number): string {
  let row = ''
  for (let i = 0; i < beatsPerBar; i++) {
    if (i === beat) row += '\u2588'
    else if (i === 0) row += '\u2584'
    else row += '\u2500'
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
  guided: GuidedInfo | null = null,
): string {
  if (state.mode === 'tuner') return renderTunerScreen(state, frame, guided)
  if (state.mode === 'chords') return renderChordScreen(state, frame)
  if (state.mode === 'library') return renderLibraryScreen(state)
  if (state.mode === 'exercise') return renderExerciseScreen(exercise)
  if (state.mode === 'scales') return renderScalesScreen(state, frame)
  return renderMetronomeScreen(metronome)
}

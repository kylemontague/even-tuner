export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export interface NoteInfo {
  midi: number
  name: string
  octave: number
  cents: number
}

export function midiToFreq(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12)
}

export function freqToMidiFloat(freq: number, a4 = 440): number {
  return 69 + 12 * Math.log2(freq / a4)
}

export function freqToNearestNote(freq: number, a4 = 440): NoteInfo {
  const midi = Math.round(freqToMidiFloat(freq, a4))
  const cents = Math.round(1200 * Math.log2(freq / midiToFreq(midi, a4)))
  const pc = ((midi % 12) + 12) % 12
  return { midi, name: NOTE_NAMES[pc], octave: Math.floor(midi / 12) - 1, cents }
}

export function noteLabel(info: NoteInfo): string {
  return `${info.name}${info.octave}`
}

const NAME_TO_PC: Record<string, number> = {
  C: 0, 'C#': 1, DB: 1, D: 2, 'D#': 3, EB: 3, E: 4, F: 5, 'F#': 6,
  GB: 6, G: 7, 'G#': 8, AB: 8, A: 9, 'A#': 10, BB: 10, B: 11,
}

export function midiFromName(label: string): number {
  const m = /^([A-G])([#B]?)(-?\d+)$/.exec(label.trim().toUpperCase())
  if (!m) throw new Error(`Invalid note name: ${label}`)
  const pc = NAME_TO_PC[`${m[1]}${m[2]}`]
  const octave = parseInt(m[3], 10)
  return pc + (octave + 1) * 12
}

export function centsBetween(freq: number, refFreq: number): number {
  return Math.round(1200 * Math.log2(freq / refFreq))
}

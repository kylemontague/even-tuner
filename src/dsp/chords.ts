import { NOTE_NAMES } from './notes'
import { PITCH_CLASSES } from './chroma'

export interface ChordShape {
  suffix: string
  intervals: number[]
}

export const CHORD_SHAPES: ChordShape[] = [
  { suffix: '', intervals: [0, 4, 7] },
  { suffix: 'm', intervals: [0, 3, 7] },
  { suffix: '7', intervals: [0, 4, 7, 10] },
  { suffix: 'maj7', intervals: [0, 4, 7, 11] },
  { suffix: 'm7', intervals: [0, 3, 7, 10] },
  { suffix: 'sus4', intervals: [0, 5, 7] },
  { suffix: 'sus2', intervals: [0, 2, 7] },
  { suffix: 'dim', intervals: [0, 3, 6] },
  { suffix: '5', intervals: [0, 7] },
]

export interface ChordMatch {
  name: string
  score: number
  root: number
}

function cosine(a: Float64Array, b: Float64Array): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  if (na === 0 || nb === 0) return 0
  return dot / Math.sqrt(na * nb)
}

export interface ChordOptions {
  minScore?: number
  minEnergy?: number
}

export function topChords(chroma: Float64Array, count: number, opts: ChordOptions = {}): ChordMatch[] {
  const { minEnergy = 0.25 } = opts

  let energy = 0
  for (let i = 0; i < chroma.length; i++) energy += chroma[i]
  if (energy < minEnergy) return []

  const template = new Float64Array(PITCH_CLASSES)
  const matches: ChordMatch[] = []

  for (const shape of CHORD_SHAPES) {
    for (let root = 0; root < PITCH_CLASSES; root++) {
      template.fill(0)
      for (const interval of shape.intervals) {
        template[(root + interval) % PITCH_CLASSES] = 1
      }
      matches.push({ name: NOTE_NAMES[root] + shape.suffix, score: cosine(chroma, template), root })
    }
  }

  matches.sort((a, b) => b.score - a.score)

  const result: ChordMatch[] = []
  for (const m of matches) {
    if (result.length >= count) break
    if (result.some(r => r.root === m.root)) continue
    result.push(m)
  }
  return result
}

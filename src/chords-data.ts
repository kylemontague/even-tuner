export interface ChordDefinition {
  name: string
  frets: (number | 'x')[]
}

export const CHORD_LIBRARY: ChordDefinition[] = [
  { name: 'E', frets: [0, 2, 2, 1, 0, 0] },
  { name: 'A', frets: ['x', 0, 2, 2, 2, 0] },
  { name: 'D', frets: ['x', 'x', 0, 2, 3, 2] },
  { name: 'G', frets: [3, 2, 0, 0, 0, 3] },
  { name: 'C', frets: ['x', 3, 2, 0, 1, 0] },
  { name: 'Em', frets: [0, 2, 2, 0, 0, 0] },
  { name: 'Am', frets: ['x', 0, 2, 2, 1, 0] },
  { name: 'Dm', frets: ['x', 'x', 0, 2, 3, 1] },
  { name: 'F', frets: [1, 3, 3, 2, 1, 1] },
]

const STRING_LABELS = ['E', 'A', 'D', 'G', 'B', 'e'] as const
const DIAGRAM_FRETS = 5

export function chordDiagram(name: string): string[] | null {
  const chord = CHORD_LIBRARY.find(c => c.name === name)
  if (!chord) return null

  const lines: string[] = []
  for (let s = STRING_LABELS.length - 1; s >= 0; s--) {
    const fret = chord.frets[s]
    let row = `${STRING_LABELS[s]} `
    for (let j = 1; j <= DIAGRAM_FRETS; j++) {
      if (fret === 'x' && j === 1) row += 'x'
      else if (fret === 0 && j === 1) row += '0'
      else if (fret === j) row += String(fret)
      else row += '-'
    }
    lines.push(row)
  }
  return lines
}

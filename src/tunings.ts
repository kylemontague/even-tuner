export interface Tuning {
  id: string
  label: string
  strings: string[]
}

export const TUNINGS: Tuning[] = [
  { id: 'standard', label: 'Standard E', strings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'drop-d', label: 'Drop D', strings: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'eb', label: 'Half-step down', strings: ['D#2', 'G#2', 'C#3', 'F#3', 'A#3', 'D#4'] },
  { id: 'open-g', label: 'Open G', strings: ['D2', 'G2', 'D3', 'G3', 'B3', 'D4'] },
  { id: 'open-d', label: 'Open D', strings: ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4'] },
  { id: 'dadgad', label: 'DADGAD', strings: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
  { id: 'bass', label: 'Bass 4-string', strings: ['E1', 'A1', 'D2', 'G2'] },
  { id: 'ukulele', label: 'Ukulele GCEA', strings: ['G4', 'C4', 'E4', 'A4'] },
]

export function tuningById(id: string): Tuning {
  return TUNINGS.find(t => t.id === id) ?? TUNINGS[0]
}

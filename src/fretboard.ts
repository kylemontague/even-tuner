import { midiFromName } from './dsp/notes'

export function renderFretboard(strings: string[], rootPc: number, scalePcs: number[], maxFret = 12): string[] {
  const inScale = new Set(scalePcs)
  const rows: string[] = []
  for (let s = strings.length - 1; s >= 0; s--) {
    const label = strings[s].replace(/(\d+)$/, '')
    const openPc = ((midiFromName(strings[s]) % 12) + 12) % 12
    const cells: string[] = []
    for (let f = 0; f <= maxFret; f++) {
      const pc = (openPc + f) % 12
      if (pc === rootPc) cells.push('O')
      else if (inScale.has(pc)) cells.push('o')
      else cells.push('-')
    }
    rows.push(`${label} |${cells.join('|')}`)
  }
  return rows
}

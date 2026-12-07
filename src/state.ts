import { tuningById } from './tunings'
import { CHORD_LIBRARY } from './chords-data'

export type Mode = 'tuner' | 'chords' | 'library' | 'exercise' | 'scales' | 'metronome'

const MODE_CYCLE: Mode[] = ['tuner', 'chords', 'library', 'exercise', 'scales', 'metronome']

export const AUTO_STRING = -1

export class AppState {
  mode: Mode = 'tuner'
  tuningId = 'standard'
  stringIndex = AUTO_STRING
  libraryIndex = 0
  guided = true
  scaleRoot = 9
  scaleId = 'minor-pent'

  tap(): void {
    const next = (MODE_CYCLE.indexOf(this.mode) + 1) % MODE_CYCLE.length
    this.mode = MODE_CYCLE[next]
  }

  setMode(mode: Mode): void {
    if (MODE_CYCLE.includes(mode)) this.mode = mode
  }

  swipe(direction: 1 | -1): void {
    if (this.mode === 'tuner') {
      const count = tuningById(this.tuningId).strings.length
      this.stringIndex += direction
      if (this.stringIndex < AUTO_STRING) this.stringIndex = count - 1
      if (this.stringIndex >= count) this.stringIndex = AUTO_STRING
    } else if (this.mode === 'library') {
      const count = CHORD_LIBRARY.length
      this.libraryIndex = (this.libraryIndex + direction + count) % count
    }
  }

  get targetLabel(): string {
    if (this.mode !== 'tuner') return 'AUTO'
    const strings = tuningById(this.tuningId).strings
    return this.stringIndex < 0 ? 'AUTO' : strings[this.stringIndex]
  }
}

export type Mode = 'tuner' | 'chords' | 'exercise' | 'metronome'

export const STRING_TARGETS = ['AUTO', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'] as const

const MODE_CYCLE: Mode[] = ['tuner', 'chords', 'exercise', 'metronome']

export class AppState {
  mode: Mode = 'tuner'
  targetIndex = 0

  tap(): void {
    const next = (MODE_CYCLE.indexOf(this.mode) + 1) % MODE_CYCLE.length
    this.mode = MODE_CYCLE[next]
  }

  swipe(direction: 1 | -1): void {
    if (this.mode !== 'tuner') return
    const count = STRING_TARGETS.length
    this.targetIndex = (this.targetIndex + direction + count) % count
  }

  get targetLabel(): string {
    return STRING_TARGETS[this.targetIndex]
  }
}

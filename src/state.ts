export type Mode = 'tuner' | 'chords'

export const STRING_TARGETS = ['AUTO', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4'] as const

export class AppState {
  mode: Mode = 'tuner'
  targetIndex = 0

  tap(): void {
    this.mode = this.mode === 'tuner' ? 'chords' : 'tuner'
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

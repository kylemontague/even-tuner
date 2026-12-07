export type GuidedAdvance = 'stay' | 'advance' | 'complete'

export interface TunerProgress {
  done: number
  total: number
  allDone: boolean
}

export class GuidedTuner {
  private tuned: boolean[] = []
  private hold = 0

  configure(strings: string[]): void {
    if (strings.length !== this.tuned.length) {
      this.tuned = new Array(strings.length).fill(false)
      this.hold = 0
    }
  }

  reset(): void {
    this.tuned = this.tuned.map(() => false)
    this.hold = 0
  }

  mark(index: number): void {
    if (index >= 0 && index < this.tuned.length) this.tuned[index] = true
  }

  isDone(index: number): boolean {
    return this.tuned[index] ?? false
  }

  progress(): TunerProgress {
    const done = this.tuned.filter(Boolean).length
    return { done, total: this.tuned.length, allDone: this.tuned.length > 0 && done === this.tuned.length }
  }

  update(cents: number | null, index: number, toleranceCents = 5, holdFrames = 8): GuidedAdvance {
    if (index < 0 || index >= this.tuned.length || this.tuned[index]) return 'stay'
    if (cents === null || Math.abs(cents) > toleranceCents) {
      this.hold = 0
      return 'stay'
    }
    this.hold++
    if (this.hold >= holdFrames) {
      this.hold = 0
      this.tuned[index] = true
      return this.progress().allDone ? 'complete' : 'advance'
    }
    return 'stay'
  }

  nextPending(index: number): number {
    const n = this.tuned.length
    for (let i = 1; i <= n; i++) {
      const j = (index + i) % n
      if (!this.tuned[j]) return j
    }
    return index
  }
}

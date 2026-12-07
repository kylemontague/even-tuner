import { topChords } from './dsp/chords'
import type { AnalysisFrame } from './audio/pipeline'

export interface ExerciseConfig {
  durationSec: number
  chords: string[]
  showDiagram: boolean
}

export interface ExerciseSnapshot {
  running: boolean
  finished: boolean
  target: string | null
  score: number
  attempts: number
  remainingSec: number
  streak: number
  bestStreak: number
  best: number | null
  config: ExerciseConfig
}

export const HOLD_FRAMES = 2
export const COOLDOWN_FRAMES = 3
export const MISS_FRAMES = 48

export type ChordFrame = Pick<AnalysisFrame, 'chroma'>

export class ExerciseGame {
  private config: ExerciseConfig = {
    durationSec: 60,
    chords: ['Em', 'Am', 'C', 'G', 'D'],
    showDiagram: false,
  }

  private running = false
  private finished = false
  private target: string | null = null
  private score = 0
  private attempts = 0
  private startedAt = 0
  private holdCount = 0
  private cooldown = 0
  private presentFrames = 0
  private streak = 0
  private bestStreak = 0
  private best: number | null = null

  constructor(private readonly rng: () => number = Math.random) {}

  configure(config: ExerciseConfig): void {
    if (this.running) return
    if (config.chords.length > 0) {
      this.config = { ...config, chords: [...config.chords] }
    }
  }

  get isRunning(): boolean {
    return this.running
  }

  setBest(best: number): void {
    this.best = best
  }

  start(now: number): void {
    if (this.config.chords.length === 0) return
    this.running = true
    this.finished = false
    this.score = 0
    this.attempts = 0
    this.startedAt = now
    this.holdCount = 0
    this.cooldown = 0
    this.presentFrames = 0
    this.streak = 0
    this.bestStreak = 0
    this.target = this.pickTarget(null)
  }

  stop(): void {
    if (!this.running) return
    this.running = false
    this.finished = true
    this.target = null
  }

  tick(now: number): boolean {
    if (!this.running) return false
    if (now - this.startedAt >= this.config.durationSec * 1000) {
      this.stop()
      return true
    }
    return false
  }

  onFrame(frame: ChordFrame): void {
    if (!this.running || this.target === null) return

    if (this.cooldown > 0) {
      this.cooldown--
      return
    }

    this.presentFrames++
    if (this.presentFrames >= MISS_FRAMES) {
      this.attempts++
      this.streak = 0
      this.presentFrames = 0
    }

    const best = frame.chroma ? topChords(frame.chroma, 1)[0] : undefined

    if (best && best.name === this.target) {
      this.holdCount++
      if (this.holdCount >= HOLD_FRAMES) {
        this.score++
        this.attempts++
        this.streak++
        this.bestStreak = Math.max(this.bestStreak, this.streak)
        this.holdCount = 0
        this.presentFrames = 0
        this.cooldown = COOLDOWN_FRAMES
        this.target = this.pickTarget(this.target)
      }
    } else {
      this.holdCount = 0
    }
  }

  snapshot(now: number): ExerciseSnapshot {
    const remainingSec = this.running
      ? Math.max(0, Math.ceil((this.startedAt + this.config.durationSec * 1000 - now) / 1000))
      : 0
    return {
      running: this.running,
      finished: this.finished,
      target: this.target,
      score: this.score,
      attempts: this.attempts,
      remainingSec,
      streak: this.streak,
      bestStreak: this.bestStreak,
      best: this.best,
      config: { ...this.config, chords: [...this.config.chords] },
    }
  }

  private pickTarget(exclude: string | null): string {
    const pool = this.config.chords.filter(c => c !== exclude)
    const options = pool.length > 0 ? pool : this.config.chords
    return options[Math.floor(this.rng() * options.length)]
  }
}

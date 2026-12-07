import type { AnalysisFrame } from './audio/pipeline'
import type { Mode } from './state'

export interface AutoSwitchOptions {
  chordScore: number
  chordFrames: number
  pitchFrames: number
  minRms: number
  minPitchProbability: number
  excludePowerChords: boolean
}

export const AUTO_SWITCH_DEFAULTS: AutoSwitchOptions = {
  chordScore: 0.85,
  chordFrames: 4,
  pitchFrames: 6,
  minRms: 0.02,
  minPitchProbability: 0.6,
  excludePowerChords: true,
}

export type AutoSwitchAction = 'none' | 'to-chords' | 'to-tuner'

export class AutoSwitch {
  private chordRun = 0
  private pitchRun = 0

  reset(): void {
    this.chordRun = 0
    this.pitchRun = 0
  }

  update(frame: AnalysisFrame, mode: Mode, opts: AutoSwitchOptions = AUTO_SWITCH_DEFAULTS): AutoSwitchAction {
    if (mode === 'tuner') {
      const best = frame.chords[0]
      const eligible =
        frame.rms > opts.minRms &&
        best !== undefined &&
        best.score >= opts.chordScore &&
        !(opts.excludePowerChords && best.name.endsWith('5'))
      if (eligible) {
        this.chordRun++
        if (this.chordRun >= opts.chordFrames) {
          this.chordRun = 0
          return 'to-chords'
        }
      } else {
        this.chordRun = 0
      }
      return 'none'
    }

    if (mode === 'chords') {
      const stable =
        frame.pitch > 0 &&
        frame.pitchProbability >= opts.minPitchProbability &&
        frame.rms > opts.minRms
      const ambiguous = !frame.chords[0] || frame.chords[0].score < opts.chordScore - 0.15
      if (stable && ambiguous) {
        this.pitchRun++
        if (this.pitchRun >= opts.pitchFrames) {
          this.pitchRun = 0
          return 'to-tuner'
        }
      } else {
        this.pitchRun = 0
      }
      return 'none'
    }

    this.chordRun = 0
    this.pitchRun = 0
    return 'none'
  }
}

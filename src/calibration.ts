export interface CalibrationReport {
  count: number
  meanMs: number | null
  minMs: number | null
  maxMs: number | null
}

export class SyncCalibration {
  private samples: number[] = []

  record(deltaMs: number): void {
    if (Number.isFinite(deltaMs)) this.samples.push(deltaMs)
  }

  reset(): void {
    this.samples = []
  }

  report(): CalibrationReport {
    if (this.samples.length === 0) {
      return { count: 0, meanMs: null, minMs: null, maxMs: null }
    }
    const round = (v: number) => Math.round(v * 10) / 10
    const mean = this.samples.reduce((a, b) => a + b, 0) / this.samples.length
    return {
      count: this.samples.length,
      meanMs: round(mean),
      minMs: round(Math.min(...this.samples)),
      maxMs: round(Math.max(...this.samples)),
    }
  }
}

export function calibrationPlan(pulses = 6, intervalMs = 600): number[] {
  return Array.from({ length: pulses }, (_, i) => i * intervalMs)
}

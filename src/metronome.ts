export type TimeSignature = '2/4' | '3/4' | '4/4' | '6/8'

export interface MetronomeConfig {
  bpm: number
  signature: TimeSignature
  click: boolean
}

export interface BeatEvent {
  beat: number
  isDownbeat: boolean
  time: number
}

export interface MetronomeSnapshot {
  running: boolean
  bpm: number
  signature: TimeSignature
  beat: number
  bar: number
  beatsPerBar: number
}

export const MIN_BPM = 40
export const MAX_BPM = 208

export const SIGNATURES: Record<TimeSignature, { beatsPerBar: number; beatMsFactor: number }> = {
  '2/4': { beatsPerBar: 2, beatMsFactor: 1 },
  '3/4': { beatsPerBar: 3, beatMsFactor: 1 },
  '4/4': { beatsPerBar: 4, beatMsFactor: 1 },
  '6/8': { beatsPerBar: 6, beatMsFactor: 0.5 },
}

export const TIME_SIGNATURES = Object.keys(SIGNATURES) as TimeSignature[]

const CATCHUP_BEATS = 8

export class MetronomeEngine {
  private config: MetronomeConfig = { bpm: 92, signature: '4/4', click: true }
  private running = false
  private nextBeatTime = 0
  private beat = -1
  private bar = 0

  constructor(private readonly onBeat: (event: BeatEvent) => void = () => {}) {}

  get currentConfig(): MetronomeConfig {
    return { ...this.config }
  }

  configure(config: Partial<MetronomeConfig>): void {
    if (config.bpm !== undefined) {
      this.config.bpm = Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(config.bpm)))
    }
    if (config.signature !== undefined && config.signature in SIGNATURES) {
      this.config.signature = config.signature
      if (this.beat >= this.beatsPerBar) this.beat = this.beatsPerBar - 1
    }
    if (config.click !== undefined) {
      this.config.click = config.click
    }
  }

  get beatsPerBar(): number {
    return SIGNATURES[this.config.signature].beatsPerBar
  }

  beatIntervalMs(): number {
    const { beatMsFactor } = SIGNATURES[this.config.signature]
    return (60000 / this.config.bpm) * beatMsFactor
  }

  start(now: number): void {
    this.running = true
    this.beat = -1
    this.bar = 0
    this.nextBeatTime = now
  }

  stop(): void {
    this.running = false
  }

  tick(now: number): number {
    if (!this.running) return 0

    if (now - this.nextBeatTime > this.beatIntervalMs() * CATCHUP_BEATS) {
      this.nextBeatTime = now
      this.beat = -1
    }

    let fired = 0
    while (now >= this.nextBeatTime) {
      this.beat = (this.beat + 1) % this.beatsPerBar
      if (this.beat === 0) this.bar++
      this.onBeat({ beat: this.beat, isDownbeat: this.beat === 0, time: this.nextBeatTime })
      this.nextBeatTime += this.beatIntervalMs()
      fired++
      if (fired > CATCHUP_BEATS * 2) break
    }
    return fired
  }

  snapshot(_now: number): MetronomeSnapshot {
    return {
      running: this.running,
      bpm: this.config.bpm,
      signature: this.config.signature,
      beat: this.beat,
      bar: this.bar,
      beatsPerBar: this.beatsPerBar,
    }
  }
}

import { FFT, hannWindow } from '../dsp/fft'
import { yin, PitchStabilizer } from '../dsp/pitch'
import { chromaFromMagnitudes, ChromaSmoother } from '../dsp/chroma'
import { topChords, type ChordMatch } from '../dsp/chords'
import { refinePitchWithSpectrum } from '../dsp/refine'

export const SAMPLE_RATE = 16000
const FFT_SIZE = 8192
const PITCH_WINDOW = 4096
const HOP = 2048
const RING_CAPACITY = 2 * FFT_SIZE

export interface AnalysisFrame {
  rms: number
  pitch: number
  /** Stable display identity, supplied by the presentation filter. */
  pitchMidi?: number
  pitchProbability: number
  chroma: Float64Array | null
  chords: ChordMatch[]
}

export type FrameHandler = (frame: AnalysisFrame) => void

export class AudioPipeline {
  private readonly ring = new Float32Array(RING_CAPACITY)
  private writeIndex = 0
  private filled = 0
  private pending = 0
  private minFreq = 60
  private maxFreq = 2100

  setRange(minFreq: number, maxFreq: number): void {
    this.minFreq = minFreq
    this.maxFreq = maxFreq
  }

  private readonly fft = new FFT(FFT_SIZE)
  private readonly window = hannWindow(FFT_SIZE)
  private readonly magnitudes = new Float64Array(FFT_SIZE >> 1)
  private readonly chromaSmoother = new ChromaSmoother()
  private readonly stabilizer = new PitchStabilizer()

  constructor(
    private readonly onFrame: FrameHandler,
    private readonly sampleRate = SAMPLE_RATE,
  ) {}

  pushPcm(bytes: Uint8Array): void {
    const samples = Math.floor(bytes.length / 2)
    for (let i = 0; i < samples; i++) {
      const lo = bytes[2 * i]
      const hi = bytes[2 * i + 1]
      let v = (hi << 8) | lo
      if (v >= 0x8000) v -= 0x10000
      this.ring[this.writeIndex] = v / 32768
      this.writeIndex = (this.writeIndex + 1) % RING_CAPACITY
      if (this.filled < RING_CAPACITY) this.filled++
    }
    this.pending += samples
    while (this.pending >= HOP && this.filled >= PITCH_WINDOW) {
      this.pending -= HOP
      this.analyze()
    }
  }

  reset(): void {
    this.writeIndex = 0
    this.filled = 0
    this.pending = 0
    this.chromaSmoother.reset()
    this.stabilizer.reset()
  }

  private readLatest(count: number, out: Float32Array): number {
    const n = Math.min(count, this.filled)
    for (let i = 0; i < n; i++) {
      const idx = (this.writeIndex - n + i + RING_CAPACITY) % RING_CAPACITY
      out[i] = this.ring[idx]
    }
    return n
  }

  private analyze(): void {
    const pitchBuf = new Float32Array(PITCH_WINDOW)
    const pitchCount = this.readLatest(PITCH_WINDOW, pitchBuf)

    let sum = 0
    for (let i = 0; i < pitchCount; i++) sum += pitchBuf[i] * pitchBuf[i]
    const level = Math.sqrt(sum / Math.max(1, pitchCount))

    const raw = yin(pitchBuf.subarray(0, pitchCount), this.sampleRate, {
      minFreq: this.minFreq,
      maxFreq: this.maxFreq,
    })

    let freq = raw.freq
    let chroma: Float64Array | null = null
    let chords: ChordMatch[] = []
    if (this.filled >= FFT_SIZE && level > 0.002) {
      const fftBuf = new Float32Array(FFT_SIZE)
      const fftCount = this.readLatest(FFT_SIZE, fftBuf)
      if (fftCount === FFT_SIZE) {
        this.fft.magnitudes(fftBuf, this.window, this.magnitudes)
        if (freq > 0) {
          freq = refinePitchWithSpectrum(freq, this.magnitudes, this.sampleRate, FFT_SIZE).freq
        }
        chroma = this.chromaSmoother.push(
          chromaFromMagnitudes(this.magnitudes, this.sampleRate, FFT_SIZE, this.minFreq, this.maxFreq),
        )
        chords = topChords(chroma, 2)
      }
    }

    const stabilized = this.stabilizer.push(freq)

    this.onFrame({
      rms: level,
      pitch: stabilized.freq,
      pitchProbability: raw.probability,
      chroma,
      chords,
    })
  }
}

export const PITCH_CLASSES = 12

export const CHROMA_F_MIN = 60
export const CHROMA_F_MAX = 2100

export function chromaFromMagnitudes(
  mag: Float64Array,
  sampleRate: number,
  fftSize: number,
  fMin = CHROMA_F_MIN,
  fMax = CHROMA_F_MAX,
): Float64Array {
  const chroma = new Float64Array(PITCH_CLASSES)
  const binHz = sampleRate / fftSize
  const kMin = Math.max(1, Math.floor(fMin / binHz))
  const kMax = Math.min(mag.length - 1, Math.ceil(fMax / binHz))

  let total = 0
  for (let k = kMin; k <= kMax; k++) {
    const freq = k * binHz
    const pc = ((Math.round(12 * Math.log2(freq / 440)) + 69) % 12 + 12) % 12
    const energy = mag[k] * mag[k]
    chroma[pc] += energy
    total += energy
  }

  if (total > 0) {
    for (let i = 0; i < PITCH_CLASSES; i++) chroma[i] /= total
  }
  return chroma
}

export function chromaEnergy(chroma: Float64Array): number {
  let sum = 0
  for (let i = 0; i < chroma.length; i++) sum += chroma[i]
  return sum
}

export class ChromaSmoother {
  private smoothed: Float64Array | null = null

  constructor(private readonly alpha = 0.55) {}

  push(chroma: Float64Array): Float64Array {
    if (!this.smoothed || this.smoothed.length !== chroma.length) {
      this.smoothed = Float64Array.from(chroma)
    } else {
      for (let i = 0; i < chroma.length; i++) {
        this.smoothed[i] = this.alpha * chroma[i] + (1 - this.alpha) * this.smoothed[i]
      }
    }
    return this.smoothed
  }

  reset(): void {
    this.smoothed = null
  }
}

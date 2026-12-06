import { centsBetween } from './notes'

export interface RefinedPitch {
  freq: number
  changed: boolean
}

interface PeakCandidate {
  freq: number
  magnitude: number
}

function peakNear(
  mag: Float64Array,
  sampleRate: number,
  fftSize: number,
  freq: number,
  toleranceCents: number,
): PeakCandidate | null {
  const binHz = sampleRate / fftSize
  const center = freq / binHz
  const halfWidthCents = toleranceCents / 1200
  const kLow = Math.max(1, Math.round(center * Math.pow(2, -halfWidthCents)))
  const kHigh = Math.min(mag.length - 2, Math.round(center * Math.pow(2, halfWidthCents)))
  if (kHigh <= kLow) return null

  let bestK = -1
  let bestMag = 0
  for (let k = kLow; k <= kHigh; k++) {
    if (mag[k] > bestMag) {
      bestMag = mag[k]
      bestK = k
    }
  }
  if (bestK < 1 || bestMag <= 0) return null

  const alpha = Math.log(mag[bestK - 1] + 1e-12)
  const beta = Math.log(mag[bestK] + 1e-12)
  const gamma = Math.log(mag[bestK + 1] + 1e-12)
  const denom = alpha - 2 * beta + gamma
  const delta = denom !== 0 ? (0.5 * (alpha - gamma)) / denom : 0
  const clamped = Math.max(-0.5, Math.min(0.5, delta))

  return { freq: (bestK + clamped) * binHz, magnitude: bestMag }
}

export function refinePitchWithSpectrum(
  freq: number,
  mag: Float64Array,
  sampleRate: number,
  fftSize: number,
): RefinedPitch {
  if (freq <= 0) return { freq, changed: false }

  const near = peakNear(mag, sampleRate, fftSize, freq, 60)

  if (near && Math.abs(centsBetween(near.freq, freq)) <= 40) {
    return { freq: near.freq, changed: true }
  }

  const octaveUp = peakNear(mag, sampleRate, fftSize, freq * 2, 60)
  if (octaveUp && octaveUp.magnitude > 3 * (near?.magnitude ?? 0)) {
    return { freq: octaveUp.freq, changed: true }
  }

  const octaveDown = peakNear(mag, sampleRate, fftSize, freq / 2, 60)
  if (octaveDown && octaveDown.magnitude > 3 * (near?.magnitude ?? 0)) {
    return { freq: octaveDown.freq, changed: true }
  }

  return { freq, changed: false }
}

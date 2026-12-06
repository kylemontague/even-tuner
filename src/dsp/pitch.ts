export interface PitchOptions {
  minFreq?: number
  maxFreq?: number
  threshold?: number
  minRms?: number
}

export interface PitchResult {
  freq: number
  probability: number
}

function sampleAt(buf: Float32Array, position: number): number {
  const idx = Math.floor(position)
  if (idx < 1 || idx + 2 >= buf.length) {
    const safe = Math.max(0, Math.min(buf.length - 1, idx))
    return buf[safe] + (buf[safe + 1] - buf[safe]) * (position - safe)
  }
  const frac = position - idx
  const pm1 = buf[idx - 1]
  const p0 = buf[idx]
  const p1 = buf[idx + 1]
  const p2 = buf[idx + 2]
  return 0.5 * (
    2 * p0 +
    (-pm1 + p1) * frac +
    (2 * pm1 - 5 * p0 + 4 * p1 - p2) * frac * frac +
    (-pm1 + 3 * p0 - 3 * p1 + p2) * frac * frac * frac
  )
}

function fractionalDifference(
  buf: Float32Array,
  integrationWindow: number,
  tau: number,
): number {
  let sum = 0
  for (let j = 0; j < integrationWindow; j++) {
    const shifted = sampleAt(buf, j + tau)
    const delta = buf[j] - shifted
    sum += delta * delta
  }
  return sum
}

function refineTau(buf: Float32Array, integrationWindow: number, tau0: number): number {
  const lo = Math.max(2, tau0 - 1)
  const hi = tau0 + 1
  let best = tau0
  let bestVal = fractionalDifference(buf, integrationWindow, tau0)
  for (let t = lo; t <= hi + 1e-9; t += 0.1) {
    const val = fractionalDifference(buf, integrationWindow, t)
    if (val < bestVal) {
      bestVal = val
      best = t
    }
  }
  const fineLo = Math.max(2, best - 0.1)
  const fineHi = best + 0.1
  for (let t = fineLo; t <= fineHi + 1e-9; t += 0.01) {
    const val = fractionalDifference(buf, integrationWindow, t)
    if (val < bestVal) {
      bestVal = val
      best = t
    }
  }
  return best
}

const DEFAULTS = {
  minFreq: 60,
  maxFreq: 2100,
  threshold: 0.15,
  minRms: 0.008,
}

function rms(buf: Float32Array): number {
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  return Math.sqrt(sum / buf.length)
}

export function yin(buf: Float32Array, sampleRate: number, opts: PitchOptions = {}): PitchResult {
  const { minFreq, maxFreq, threshold, minRms } = { ...DEFAULTS, ...opts }

  if (buf.length < 4) return { freq: 0, probability: 0 }
  if (rms(buf) < minRms) return { freq: 0, probability: 0 }

  const integrationWindow = buf.length >> 1
  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq))
  const tauMax = Math.min(integrationWindow - 1, Math.floor(sampleRate / minFreq))
  if (tauMax <= tauMin) return { freq: 0, probability: 0 }

  const diff = new Float64Array(tauMax + 1)
  for (let tau = tauMin; tau <= tauMax; tau++) {
    let sum = 0
    for (let j = 0; j < integrationWindow; j++) {
      const delta = buf[j] - buf[j + tau]
      sum += delta * delta
    }
    diff[tau] = sum
  }

  const cmnd = new Float64Array(tauMax + 1)
  cmnd[tauMin] = 1
  let runningSum = diff[tauMin]
  for (let tau = tauMin + 1; tau <= tauMax; tau++) {
    runningSum += diff[tau]
    cmnd[tau] = runningSum > 0 ? (diff[tau] * (tau - tauMin + 1)) / runningSum : 1
  }

  let tauEstimate = -1
  for (let tau = tauMin + 1; tau <= tauMax; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++
      tauEstimate = tau
      break
    }
  }
  if (tauEstimate < 0) return { freq: 0, probability: 0 }

  let betterTau = tauEstimate
  if (tauEstimate > tauMin && tauEstimate < tauMax) {
    const s0 = cmnd[tauEstimate - 1]
    const s1 = cmnd[tauEstimate]
    const s2 = cmnd[tauEstimate + 1]
    const denom = 2 * (2 * s1 - s2 - s0)
    if (denom !== 0) {
      betterTau = tauEstimate + (s2 - s0) / denom
    }
  }

  betterTau = refineTau(buf, integrationWindow, betterTau)

  const freq = sampleRate / betterTau
  if (freq < minFreq || freq > maxFreq) return { freq: 0, probability: 0 }
  return { freq, probability: Math.max(0, Math.min(1, 1 - cmnd[tauEstimate])) }
}

export interface PitchStabilizerResult {
  freq: number
  cents: number
}

export class PitchStabilizer {
  private readonly history: number[] = []
  private stableFreq = 0

  push(freq: number, maxCents = 30): PitchStabilizerResult {
    if (freq <= 0) {
      this.history.length = 0
      this.stableFreq = 0
      return { freq: 0, cents: 0 }
    }
    this.history.push(freq)
    if (this.history.length > 3) this.history.shift()

    if (this.stableFreq > 0 && Math.abs(1200 * Math.log2(freq / this.stableFreq)) > 200) {
      this.history.length = 1
    }

    const sorted = [...this.history].sort((a, b) => a - b)
    const median = sorted[Math.floor(sorted.length / 2)]
    const last = this.history[this.history.length - 1]
    const settled =
      this.history.length >= 2 &&
      this.history.every(f => Math.abs(1200 * Math.log2(f / median)) <= maxCents)

    if (settled) this.stableFreq = median
    else if (this.stableFreq === 0) this.stableFreq = median

    return { freq: last, cents: this.stableFreq > 0 ? 1200 * Math.log2(last / this.stableFreq) : 0 }
  }

  reset(): void {
    this.history.length = 0
    this.stableFreq = 0
  }
}

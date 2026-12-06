import { describe, expect, it } from 'vitest'
import { yin } from '../src/dsp/pitch'
import { centsBetween } from '../src/dsp/notes'
import { FFT, hannWindow } from '../src/dsp/fft'
import { refinePitchWithSpectrum } from '../src/dsp/refine'

const SAMPLE_RATE = 16000
const WINDOW = 8192

const fft = new FFT(WINDOW)
const analysisWindow = hannWindow(WINDOW)

function spectrumOf(buf: Float32Array): Float64Array {
  const mag = new Float64Array(WINDOW >> 1)
  fft.magnitudes(buf, analysisWindow, mag)
  return mag
}

function sine(freq: number, seconds: number, amplitude = 0.5): Float32Array {
  const n = Math.round(seconds * SAMPLE_RATE)
  const buf = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    buf[i] = amplitude * Math.sin((2 * Math.PI * freq * i) / SAMPLE_RATE)
  }
  return buf
}

function guitarString(freq: number, seconds: number, amplitude = 0.4): Float32Array {
  const n = Math.round(seconds * SAMPLE_RATE)
  const buf = new Float32Array(n)
  const harmonics = [1, 0.5, 0.33, 0.2, 0.12, 0.08]
  for (let i = 0; i < n; i++) {
    let v = 0
    for (let h = 0; h < harmonics.length; h++) {
      v += harmonics[h] * Math.sin((2 * Math.PI * freq * (h + 1) * i) / SAMPLE_RATE)
    }
    const envelope = Math.min(1, i / 800)
    buf[i] = amplitude * envelope * (v / harmonics.reduce((a, b) => a + b, 0))
  }
  return buf
}

describe('yin', () => {
  it.each([
    ['E2', 82.41],
    ['A2', 110.0],
    ['E4', 329.63],
    ['A4', 440.0],
    ['E6', 1318.51],
  ])('detects a pure %s sine within 5 cents', (_name, freq) => {
    const buf = sine(freq, WINDOW / SAMPLE_RATE)
    const result = yin(buf, SAMPLE_RATE)
    expect(result.freq).toBeGreaterThan(0)
    expect(Math.abs(centsBetween(result.freq, freq))).toBeLessThanOrEqual(5)
  })

  it('detects C7 through the full chain: YIN coarse estimate corrected by spectrum cross-check', () => {
    const freq = 2093.0
    const buf = sine(freq, WINDOW / SAMPLE_RATE)
    const coarse = yin(buf, SAMPLE_RATE)
    expect(coarse.freq).toBeGreaterThan(0)
    const refined = refinePitchWithSpectrum(coarse.freq, spectrumOf(buf), SAMPLE_RATE, WINDOW)
    expect(Math.abs(centsBetween(refined.freq, freq))).toBeLessThanOrEqual(5)
  })

  it.each([
    ['E2', 82.41],
    ['A2', 110.0],
    ['G3', 196.0],
  ])('detects the fundamental of a harmonic-rich %s guitar tone', (_name, freq) => {
    const buf = guitarString(freq, WINDOW / SAMPLE_RATE)
    const result = yin(buf, SAMPLE_RATE)
    expect(result.freq).toBeGreaterThan(0)
    expect(Math.abs(centsBetween(result.freq, freq))).toBeLessThanOrEqual(10)
  })

  it('reports silence as unvoiced', () => {
    const result = yin(new Float32Array(WINDOW), SAMPLE_RATE)
    expect(result.freq).toBe(0)
    expect(result.probability).toBe(0)
  })

  it('reports noise as unvoiced', () => {
    const buf = new Float32Array(WINDOW)
    let seed = 12345
    for (let i = 0; i < buf.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      buf[i] = ((seed / 0x7fffffff) * 2 - 1) * 0.3
    }
    const result = yin(buf, SAMPLE_RATE)
    expect(result.freq).toBe(0)
  })

  it('rejects pitches outside the search range', () => {
    const buf = sine(40, WINDOW / SAMPLE_RATE)
    expect(yin(buf, SAMPLE_RATE).freq).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import { FFT, hannWindow } from '../src/dsp/fft'
import { refinePitchWithSpectrum } from '../src/dsp/refine'
import { centsBetween, midiToFreq } from '../src/dsp/notes'
import { yin } from '../src/dsp/pitch'

const SAMPLE_RATE = 16000
const FFT_SIZE = 8192

const fft = new FFT(FFT_SIZE)
const window = hannWindow(FFT_SIZE)

function spectrumOf(samples: Float32Array): Float64Array {
  const mag = new Float64Array(FFT_SIZE >> 1)
  fft.magnitudes(samples, window, mag)
  return mag
}

function tone(freq: number, n = FFT_SIZE, amp = 0.4): Float32Array {
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SAMPLE_RATE)
  }
  return out
}

describe('refinePitchWithSpectrum', () => {
  it('sharpens a YIN octave-down error at C7 to the true peak', () => {
    const c7 = midiToFreq(96)
    const mag = spectrumOf(tone(c7))

    const coarse = yin(tone(c7), SAMPLE_RATE).freq
    const down = centsBetween(coarse, c7)
    expect(Math.abs(down)).toBeGreaterThan(1100)

    const refined = refinePitchWithSpectrum(coarse, mag, SAMPLE_RATE, FFT_SIZE)
    expect(Math.abs(centsBetween(refined.freq, c7))).toBeLessThanOrEqual(5)
  })

  it('leaves an already-correct estimate essentially unchanged', () => {
    const a4 = 440
    const mag = spectrumOf(tone(a4))
    const refined = refinePitchWithSpectrum(a4, mag, SAMPLE_RATE, FFT_SIZE)
    expect(Math.abs(centsBetween(refined.freq, a4))).toBeLessThanOrEqual(2)
  })

  it('does not jump an octave up on harmonic-rich tones with a strong fundamental', () => {
    const a2 = 110
    const n = FFT_SIZE
    const buf = new Float32Array(n)
    const harmonics = [1, 0.5, 0.33, 0.2]
    for (let i = 0; i < n; i++) {
      let v = 0
      for (let h = 0; h < harmonics.length; h++) {
        v += harmonics[h] * Math.sin((2 * Math.PI * a2 * (h + 1) * i) / SAMPLE_RATE)
      }
      buf[i] = 0.3 * (v / harmonics.reduce((a, b) => a + b, 0))
    }
    const mag = spectrumOf(buf)
    const refined = refinePitchWithSpectrum(a2, mag, SAMPLE_RATE, FFT_SIZE)
    expect(Math.abs(centsBetween(refined.freq, a2))).toBeLessThanOrEqual(10)
  })

  it('passes through silence and zero input', () => {
    const mag = new Float64Array(FFT_SIZE >> 1)
    expect(refinePitchWithSpectrum(0, mag, SAMPLE_RATE, FFT_SIZE).freq).toBe(0)
    expect(refinePitchWithSpectrum(440, mag, SAMPLE_RATE, FFT_SIZE).freq).toBe(440)
  })
})

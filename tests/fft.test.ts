import { describe, expect, it } from 'vitest'
import { FFT, hannWindow } from '../src/dsp/fft'

function naiveDftMagnitude(input: number[], k: number): number {
  let re = 0
  let im = 0
  for (let n = 0; n < input.length; n++) {
    const angle = (-2 * Math.PI * k * n) / input.length
    re += input[n] * Math.cos(angle)
    im += input[n] * Math.sin(angle)
  }
  return Math.hypot(re, im)
}

describe('FFT', () => {
  it('matches a naive DFT on a random signal', () => {
    const size = 256
    const fft = new FFT(size)
    const re = new Float64Array(size)
    const im = new Float64Array(size)
    const input: number[] = []
    for (let i = 0; i < size; i++) {
      const v = Math.sin(i * 0.13) + 0.4 * Math.cos(i * 0.7 + 1) + (i % 5) * 0.01
      input.push(v)
      re[i] = v
    }
    fft.transform(re, im)
    for (const k of [1, 3, 10, 42, 100]) {
      const expected = naiveDftMagnitude(input, k)
      expect(Math.hypot(re[k], im[k])).toBeCloseTo(expected, 6)
    }
  })

  it('finds the peak bin of a pure sine', () => {
    const size = 4096
    const sampleRate = 16000
    const freq = 440
    const samples = new Float64Array(size)
    for (let i = 0; i < size; i++) {
      samples[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate)
    }
    const fft = new FFT(size)
    const out = new Float64Array(size >> 1)
    fft.magnitudes(samples, hannWindow(size), out)
    const peakBin = out.indexOf(Math.max(...out))
    const peakFreq = (peakBin * sampleRate) / size
    expect(Math.abs(peakFreq - freq)).toBeLessThan(8)
  })

  it('rejects non power-of-two sizes', () => {
    expect(() => new FFT(1000)).toThrow()
  })
})

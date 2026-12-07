import { describe, expect, it } from 'vitest'
import { floatToS16le, Resampler } from '../src/phone-mic'

describe('floatToS16le', () => {
  it('encodes little-endian signed 16-bit samples', () => {
    const out = floatToS16le(new Float32Array([0, 0.5, -0.5, 1, -1]))
    expect(out).toHaveLength(10)
    const read = (i: number) => {
      let v = out[2 * i] | (out[2 * i + 1] << 8)
      if (v >= 0x8000) v -= 0x10000
      return v
    }
    expect(read(0)).toBe(0)
    expect(read(1)).toBeCloseTo(16384, -2)
    expect(read(2)).toBeCloseTo(-16384, -2)
    expect(read(3)).toBe(32767)
    expect(read(4)).toBe(-32767)
  })

  it('clamps out-of-range values', () => {
    const out = floatToS16le(new Float32Array([2, -2]))
    let hi = out[0] | (out[1] << 8)
    expect(hi).toBe(0x7fff)
    let lo = out[2] | (out[3] << 8)
    if (lo >= 0x8000) lo -= 0x10000
    expect(lo).toBe(-32767)
  })
})

describe('Resampler', () => {
  it('produces roughly the right number of samples per chunk', () => {
    const r = new Resampler(48000, 16000)
    let produced = 0
    for (let i = 0; i < 20; i++) produced += r.push(new Float32Array(4800)).length
    expect(produced).toBeGreaterThan(20 * 1600 - 5)
    expect(produced).toBeLessThan(20 * 1600 + 5)
  })

  it('passes constant signals through unchanged', () => {
    const r = new Resampler(48000, 16000)
    const out = r.push(new Float32Array(960).fill(0.25))
    for (const v of out) expect(v).toBeCloseTo(0.25, 6)
  })

  it('preserves a slow ramp without discontinuities', () => {
    const r = new Resampler(48000, 16000)
    let last = 0
    let maxJump = 0
    for (let c = 0; c < 10; c++) {
      const input = new Float32Array(480)
      for (let i = 0; i < input.length; i++) input[i] = (c * 480 + i) / 100000
      const out = r.push(input)
      for (const v of out) {
        maxJump = Math.max(maxJump, Math.abs(v - last))
        last = v
      }
    }
    expect(maxJump).toBeLessThan(0.0005)
  })

  it('resamples a sine with frequency preserved', () => {
    const rate = 48000
    const freq = 220
    const input = new Float32Array(rate)
    for (let i = 0; i < input.length; i++) input[i] = Math.sin((2 * Math.PI * freq * i) / rate)
    const r = new Resampler(rate, 16000)
    const chunks: number[] = []
    for (let i = 0; i < input.length; i += 4096) {
      for (const v of r.push(input.subarray(i, i + 4096))) chunks.push(v)
    }
    let crossings = 0
    for (let i = 1; i < chunks.length; i++) {
      if (chunks[i - 1] < 0 && chunks[i] >= 0) crossings++
    }
    const duration = input.length / rate
    const measuredFreq = crossings / duration
    expect(Math.abs(measuredFreq - freq)).toBeLessThan(2)
  })
})

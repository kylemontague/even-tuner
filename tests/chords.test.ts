import { describe, expect, it } from 'vitest'
import { FFT, hannWindow } from '../src/dsp/fft'
import { chromaFromMagnitudes, ChromaSmoother } from '../src/dsp/chroma'
import { topChords } from '../src/dsp/chords'
import { centsBetween, midiToFreq } from '../src/dsp/notes'
import { AudioPipeline } from '../src/audio/pipeline'

const SAMPLE_RATE = 16000
const FFT_SIZE = 8192

function tone(freq: number, n: number, amp: number, phase = 0): Float32Array {
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    out[i] = amp * Math.sin((2 * Math.PI * freq * i) / SAMPLE_RATE + phase)
  }
  return out
}

function mix(voices: Float32Array[]): Float32Array {
  const out = new Float32Array(voices[0].length)
  for (const v of voices) {
    for (let i = 0; i < out.length; i++) out[i] += v[i]
  }
  return out
}

function chromaOf(buf: Float32Array): Float64Array {
  const fft = new FFT(FFT_SIZE)
  const mag = new Float64Array(FFT_SIZE >> 1)
  fft.magnitudes(buf, hannWindow(FFT_SIZE), mag)
  return chromaFromMagnitudes(mag, SAMPLE_RATE, FFT_SIZE)
}

function chordBuf(midis: number[], amp = 0.12): Float32Array {
  const n = FFT_SIZE
  return mix(
    midis.map((m, i) => {
      const f = midiToFreq(m)
      const voices = [tone(f, n, amp), tone(f * 2, n, amp * 0.4), tone(f * 3, n, amp * 0.15)]
      return mix(voices).map((v, j) => v * Math.exp(-((i + 1) * j) / (n * 40)))
    }),
  )
}

describe('chroma', () => {
  it('peaks on the pitch class of a pure tone', () => {
    const chroma = chromaOf(tone(440, FFT_SIZE, 0.5))
    const peak = chroma.indexOf(Math.max(...chroma))
    expect(peak).toBe(9)
    let sum = 0
    for (const v of chroma) sum += v
    expect(sum).toBeCloseTo(1, 6)
  })

  it('smooths over frames and keeps memory of past input', () => {
    const smoother = new ChromaSmoother()
    const a = chromaOf(tone(440, FFT_SIZE, 0.5))
    const s1 = smoother.push(a)
    expect(s1[9]).toBeCloseTo(a[9], 6)
    const silence = new Float64Array(12)
    const s2 = smoother.push(silence)
    expect(s2[9]).toBeGreaterThan(0)
    expect(s2[9]).toBeLessThan(a[9])
  })
})

describe('chord matching', () => {
  it.each([
    ['C major', 'C', [60, 64, 67]],
    ['A minor', 'Am', [57, 60, 64]],
    ['G major', 'G', [55, 59, 62]],
    ['E7', 'E7', [52, 56, 59, 62]],
    ['A power chord', 'A5', [45, 52]],
  ])('identifies %s', (_label, expected, midis) => {
    const chroma = chromaOf(chordBuf(midis as number[]))
    const [best] = topChords(chroma, 1)
    expect(best?.name).toBe(expected)
  })

  it('returns nothing for silence', () => {
    expect(topChords(new Float64Array(12), 1)).toEqual([])
  })
})

describe('AudioPipeline', () => {
  it('emits pitch from monophonic PCM s16le frames', () => {
    let last: { pitch: number; chords: { name: string }[] } | null = null
    const pipeline = new AudioPipeline(frame => {
      last = frame
    })

    const n = FFT_SIZE
    const buf = new Float32Array(n)
    const harmonics = [1, 0.5, 0.33, 0.2]
    const freq = midiToFreq(57)
    for (let i = 0; i < n; i++) {
      let v = 0
      for (let h = 0; h < harmonics.length; h++) {
        v += harmonics[h] * Math.sin((2 * Math.PI * freq * (h + 1) * i) / SAMPLE_RATE)
      }
      buf[i] = 0.3 * (v / harmonics.reduce((a, b) => a + b, 0))
    }

    const pcm = new Uint8Array(buf.length * 2)
    for (let i = 0; i < buf.length; i++) {
      const s = Math.round(buf[i] * 32767)
      pcm[2 * i] = s & 0xff
      pcm[2 * i + 1] = (s >> 8) & 0xff
    }

    for (let offset = 0; offset < pcm.length; offset += 960) {
      pipeline.pushPcm(pcm.subarray(offset, Math.min(offset + 960, pcm.length)))
    }

    expect(last).not.toBeNull()
    expect(last!.pitch).toBeGreaterThan(0)
    expect(Math.abs(centsBetween(last!.pitch, freq))).toBeLessThanOrEqual(10)
  })

  it('emits chord names from polyphonic PCM s16le frames', () => {
    let last: { pitch: number; chords: { name: string }[] } | null = null
    const pipeline = new AudioPipeline(frame => {
      last = frame
    })

    const buf = chordBuf([57, 60, 64], 0.2)
    const pcm = new Uint8Array(buf.length * 2)
    for (let i = 0; i < buf.length; i++) {
      const v = Math.max(-1, Math.min(1, buf[i]))
      const s = Math.round(v * 32767)
      pcm[2 * i] = s & 0xff
      pcm[2 * i + 1] = (s >> 8) & 0xff
    }

    for (let offset = 0; offset < pcm.length; offset += 960) {
      pipeline.pushPcm(pcm.subarray(offset, Math.min(offset + 960, pcm.length)))
    }

    expect(last).not.toBeNull()
    expect(last!.chords[0]?.name).toBe('Am')
  })
})

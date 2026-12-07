export function floatToS16le(input: Float32Array): Uint8Array {
  const out = new Uint8Array(input.length * 2)
  for (let i = 0; i < input.length; i++) {
    const clamped = Math.max(-1, Math.min(1, input[i]))
    const v = Math.round(clamped * 32767)
    out[2 * i] = v & 0xff
    out[2 * i + 1] = (v >> 8) & 0xff
  }
  return out
}

export class Resampler {
  private frac = 0

  constructor(
    private readonly fromRate: number,
    private readonly toRate = 16000,
  ) {}

  push(input: Float32Array): Float32Array {
    const step = this.fromRate / this.toRate
    const out: number[] = []
    let p = this.frac
    while (p < input.length) {
      const i = Math.floor(p)
      const j = Math.min(i + 1, input.length - 1)
      const f = p - i
      out.push(input[i] + (input[j] - input[i]) * f)
      p += step
    }
    this.frac = p - input.length
    return new Float32Array(out)
  }
}

export interface PhoneMicHandle {
  stop(): void
}

export async function startPhoneMic(onPcm: (pcm: Uint8Array) => void): Promise<PhoneMicHandle | null> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    const ctx = new AudioContext()
    await ctx.resume()
    const source = ctx.createMediaStreamSource(stream)
    const processor = ctx.createScriptProcessor(4096, 1, 1)
    const resampler = new Resampler(ctx.sampleRate)
    processor.onaudioprocess = event => {
      const chunk = resampler.push(event.inputBuffer.getChannelData(0))
      if (chunk.length > 0) onPcm(floatToS16le(chunk))
    }
    const mute = ctx.createGain()
    mute.gain.value = 0
    source.connect(processor)
    processor.connect(mute)
    mute.connect(ctx.destination)
    return {
      stop: () => {
        processor.onaudioprocess = null
        processor.disconnect()
        source.disconnect()
        mute.disconnect()
        void ctx.close()
        stream.getTracks().forEach(t => t.stop())
      },
    }
  } catch {
    return null
  }
}

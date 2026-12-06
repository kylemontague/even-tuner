export class FFT {
  readonly size: number
  private readonly cosTable: Float64Array
  private readonly sinTable: Float64Array
  private readonly reverse: Uint32Array

  constructor(size: number) {
    if (size < 2 || (size & (size - 1)) !== 0) {
      throw new Error(`FFT size must be a power of two, got ${size}`)
    }
    this.size = size
    this.cosTable = new Float64Array(size / 2)
    this.sinTable = new Float64Array(size / 2)
    for (let i = 0; i < size / 2; i++) {
      this.cosTable[i] = Math.cos((-2 * Math.PI * i) / size)
      this.sinTable[i] = Math.sin((-2 * Math.PI * i) / size)
    }
    this.reverse = new Uint32Array(size)
    let bits = 0
    while (1 << bits < size) bits++
    for (let i = 0; i < size; i++) {
      let r = 0
      for (let b = 0; b < bits; b++) {
        if (i & (1 << b)) r |= 1 << (bits - 1 - b)
      }
      this.reverse[i] = r
    }
  }

  transform(re: Float64Array, im: Float64Array): void {
    const n = this.size
    for (let i = 0; i < n; i++) {
      const j = this.reverse[i]
      if (j > i) {
        let t = re[i]
        re[i] = re[j]
        re[j] = t
        t = im[i]
        im[i] = im[j]
        im[j] = t
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1
      const step = n / len
      for (let i = 0; i < n; i += len) {
        for (let j = 0; j < half; j++) {
          const k = j * step
          const c = this.cosTable[k]
          const s = this.sinTable[k]
          const a = i + j
          const b = a + half
          const tre = re[b] * c - im[b] * s
          const tim = re[b] * s + im[b] * c
          re[b] = re[a] - tre
          im[b] = im[a] - tim
          re[a] += tre
          im[a] += tim
        }
      }
    }
  }

  magnitudes(samples: Float32Array | Float64Array, window: Float64Array, out: Float64Array): void {
    const n = this.size
    const re = new Float64Array(n)
    const im = new Float64Array(n)
    const count = Math.min(samples.length, n)
    for (let i = 0; i < count; i++) re[i] = samples[i] * window[i]
    this.transform(re, im)
    const bins = Math.min(out.length, n >> 1)
    for (let i = 0; i < bins; i++) {
      out[i] = Math.hypot(re[i], im[i])
    }
  }
}

export function hannWindow(size: number): Float64Array {
  const w = new Float64Array(size)
  for (let i = 0; i < size; i++) {
    w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)
  }
  return w
}

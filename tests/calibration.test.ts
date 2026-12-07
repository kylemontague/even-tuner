import { describe, expect, it } from 'vitest'
import { SyncCalibration, calibrationPlan } from '../src/calibration'

describe('SyncCalibration', () => {
  it('reports empty before samples', () => {
    expect(new SyncCalibration().report()).toEqual({ count: 0, meanMs: null, minMs: null, maxMs: null })
  })

  it('computes mean, min and max', () => {
    const c = new SyncCalibration()
    for (const v of [10, 20, 30, 40]) c.record(v)
    expect(c.report()).toEqual({ count: 4, meanMs: 25, minMs: 10, maxMs: 40 })
  })

  it('ignores non-finite samples', () => {
    const c = new SyncCalibration()
    c.record(Number.NaN)
    c.record(Infinity)
    c.record(12.34)
    expect(c.report().count).toBe(1)
    expect(c.report().meanMs).toBe(12.3)
  })

  it('reset clears samples', () => {
    const c = new SyncCalibration()
    c.record(5)
    c.reset()
    expect(c.report().count).toBe(0)
  })
})

describe('calibrationPlan', () => {
  it('produces evenly spaced pulse offsets', () => {
    expect(calibrationPlan(4, 500)).toEqual([0, 500, 1000, 1500])
    expect(calibrationPlan()).toHaveLength(6)
  })
})

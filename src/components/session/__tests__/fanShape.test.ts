import { describe, expect, it } from 'vitest'
import { fanShape } from '../ToolFan'

describe('tool fan shape', () => {
  const W = 390, H = 844
  it('opens upward in a half circle by default', () => {
    expect(fanShape(200, 500, W, H)).toEqual({ a0: 180, a1: 360, r: 118 })
  })
  it('a quarter circle in a corner, opening away from it', () => {
    expect(fanShape(W - 40, H - 40, W, H)).toEqual({ a0: 180, a1: 270, r: 168 })
    expect(fanShape(40, 40, W, H)).toEqual({ a0: 0, a1: 90, r: 168 })
  })
  it('a half circle away from a side edge', () => {
    expect(fanShape(W - 40, 400, W, H)).toEqual({ a0: 90, a1: 270, r: 118 })
    expect(fanShape(40, 400, W, H)).toEqual({ a0: -90, a1: 90, r: 118 })
  })
})

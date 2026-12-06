import { beforeEach, describe, expect, it } from 'vitest'
import { usePieceTimer } from '../pieceTimerStore'

const t = () => usePieceTimer.getState()

describe('piece timer', () => {
  beforeEach(() => t().reset())

  it('counts one piece from the moment it is picked', () => {
    t().begin(['a'], 0)
    expect(t().secondsAt(300)).toEqual({ a: 300 })
  })

  it('switching banks the time so far and starts the new piece', () => {
    t().begin(['a'], 0)
    t().switchTo(['b'], 120)
    expect(t().secondsAt(300)).toEqual({ a: 120, b: 180 })
  })

  it('time with several pieces picked is shared evenly', () => {
    t().begin(['a', 'b'], 0)
    t().switchTo(['a'], 200)
    expect(t().secondsAt(300)).toEqual({ a: 200, b: 100 })
  })

  it('no piece picked counts toward none', () => {
    t().begin([], 0)
    t().switchTo(['a'], 100)
    expect(t().secondsAt(160)).toEqual({ a: 60 })
  })
})

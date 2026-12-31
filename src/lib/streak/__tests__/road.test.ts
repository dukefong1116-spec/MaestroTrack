import { describe, expect, it } from 'vitest'
import { roadStops, roadLayout, labelSpot, ROAD_HALF } from '../road'
import { nextGoals } from '@/lib/onboarding/catalog'

describe('roadStops', () => {
  it('steps evenly: 1s, 2s, 5s, 10s for a 50-day stretch', () => {
    expect(roadStops(1, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(roadStops(1, 14)).toEqual([1, 2, 4, 6, 8, 10, 12, 14])
    expect(roadStops(1, 30)).toEqual([1, 5, 10, 15, 20, 25, 30])
    expect(roadStops(1, 50)).toEqual([1, 10, 20, 30, 40, 50])
    expect(roadStops(7, 14)).toEqual([7, 8, 9, 10, 11, 12, 13, 14])
    expect(roadStops(30, 50)).toEqual([30, 35, 40, 45, 50])
    expect(roadStops(50, 100)).toEqual([50, 60, 70, 80, 90, 100])
  })
  it('skips a round number right next to the start', () => {
    expect(roadStops(14, 30)).toEqual([14, 20, 25, 30])
  })
})

describe('roadLayout', () => {
  it('keeps every label clear of the road', () => {
    for (const n of [4, 6, 8, 11]) {
      const r = roadLayout(n)
      r.points.slice(0, -1).forEach(([x, y]) => {
        const { x: lx, top } = labelSpot(x, y, 40, 15, r.samples)
        expect(Math.hypot(lx - x, top - y)).toBeLessThan(90)
        for (const [sx, sy] of r.samples) {
          const dx = Math.max(lx - 20 - sx, 0, sx - lx - 20)
          const dy = Math.max(top - sy, 0, sy - top - 15)
          expect(Math.hypot(dx, dy)).toBeGreaterThan(ROAD_HALF + 6)
        }
      })
    }
  })
  it('measures the way along the road at each stop', () => {
    const r = roadLayout(6)
    expect(r.at[0]).toBe(0)
    expect(r.at[5]).toBeCloseTo(1)
    expect(r.at[2]).toBeGreaterThan(r.at[1])
  })
})

describe('nextGoals', () => {
  it('never offers a goal more than 50 days ahead', () => {
    expect(nextGoals(0).map((g) => g.days)).toEqual([7, 14, 30, 50])
    expect(nextGoals(7).map((g) => g.days)).toEqual([14, 30, 50])
    expect(nextGoals(30).map((g) => g.days)).toEqual([50])
    expect(nextGoals(50).map((g) => g.days)).toEqual([100])
    expect(nextGoals(100).map((g) => g.days)).toEqual([150])
    expect(nextGoals(150).map((g) => g.days)).toEqual([200])
  })
})

import { describe, expect, it } from 'vitest'
import { INSTRUMENT_GROUPS, findInstruments, instrumentFields } from '../catalog'
import { instrumentArt } from '../instrumentArt'

const all = INSTRUMENT_GROUPS.flatMap((g) => g.items)
const found = (q: string) => findInstruments(q).flatMap((g) => g.items.map((i) => i.id))

describe('the instrument picker', () => {
  it('lists each instrument once, each with its own picture', () => {
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length)
    const art = all.map((i) => instrumentArt(i.id))
    expect(new Set(art).size).toBe(all.length)
    art.forEach((a) => expect(decodeURIComponent(a)).not.toMatch(/undefined|NaN/))
  })

  it('finds an instrument by name, by another word for it, or by its group', () => {
    expect(found('')).toHaveLength(all.length)
    expect(found('ERHU ')).toEqual(['erhu'])
    expect(found('古筝')).toEqual(['guzheng'])
    expect(found('cajón')).toEqual(['cajon'])
    expect(found('pan-flute')).toEqual(['pan-flute'])
    expect(found('sax')).toEqual(['saxophone'])
    expect(found('brass')).toContain('tuba')
    expect(found('hurdy gurdy')).toEqual([])
  })

  it('saves the new ones by name, and the old ones by type', () => {
    expect(instrumentFields(['erhu', 'piano'])).toEqual({ instrument: 'other', instrumentName: 'Erhu', instruments: ['Erhu', 'Piano'] })
    expect(instrumentFields(['violin'])).toEqual({ instrument: 'violin', instruments: ['Violin'] })
  })
})

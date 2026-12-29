import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/firebase/config', () => ({ auth: {}, loadStorage: vi.fn() }))
vi.mock('@/lib/firebase/friends', () => ({ deleteFriendMessage: vi.fn(), sendFriendMessage: vi.fn(), unshareTake: vi.fn(async () => {}) }))
const { unsend, withoutPlace } = await import('../media')
const { unshareTake } = await import('@/lib/firebase/friends')

const box = (type: string, body: string) => {
  const b = new Uint8Array(8 + body.length)
  new DataView(b.buffer).setUint32(0, b.length)
  for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i)
  for (let i = 0; i < body.length; i++) b[8 + i] = body.charCodeAt(i)
  return b
}
const read = async (b: Blob) => new TextDecoder('latin1').decode(await b.arrayBuffer())

describe('withoutPlace', () => {
  const place = '+37.3349-122.0090+010.000/'
  for (const [name, parts] of Object.entries({
    'moov last, as an iPhone writes it': [box('ftyp', 'qt  '), box('mdat', `film ${place}`), box('moov', `\xFFudta${place}end`)],
    'moov first': [box('ftyp', 'mp42'), box('moov', `\xFFudta${place}end`), box('mdat', `film ${place}`)],
  })) {
    it(name, async () => {
      const before = new Blob(parts)
      const after = await withoutPlace(before, 'mov')
      expect(after.size).toBe(before.size)
      expect(after.type).toBe('video/quicktime')
      // Only the place in moov changes; the film itself is left alone.
      expect(await read(after)).toBe((await read(before)).replace(`udta${place}`, 'udta+00.0000-000.0000+000.000/'))
    })
  }
  it('leaves anything without a moov, or cut short, as it was', async () => {
    for (const b of [new Blob(['hello']), new Blob([box('mdat', 'x')]), new Blob([])]) expect(await withoutPlace(b, 'mp4')).toBe(b)
  })
})

describe('unsend', () => {
  const take = (id: string) => ({ id, from: 'ben', kind: 'take' as const, takeId: 't1', createdAt: 'x' })
  it('takes a recording back, unless it is still in the chat', async () => {
    await unsend('ana_ben', take('a'), [take('a'), take('b')])
    expect(unshareTake).not.toHaveBeenCalled()
    await unsend('ana_ben', take('b'), [take('b')])
    expect(unshareTake).toHaveBeenCalledWith('t1', 'ana')
  })
})

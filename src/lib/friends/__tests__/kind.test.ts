import { describe, expect, it } from 'vitest'
import { mask, rude } from '../kind'

describe('keeping friend chat kind', () => {
  it('catches rude words, disguised ones and phrases', () => {
    for (const t of ['f*ck this', 'sh1t', 'you are a B1TCH', 'wtf bro', 'Kill   Yourself', '你是傻逼', 'sexy']) expect(rude(t), t).toBe(true)
  })
  it('lets ordinary words through', () => {
    for (const t of ['hello class', 'Scunthorpe', 'assess the passage', 'Sussex', 'cockatoo', 'Great job!', '我爱你', '']) expect(rude(t), t).toBe(false)
  })
  it('masks only the rude part', () => {
    expect(mask('hey you are a b1tch lol')).toBe('hey you are a •••• lol')
    expect(mask('please go die now')).toBe('please •••• now')
    expect(mask('Great practice today!')).toBe('Great practice today!')
    expect(mask(undefined)).toBe(undefined)
  })
})

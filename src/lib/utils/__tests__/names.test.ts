import { describe, expect, it } from 'vitest'
import { teacherCallName } from '../names'
import { instrumentLabel } from '../instruments'

describe('teacherCallName', () => {
  it('keeps a title with the surname', () => {
    expect(teacherCallName('Ms. Rivera')).toBe('Ms. Rivera')
    expect(teacherCallName('Dr Chen Li')).toBe('Dr Chen')
    expect(teacherCallName('mrs. Okafor')).toBe('mrs. Okafor')
  })
  it('uses the first name otherwise', () => {
    expect(teacherCallName('Kevin Fong')).toBe('Kevin')
    expect(teacherCallName('  Ana  ')).toBe('Ana')
    expect(teacherCallName('Ms.')).toBe('Ms.')
  })
  it('is undefined with no name', () => {
    expect(teacherCallName(undefined)).toBeUndefined()
    expect(teacherCallName('  ')).toBeUndefined()
  })
})

describe('instrumentLabel', () => {
  it('names a stored id', () => expect(instrumentLabel('violin')).toBe('Violin'))
  it('prefers a typed name', () => expect(instrumentLabel('other', 'Erhu')).toBe('Erhu'))
  it('keeps a name it does not know', () => expect(instrumentLabel('Cello')).toBe('Cello'))
  it('is undefined with nothing', () => expect(instrumentLabel(undefined)).toBeUndefined())
})

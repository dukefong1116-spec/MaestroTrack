import { describe, expect, it } from 'vitest'
import { ageOn, birthdayOf, childEmail, isBirthday, isChildEmail, isUnder13, turns13 } from '../age'

const TODAY = '2026-12-26'

describe('ages', () => {
  it('13 on the day itself, not the day before', () => {
    expect(isUnder13('2013-12-27', TODAY)).toBe(true)
    expect(isUnder13('2013-12-26', TODAY)).toBe(false)
    expect(turns13('2013-12-27')).toBe('2026-12-27')
  })
  it('born on 29 February: 13 on 1 March', () => {
    expect(isUnder13('2016-02-29', '2029-02-28')).toBe(true)
    expect(isUnder13('2016-02-29', '2029-03-01')).toBe(false)
  })
  it('counts years', () => {
    expect(ageOn('2015-12-26', TODAY)).toBe(11)
    expect(ageOn('2015-12-27', TODAY)).toBe(10)
  })
  it('refuses days that do not exist, are ahead, or are nobody’s', () => {
    expect(birthdayOf(2015, 2, 30, TODAY)).toBeNull()
    expect(birthdayOf(2027, 1, 1, TODAY)).toBeNull()
    expect(birthdayOf(1900, 1, 1, TODAY)).toBeNull()
    expect(birthdayOf(2015, 3, 4, TODAY)).toBe('2015-03-04')
    expect(isBirthday('2015-3-4', TODAY)).toBe(false)
    expect(isBirthday(null, TODAY)).toBe(false)
  })
  it('stand-in addresses', () => {
    expect(childEmail('Mia_Plays')).toBe('mia_plays@child.femataus.com')
    expect(isChildEmail('MIA@Child.Femataus.com')).toBe(true)
    expect(isChildEmail('mia@femataus.com')).toBe(false)
  })
})

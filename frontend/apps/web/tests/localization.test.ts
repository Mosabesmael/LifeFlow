import { describe, expect, it } from 'vitest'
import { ar, calendarDate, en, languageOf } from '@lifeflow/localization'

describe('shared localization', () => {
  it('provides every English label in Arabic and recognizes regional Arabic', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort())
    expect(Object.values(ar).every(Boolean)).toBe(true)
    expect(languageOf('ar-EG')).toBe('ar')
  })

  it('formats a calendar date without shifting the date across time zones', () => {
    expect(calendarDate('2026-11-26', 'en-US')).toMatch(/Nov 26, 2026/)
  })
})

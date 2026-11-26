import { describe, expect, it } from 'vitest'
import {
  calculateIslamicSchedule, civilHijri, defaultIslamicSettings, prayerLocalDay, shiftPrayerDate, validPrayerDate
} from '@lifeflow/api-client/islamic'

describe('offline Islamic calendar', () => {
  it('calculates Cairo sunrise, transit and sunset near US Naval Observatory results', () => {
    const schedule = calculateIslamicSchedule('2026-03-21', defaultIslamicSettings)
    const { sunrise, dhuhr, maghrib } = schedule.times
    const minutes = (value: string | null) => new Date(value!).getUTCHours() * 60 + new Date(value!).getUTCMinutes()
    // Cairo International is approximately 16 km away. Published values with UTC+2 converted to UTC.
    expect(Math.abs(minutes(sunrise) - 237)).toBeLessThanOrEqual(4)
    expect(Math.abs(minutes(dhuhr) - 602)).toBeLessThanOrEqual(4)
    expect(Math.abs(minutes(maghrib) - 966)).toBeLessThanOrEqual(4)
    expect(schedule.qiblaDegrees).toBeCloseTo(136.1, 0)
  })

  it('supports manual adjustments, regional methods and Hanafi Asr', () => {
    const day = '2026-03-20'
    const standard = calculateIslamicSchedule(day, defaultIslamicSettings)
    const adjusted = calculateIslamicSchedule(day, {
      ...defaultIslamicSettings, asrSchool: 'hanafi', offsets: { ...defaultIslamicSettings.offsets, fajr: 5 }
    })
    const alternate = calculateIslamicSchedule(day, { ...defaultIslamicSettings, method: 'northAmerica' })
    expect(adjusted.times.asr! > standard.times.asr!).toBe(true)
    expect(alternate.times.fajr! > standard.times.fajr!).toBe(true)
    expect(Date.parse(adjusted.times.fajr!) - Date.parse(standard.times.fajr!)).toBe(5 * 60000)
  })

  it('aligns the local day across the international date line and daylight saving changes', () => {
    const day = '2026-11-01'
    const honolulu = calculateIslamicSchedule(day, {
      ...defaultIslamicSettings, location: { city: 'Honolulu', latitude: 21.3069, longitude: -157.8583, timeZone: 'Pacific/Honolulu' }
    })
    const newYork = calculateIslamicSchedule(day, {
      ...defaultIslamicSettings, location: { city: 'New York', latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York' }
    })
    expect(prayerLocalDay(new Date(honolulu.times.maghrib!), honolulu.timeZone)).toBe(day)
    expect(new Date(honolulu.times.maghrib!).toISOString().slice(0, 10)).toBe(shiftPrayerDate(day, 1))
    expect(prayerLocalDay(new Date(newYork.times.fajr!), newYork.timeZone)).toBe(day)
  })

  it('handles polar days, a civil Hijri adjustment and explicit Ramadan ranges', () => {
    const polar = calculateIslamicSchedule('2026-06-21', {
      ...defaultIslamicSettings, location: { city: 'Tromsø', latitude: 69.6492, longitude: 18.9553, timeZone: 'Europe/Oslo' }
    })
    expect(polar.times.sunrise).toBeNull()
    expect(polar.times.maghrib).toBeNull()
    expect(civilHijri('0622-07-19')).toEqual({ year: 1, month: 1, day: 1 })
    expect(civilHijri('2026-03-20', -1)).toEqual(civilHijri('2026-03-19'))
    const ramadan = { ...defaultIslamicSettings.ramadan, enabled: true, startsOn: '2026-02-18', endsOn: '2026-03-19' }
    expect(calculateIslamicSchedule('2026-03-19', { ...defaultIslamicSettings, ramadan }).ramadanActive).toBe(true)
    expect(calculateIslamicSchedule('2026-03-20', { ...defaultIslamicSettings, ramadan }).ramadanActive).toBe(false)
    expect(validPrayerDate('2026-02-30')).toBe(false)
  })
})

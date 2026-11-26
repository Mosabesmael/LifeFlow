import type { IslamicLocation, IslamicSchedule, IslamicSettings, PrayerMethod, PrayerMoment } from './islamic'

export const prayerCities = [
  { city: 'Cairo', latitude: 30.0444, longitude: 31.2357, timeZone: 'Africa/Cairo' },
  { city: 'Alexandria', latitude: 31.2001, longitude: 29.9187, timeZone: 'Africa/Cairo' },
  { city: 'Makkah', latitude: 21.3891, longitude: 39.8579, timeZone: 'Asia/Riyadh' },
  { city: 'Dubai', latitude: 25.2048, longitude: 55.2708, timeZone: 'Asia/Dubai' },
  { city: 'Istanbul', latitude: 41.0082, longitude: 28.9784, timeZone: 'Europe/Istanbul' },
  { city: 'London', latitude: 51.5074, longitude: -0.1278, timeZone: 'Europe/London' },
  { city: 'New York', latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York' },
  { city: 'Karachi', latitude: 24.8607, longitude: 67.0011, timeZone: 'Asia/Karachi' },
  { city: 'Jakarta', latitude: -6.2088, longitude: 106.8456, timeZone: 'Asia/Jakarta' }
] satisfies IslamicLocation[]

export const defaultIslamicSettings: IslamicSettings = {
  location: prayerCities[0], method: 'egyptian', asrSchool: 'standard', hijriAdjustment: 0, reminders: [],
  offsets: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
  ramadan: { enabled: false, startsOn: null, endsOn: null, suhoorReminder: false, iftarReminder: false, suhoorMinutesBeforeFajr: 30 }
}

const dayMs = 86_400_000
const degree = Math.PI / 180
const conventions: Record<PrayerMethod, readonly [fajrAngle: number, ishaAngle: number, ishaMinutes: number]> = {
  egyptian: [19.5, 17.5, 0], muslimWorldLeague: [18, 17, 0], northAmerica: [15, 15, 0],
  karachi: [18, 18, 0], ummAlQura: [18.5, 0, 90]
}

export function prayerLocalDay(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en', {
    calendar: 'gregory', numberingSystem: 'latn', timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
}

export function validPrayerDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '1900-01-01' || date > '2100-12-31') return false
  const time = Date.parse(date)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date
}

export function shiftPrayerDate(date: string, days: number) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10)
}

export function formatPrayerTime(value: string | null, timeZone: string, language: string) {
  return value ? new Intl.DateTimeFormat(language, { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : '—'
}

export function validPrayerLocation(location: IslamicLocation) {
  if (!location.city.trim() || !Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90 ||
      !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180 || !location.timeZone.trim()) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: location.timeZone })
    return true
  } catch { return false }
}

export function calculateIslamicSchedule(date: string, settings: IslamicSettings): IslamicSchedule {
  if (!validPrayerDate(date) || !validPrayerLocation(settings.location)) throw new RangeError('Invalid prayer date or location.')
  const { latitude, longitude, timeZone } = settings.location
  const midnight = Date.parse(date)
  const noonDate = prayerLocalDay(new Date(midnight + noon(midnight, longitude) * 60000), timeZone)
  const solarDay = midnight + midnight - Date.parse(noonDate)
  const [fajrAngle, ishaAngle, ishaMinutes] = conventions[settings.method]
  const latitudeRad = latitude * degree
  const hijri = civilHijri(date, settings.hijriAdjustment)
  const { enabled, startsOn, endsOn } = settings.ramadan
  const ramadanActive = enabled && (startsOn && endsOn ? date >= startsOn && date <= endsOn : hijri.month === 9)
  const dhuhr = noon(solarDay, longitude)
  const crossing = (day: number, angle: (declination: number) => number, before: boolean) =>
    crossingTime(day, longitude, latitudeRad, angle, before)
  const sunrise = crossing(solarDay, () => -0.833, true)
  const maghrib = crossing(solarDay, () => -0.833, false)
  const priorSunset = crossing(solarDay - dayMs, () => -0.833, false) - 1440
  const nextSunrise = crossing(solarDay + dayMs, () => -0.833, true) + 1440
  let fajr = Number.isFinite(sunrise) ? crossing(solarDay, () => -fajrAngle, true) : Number.NaN
  const shadow = settings.asrSchool === 'hanafi' ? 2 : 1
  const asrCandidate = crossing(solarDay,
    declination => Math.atan(1 / (shadow + Math.tan(Math.abs(latitudeRad - declination)))) / degree, false)
  const asr = asrCandidate > dhuhr && asrCandidate < maghrib ? asrCandidate : Number.NaN
  const ramadanInterval = enabled && startsOn ? ramadanActive : hijri.month === 9
  let isha = ishaMinutes > 0 ? maghrib + ishaMinutes + (ramadanInterval ? 30 : 0)
    : Number.isFinite(maghrib) ? crossing(solarDay, () => -ishaAngle, false) : Number.NaN
  if (sunrise > priorSunset) {
    const limit = sunrise - (sunrise - priorSunset) * fajrAngle / 60
    fajr = Math.max(Number.isFinite(fajr) ? fajr : limit, limit)
  }
  if (ishaMinutes === 0 && nextSunrise > maghrib) {
    const limit = maghrib + (nextSunrise - maghrib) * ishaAngle / 60
    isha = Math.min(Number.isFinite(isha) ? isha : limit, limit)
  }
  const time = (minutes: number, moment: PrayerMoment) => Number.isFinite(minutes)
    ? new Date(solarDay + (Math.floor(minutes + 0.5) + settings.offsets[moment]) * 60000).toISOString() : null
  return { date, timeZone, hijri, ramadanActive, qiblaDegrees: qibla(latitude, longitude), times: {
    fajr: time(fajr, 'fajr'), sunrise: time(sunrise, 'sunrise'), dhuhr: time(dhuhr, 'dhuhr'),
    asr: time(asr, 'asr'), maghrib: time(maghrib, 'maghrib'), isha: time(isha, 'isha')
  } }
}

export function civilHijri(date: string, adjustment = 0) {
  const days = (Date.parse(date) - Date.parse('0622-07-19')) / dayMs + adjustment
  const year = Math.floor((30 * days + 10646) / 10631)
  const yearStart = 354 * (year - 1) + Math.floor((3 + 11 * year) / 30)
  const month = Math.max(1, Math.min(12, Math.ceil((days - yearStart - 29) / 29.5) + 1))
  return { year, month, day: days - yearStart - Math.ceil(29.5 * (month - 1)) + 1 }
}

function crossingTime(day: number, longitude: number, latitude: number,
  altitude: (declination: number) => number, before: boolean) {
  let minutes = noon(day, longitude)
  for (let iteration = 0; iteration < 3; iteration++) {
    const { equation, declination } = solar(day, minutes)
    const cosHour = (Math.sin(altitude(declination) * degree) - Math.sin(latitude) * Math.sin(declination))
      / (Math.cos(latitude) * Math.cos(declination))
    if (cosHour < -1 || cosHour > 1 || !Number.isFinite(cosHour)) return Number.NaN
    const angle = Math.acos(cosHour) / degree
    minutes = 720 - 4 * (longitude + (before ? angle : -angle)) - equation
  }
  return minutes
}

function noon(day: number, longitude: number) {
  const candidate = 720 - 4 * longitude
  return candidate - solar(day, candidate).equation
}

function solar(day: number, minutes: number) {
  const year = new Date(day).getUTCFullYear()
  const yearStart = Date.UTC(year, 0, 1)
  const yearDays = (Date.UTC(year + 1, 0, 1) - yearStart) / dayMs
  const fraction = 2 * Math.PI / yearDays * ((day - yearStart) / dayMs + (minutes - 720) / 1440)
  const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(fraction) - 0.032077 * Math.sin(fraction)
    - 0.014615 * Math.cos(2 * fraction) - 0.040849 * Math.sin(2 * fraction))
  const declination = 0.006918 - 0.399912 * Math.cos(fraction) + 0.070257 * Math.sin(fraction)
    - 0.006758 * Math.cos(2 * fraction) + 0.000907 * Math.sin(2 * fraction)
    - 0.002697 * Math.cos(3 * fraction) + 0.00148 * Math.sin(3 * fraction)
  return { equation, declination }
}

function qibla(latitude: number, longitude: number) {
  const kaaba = 21.4225 * degree
  const from = latitude * degree
  const difference = (39.8262 - longitude) * degree
  const east = Math.sin(difference) * Math.cos(kaaba)
  const north = Math.cos(from) * Math.sin(kaaba) - Math.sin(from) * Math.cos(kaaba) * Math.cos(difference)
  if (Math.abs(east) + Math.abs(north) < 1e-10 || Math.abs(latitude) === 90) return null
  return (Math.atan2(east, north) / degree + 360) % 360
}

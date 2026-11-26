import type { ApiClient } from './index'
export * from './IslamicCalendar'
export * from './IslamicCopy'

export const prayerMoments = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const
export const trackedPrayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const
export const prayerMethods = ['egyptian', 'muslimWorldLeague', 'northAmerica', 'karachi', 'ummAlQura'] as const
export const quranKinds = ['reading', 'memorization'] as const
export const quranUnits = ['pages', 'verses', 'minutes'] as const

export type PrayerMoment = typeof prayerMoments[number]
export type TrackedPrayer = typeof trackedPrayers[number]
export type PrayerMethod = typeof prayerMethods[number]
export type IslamicLocation = { city: string; latitude: number; longitude: number; timeZone: string }
export type RamadanPlan = {
  enabled: boolean; startsOn: string | null; endsOn: string | null
  suhoorReminder: boolean; iftarReminder: boolean; suhoorMinutesBeforeFajr: number
}
export type IslamicSettingsWrite = {
  location: IslamicLocation; method: PrayerMethod; asrSchool: 'standard' | 'hanafi'
  offsets: Record<PrayerMoment, number>; hijriAdjustment: number; reminders: TrackedPrayer[]
}
export type IslamicSettings = IslamicSettingsWrite & { ramadan: RamadanPlan }
export type IslamicSchedule = {
  date: string; timeZone: string; hijri: { year: number; month: number; day: number }
  times: Record<PrayerMoment, string | null>; qiblaDegrees: number | null; ramadanActive: boolean
}
export type QuranGoalWrite = { kind: typeof quranKinds[number]; title: string; unit: typeof quranUnits[number]; dailyTarget: number }
export type QuranGoal = QuranGoalWrite & { id: string; archived: boolean }
export type QuranLogWrite = { amount: number; passage: string | null }
export type QuranLog = QuranLogWrite & { goalId: string; date: string }
export type IslamicDay = { schedule: IslamicSchedule; completedPrayers: TrackedPrayer[]; quranLogs: QuranLog[] }

const base = '/api/v1/islamic' as const

export function islamicApi(client: ApiClient) {
  return {
    settings: () => client.request<IslamicSettings>(`${base}/settings`),
    day: (date: string) => client.request<IslamicDay>(`${base}/day?date=${encodeURIComponent(date)}`),
    saveSettings: (body: IslamicSettingsWrite) => client.request<IslamicSettings>(`${base}/settings`, { method: 'PUT', body }),
    saveRamadan: (body: RamadanPlan) => client.request<IslamicSettings>(`${base}/ramadan`, { method: 'PUT', body }),
    refreshReminders: () => client.request<void>(`${base}/reminders/refresh`, { method: 'POST' }),
    setPrayer: (date: string, prayer: TrackedPrayer, completed: boolean) =>
      client.request<{ completed: boolean }>(`${base}/prayers/${date}/${prayer}`, { method: 'PUT', body: { completed } }),
    goals: (archived = false) => client.request<QuranGoal[]>(`${base}/quran/goals?archived=${archived}`),
    addGoal: (body: QuranGoalWrite) => client.request<QuranGoal>(`${base}/quran/goals`, { method: 'POST', body }),
    updateGoal: (id: string, body: Pick<QuranGoal, 'title' | 'dailyTarget' | 'archived'>) =>
      client.request<QuranGoal>(`${base}/quran/goals/${id}`, { method: 'PUT', body }),
    saveLog: (goalId: string, date: string, body: QuranLogWrite) =>
      client.request<QuranLog>(`${base}/quran/goals/${goalId}/logs/${date}`, { method: 'PUT', body }),
    removeLog: (goalId: string, date: string) =>
      client.request<void>(`${base}/quran/goals/${goalId}/logs/${date}`, { method: 'DELETE' })
  }
}

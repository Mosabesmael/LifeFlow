import type { ApiClient } from './index'

export type CalendarMode = 'day' | 'week' | 'month' | 'agenda'
export type ScheduledKind = 'task' | 'event'
export type Frequency = 'daily' | 'weekly' | 'monthly'
export type CalendarEntry = { id: string; kind: ScheduledKind; title: string; spaceId: string | null; date: string;
  endDate: string; startsAt: string | null; endsAt: string | null; timeBlock: boolean; completed: boolean; overlap: boolean; version: number }
export type CalendarView = { entries: CalendarEntry[]; prayers: { name: string; startsAt: string }[] }
export type EventWrite = { title: string; startDate: string; endDate?: string | null; startAt?: string | null;
  endAt?: string | null; startTime?: string | null; endTime?: string | null; notes?: string | null;
  spaceId?: string | null; timeBlock?: boolean; version?: number }
export type Repeat = { frequency: Frequency; interval: number; endsOn: string | null }
export type RepeatView = Repeat & { seriesId: string; startsOn: string; occurrenceDate: string }
export type DayPlan = { date: string; intent: string; topTasks: string[] }
export type WeekPlan = { startsOn: string; goals: string; plan: string }
export type TemplateBlock = { title: string; start: string; end: string }
export type DailyTemplate = { id: string; name: string; blocks: TemplateBlock[] }
export type ReminderKind = 'task' | 'event' | 'habit' | 'islamic' | 'briefing' | 'motivation' | 'weeklyPlanning' | 'goal' | 'system'
export type Reminder = { id: string; kind: ReminderKind; sourceId: string | null; spaceId: string | null; title: string;
  dueAt: string; state: 'scheduled' | 'deliveredInApp' | 'cancelled'; automatic: boolean; essential: boolean; offsetMinutes: number | null }
export type ReminderWrite = { kind: ReminderKind; sourceId?: string | null; spaceId?: string | null; title?: string | null;
  dueAt?: string | null; offsetMinutes?: number | null; essential?: boolean }
export type Notification = { id: string; title: string; kind: ReminderKind; createdAt: string; readAt: string | null }
export type ReminderSettings = { dateOnlyTime: string; briefing: boolean; motivation: boolean; weeklyPlanning: boolean }
export type Vacation = { startsOn: string; endsOn: string; categories: ReminderKind[]; spaceIds: string[]; keepEssential: boolean }
export type PushChannel = 'expo' | 'web'
export type TaskMeta = { version: number; tags: string[]; prerequisites: string[]; history: { status: string; at: string }[];
  checklist: { id: string; title: string; completed: boolean }[] }
export type TaskAction = 'complete' | 'archive' | 'trash' | 'restore'
export const reminderKinds: ReminderKind[] = ['task','event','habit','islamic','briefing','motivation','weeklyPlanning','goal','system']
export const frequencies: Frequency[] = ['daily','weekly','monthly']

export function planning(client: ApiClient) {
  const get = <T>(path: `/${string}`) => client.request<T>(path)
  const send = <T>(path: `/${string}`, method: 'POST' | 'PUT' | 'DELETE', body?: unknown) =>
    client.request<T>(path, { method, body })
  return {
    calendar: (from: string, to: string, prayers: boolean, spaceId?: string) =>
      get<CalendarView>(`/calendar?${new URLSearchParams({ from, to, prayers: String(prayers), ...(spaceId ? { spaceId } : {}) })}`),
    event: (id: string) => get<EventWrite>(`/events/${id}`),
    saveEvent: (input: EventWrite, id?: string) => send<CalendarEntry>(id ? `/events/${id}` : '/events', id ? 'PUT' : 'POST', input),
    deleteEvent: (item: CalendarEntry) => send<void>(`/events/${item.id}?version=${item.version}`, 'DELETE'),
    move: (item: CalendarEntry, date: string) => send<void>(`/calendar/${item.kind}/${item.id}/move`, 'POST', { date, version: item.version }),
    repeat: (kind: ScheduledKind, id: string) => get<RepeatView | undefined>(`/calendar/${kind}/${id}/recurrence`),
    saveRepeat: (kind: ScheduledKind, id: string, input: Repeat) => send<RepeatView>(`/calendar/${kind}/${id}/recurrence`, 'PUT', input),
    clearRepeat: (kind: ScheduledKind, id: string) => send<void>(`/calendar/${kind}/${id}/recurrence`, 'DELETE'),
    day: (date: string) => get<DayPlan>(`/calendar/days/${date}`),
    saveDay: (date: string, input: Omit<DayPlan, 'date'>) => send<DayPlan>(`/calendar/days/${date}`, 'PUT', input),
    week: (date: string) => get<WeekPlan>(`/calendar/weeks/${date}`),
    saveWeek: (date: string, input: Omit<WeekPlan, 'startsOn'>) => send<WeekPlan>(`/calendar/weeks/${date}`, 'PUT', input),
    templates: () => get<DailyTemplate[]>('/calendar/templates'),
    saveTemplate: (input: Omit<DailyTemplate, 'id'>, id?: string) =>
      send<DailyTemplate>(id ? `/calendar/templates/${id}` : '/calendar/templates', id ? 'PUT' : 'POST', input),
    applyTemplate: (id: string, date: string) => send<void>(`/calendar/templates/${id}/apply`, 'POST', { date }),
    deleteTemplate: (id: string) => send<void>(`/calendar/templates/${id}`, 'DELETE'),
    reminders: () => get<Reminder[]>('/reminders'),
    saveReminder: (input: ReminderWrite, id?: string) => send<Reminder>(id ? `/reminders/${id}` : '/reminders', id ? 'PUT' : 'POST', input),
    cancelReminder: (id: string) => send<void>(`/reminders/${id}`, 'DELETE'),
    notifications: (unread = false) => get<Notification[]>(`/notifications?unread=${unread}`),
    read: (id?: string) => send<void>(id ? `/notifications/${id}/read` : '/notifications/read', 'POST'),
    snooze: (id: string, minutes: number) => send<Reminder>(`/notifications/${id}/snooze`, 'POST', { minutes }),
    reminderSettings: () => get<ReminderSettings>('/reminders/settings'),
    saveReminderSettings: (input: ReminderSettings) => send<ReminderSettings>('/reminders/settings', 'PUT', input),
    vacation: () => get<Vacation | null>('/notifications/vacation').then(value => value ?? null),
    saveVacation: (input: Vacation) => send<Vacation>('/notifications/vacation', 'PUT', input),
    clearVacation: () => send<void>('/notifications/vacation', 'DELETE'),
    push: () => get<{ webPublicKey: string | null; expoProjectId: string | null; expoEnabled: boolean }>('/notifications/push'),
    registerPush: (channel: PushChannel, endpoint: string, publicKey?: string, auth?: string) =>
      send<void>('/notifications/push', 'PUT', { channel, endpoint, publicKey, auth }),
    removePush: (channel: PushChannel) => send<void>(`/notifications/push/${channel}`, 'DELETE'),
    taskMeta: (id: string) => get<TaskMeta>(`/tasks/${id}/details`),
    saveTaskMeta: (id: string, input: Omit<TaskMeta,'history'>) => send<TaskMeta>(`/tasks/${id}/details`, 'PUT', input),
    duplicate: (id: string) => send<{ id: string }>(`/tasks/${id}/duplicate`, 'POST'),
    bulk: (action: TaskAction, tasks: {id: string; version: number}[]) => send<void>('/tasks/bulk', 'POST', { action, tasks })
  }
}

export function dateInZone(value: string | Date, timeZone?: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(value))
  const read = (type: string) => parts.find(part => part.type === type)?.value
  return `${read('year')}-${read('month')}-${read('day')}`
}

export function timeInZone(value: string, timeZone?: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value))
}

export function shiftDay(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

export function rangeFor(date: string, mode: CalendarMode, firstDay = 1) {
  if (mode === 'day') return { from: date, to: date }
  if (mode === 'agenda') return { from: date, to: shiftDay(date, 13) }
  if (mode === 'week') {
    const day = new Date(`${date}T00:00:00Z`).getUTCDay()
    const from = shiftDay(date, -((day - firstDay + 7) % 7))
    return { from, to: shiftDay(from, 6) }
  }
  const from = date.slice(0, 8) + '01'
  const next = new Date(`${from}T00:00:00Z`)
  next.setUTCMonth(next.getUTCMonth() + 1)
  return { from, to: shiftDay(next.toISOString().slice(0, 10), -1) }
}

export function movePeriod(date: string, mode: CalendarMode, direction: -1 | 1) {
  if (mode !== 'month') return shiftDay(date, direction * (mode === 'week' ? 7 : mode === 'agenda' ? 14 : 1))
  const first = new Date(`${date.slice(0, 8)}01T00:00:00Z`)
  first.setUTCMonth(first.getUTCMonth() + direction)
  return first.toISOString().slice(0, 10)
}

export function calendarDays(from: string, to: string) {
  const dates: string[] = []
  for (let date = from; date <= to; date = shiftDay(date, 1)) dates.push(date)
  return dates
}

export function toLocalInput(value: string) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export const emptyCheckId = '00000000-0000-0000-0000-000000000000'

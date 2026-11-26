import { useState } from 'react'
import { View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { calendarDate } from '@lifeflow/localization'
import { planningText } from '@lifeflow/localization/planning'
import { calendarDays, dateInZone, frequencies, movePeriod, planning, rangeFor, timeInZone } from '@lifeflow/api-client/planning'
import type { CalendarEntry, CalendarMode, DayPlan, EventWrite, Frequency, WeekPlan } from '@lifeflow/api-client/planning'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Screen, Sheet, Toggle, styles } from './ui'

const plan = planning(api)
const modes: CalendarMode[] = ['day', 'week', 'month', 'agenda']
const dayPattern = /^\d{4}-\d{2}-\d{2}$/
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const validDate = (value: string) => dayPattern.test(value) && !Number.isNaN(Date.parse(value))

export function CalendarScreen() {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const router = useRouter()
  const params = useLocalSearchParams<{ new?: string }>()
  const cache = useQueryClient()
  const prefs = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const zone = prefs.data?.timeZone
  const [date, setDate] = useState('')
  const [mode, setMode] = useState<CalendarMode>('week')
  const [prayers, setPrayers] = useState(false)
  const [space, setSpace] = useState('')
  const [selected, select] = useState<CalendarEntry | 'new' | null>(null)
  const [plans, setPlans] = useState(false)
  const today = validDate(date) ? date : dateInZone(new Date(), zone)
  const { from, to } = rangeFor(today, mode, prefs.data?.firstDayOfWeek)
  const query = useQuery({ queryKey: ['calendar', from, to, prayers, space], queryFn: () => plan.calendar(from, to, prayers, space || undefined) })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const refresh = () => Promise.all([cache.invalidateQueries({ queryKey: ['calendar'] }), cache.invalidateQueries({ queryKey: ['tasks'] })])
  const edited = selected === 'new' || !selected ? undefined : selected
  const close = () => { select(null); if (params.new) router.setParams({ new: '' }) }

  return <Screen>
    <Label kind="title">{s.calendar}</Label>
    <Choices label={s.calendar} value={mode} options={modes.map(value => ({ value, label: s[value] }))} choose={setMode} />
    <Field label={s.date} placeholder={dateInZone(new Date(), zone)} value={date} maxLength={10} onChangeText={setDate} />
    <View style={styles.wrap}>
      <Button title={s.previous} secondary action={() => setDate(movePeriod(today, mode, -1))} />
      <Button title={s.next} secondary action={() => setDate(movePeriod(today, mode, 1))} />
      <Button title={s.newEvent} action={() => select('new')} />
      <Button title={mode === 'week' ? s.weekPlan : s.dayPlan} secondary action={() => setPlans(!plans)} />
    </View>
    <Toggle label={s.prayerOverlay} value={prayers} change={setPrayers} />
    <Choices label={t('space')} value={space} choose={setSpace} options={[{ value: '', label: s.allSpaces },
      ...(spaces.data?.items ?? []).map(item => ({ value: item.id, label: item.isBuiltIn && item.name === 'Islamic Life' ? s.islamic : item.name }))]} />
    {plans && <PlanCards key={today} date={today} applied={() => void refresh()} />}
    {query.isPending && <Busy />}
    <Notice error={query.error} />
    {query.data && calendarDays(from, to).map(day => {
      const entries = query.data.entries.filter(entry => entry.date <= day && entry.endDate >= day)
      const overlay = query.data.prayers.filter(item => dateInZone(item.startsAt, zone) === day)
      return <Card key={day}>
        <Label kind="heading">{calendarDate(day, i18n.language)}</Label>
        {!entries.length && !overlay.length && <Label kind="muted">{s.noEntries}</Label>}
        {entries.map(item => <Button key={item.id} secondary action={() => select(item)}
          title={`${item.startsAt ? timeInZone(item.startsAt, zone) + ' · ' : ''}${item.title}${item.overlap ? ' · ' + s.overlap : ''}`} />)}
        {overlay.map(item => <Label key={item.name + item.startsAt} kind="muted">
          {s[item.name as keyof typeof s] ?? item.name} {timeInZone(item.startsAt, zone)}
        </Label>)}
      </Card>
    })}
    {(selected || params.new === 'event') && <EntrySheet key={edited?.id ?? 'new'} item={edited} date={today}
      zone={zone} close={close} refresh={refresh} />}
  </Screen>
}

function EntrySheet({ item, date, zone, close, refresh }: {
  item?: CalendarEntry; date: string; zone?: string; close: () => void; refresh: () => Promise<unknown>
}) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const router = useRouter()
  const detail = useQuery({ queryKey: ['event', item?.id], queryFn: () => plan.event(item!.id), enabled: item?.kind === 'event' })
  const [movedTo, setMovedTo] = useState(item?.date || date)
  const move = useMutation({ mutationFn: () => plan.move(item!, movedTo), onSuccess: async () => { await refresh(); close() } })
  const save = useMutation({ mutationFn: (value: EventWrite) => plan.saveEvent(value, item?.id), onSuccess: async () => { await refresh(); close() } })
  const remove = useMutation({ mutationFn: () => plan.deleteEvent(item!), onSuccess: async () => { await refresh(); close() } })

  return <Sheet title={item?.title ?? s.newEvent} close={close}>
    <Notice error={detail.error || move.error || save.error || remove.error} />
    {item?.kind === 'task' ? <>
      <Button title={s.taskDetails} secondary action={() => { close(); router.push({ pathname: '/tasks', params: { item: item.id } }) }} />
      <Field label={s.reschedule} value={movedTo} onChangeText={setMovedTo} maxLength={10} />
      <Button title={s.reschedule} action={() => move.mutate()} disabled={!validDate(movedTo) || move.isPending} />
    </> : item && detail.isPending ? <Busy /> : (!item || detail.data) && <EventFields
      initial={detail.data ?? { title: '', startDate: date }} zone={zone} submit={value => save.mutate(value)} busy={save.isPending} />}
    {item?.kind === 'event' && <Button title={s.remove} secondary action={() => remove.mutate()} disabled={remove.isPending} />}
    {item && <RepeatFields item={item} refresh={refresh} />}
  </Sheet>
}

function EventFields({ initial, zone, submit, busy }: { initial: EventWrite; zone?: string; submit: (value: EventWrite) => void; busy: boolean }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const [draft, setDraft] = useState(initial)
  const [start, setStart] = useState(initial.startAt ? timeInZone(initial.startAt, zone) : '')
  const [end, setEnd] = useState(initial.endAt ? timeInZone(initial.endAt, zone) : '')
  const acceptable = validDate(draft.startDate) && (!draft.endDate || validDate(draft.endDate)) &&
    (!start || timePattern.test(start)) && (!end || timePattern.test(end))
  return <>
    <Field label={s.eventTitle} value={draft.title} onChangeText={title => setDraft({ ...draft, title })} maxLength={200} />
    <Field label={s.date} value={draft.startDate} onChangeText={startDate => setDraft({ ...draft, startDate })} maxLength={10} />
    <Field label={s.endDate} value={draft.endDate ?? ''} onChangeText={endDate => setDraft({ ...draft, endDate: endDate || null })} maxLength={10} />
    <Field label={s.starts} placeholder="09:00" value={start} onChangeText={setStart} maxLength={5} />
    <Field label={s.ends} placeholder="10:00" value={end} onChangeText={setEnd} maxLength={5} />
    <Choices label={t('space')} value={draft.spaceId ?? ''} choose={spaceId => setDraft({ ...draft, spaceId: spaceId || null })}
      options={[{ value: '', label: t('notSet') }, ...(spaces.data?.items ?? []).map(item => ({ value: item.id, label: item.name }))]} />
    <Toggle label={s.timeBlock} value={!!draft.timeBlock} change={timeBlock => setDraft({ ...draft, timeBlock })} />
    <Field label={s.eventNotes} value={draft.notes ?? ''} onChangeText={notes => setDraft({ ...draft, notes })} multiline maxLength={4000} />
    <Button title={s.save} disabled={busy || !acceptable || !draft.title.trim()} action={() => submit({ ...draft,
      startAt: null, endAt: null, startTime: start ? start + ':00' : null, endTime: end ? end + ':00' : null })} />
  </>
}

function RepeatFields({ item, refresh }: { item: CalendarEntry; refresh: () => Promise<unknown> }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const cache = useQueryClient()
  const [open, setOpen] = useState(false)
  const query = useQuery({ queryKey: ['recurrence', item.kind, item.id], queryFn: () => plan.repeat(item.kind, item.id).then(result => result ?? null), enabled: open })
  return <>
    <Button title={s.repeat} secondary action={() => setOpen(!open)} />
    {open && query.isPending && <Busy />}
    <Notice error={query.error} />
    {open && !query.isPending && <RepeatForm key={query.data?.seriesId ?? 'new'} item={item}
      frequency={query.data?.frequency} interval={query.data?.interval} endsOn={query.data?.endsOn}
      changed={async () => { await cache.invalidateQueries({ queryKey: ['recurrence', item.kind, item.id] }); await refresh() }} />}
  </>
}

function RepeatForm({ item, frequency, interval, endsOn, changed }: {
  item: CalendarEntry; frequency?: Frequency; interval?: number; endsOn?: string | null; changed: () => Promise<void>
}) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const [value, setValue] = useState(frequency ?? 'weekly')
  const [every, setEvery] = useState(String(interval ?? 1))
  const [end, setEnd] = useState(endsOn ?? '')
  const save = useMutation({ mutationFn: () => plan.saveRepeat(item.kind, item.id, {
    frequency: value, interval: Number(every), endsOn: end || null
  }), onSuccess: changed })
  const stop = useMutation({ mutationFn: () => plan.clearRepeat(item.kind, item.id), onSuccess: changed })
  return <Card>
    <Choices label={s.repeat} value={value} choose={setValue} options={frequencies.map(value => ({ value, label: s[value] }))} />
    <Field label={s.every} keyboardType="number-pad" value={every} onChangeText={setEvery} />
    <Field label={s.endsOn} placeholder="YYYY-MM-DD" value={end} onChangeText={setEnd} maxLength={10} />
    <Notice error={save.error || stop.error}>{(save.isSuccess || stop.isSuccess) && s.saved}</Notice>
    <Button title={s.changeFuture} disabled={save.isPending || Number(every) < 1 || Number(every) > 60 || (end.length > 0 && !validDate(end))}
      action={() => save.mutate()} />
    {frequency && <Button title={s.stopRepeat} secondary disabled={stop.isPending} action={() => stop.mutate()} />}
  </Card>
}

function PlanCards({ date, applied }: { date: string; applied: () => void }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const client = useQueryClient()
  const day = useQuery({ queryKey: ['day-plan', date], queryFn: () => plan.day(date) })
  const week = useQuery({ queryKey: ['week-plan', date], queryFn: () => plan.week(date) })
  const templates = useQuery({ queryKey: ['templates'], queryFn: plan.templates })
  const apply = useMutation({ mutationFn: (id: string) => plan.applyTemplate(id, date), onSuccess: applied })
  const [template, setTemplate] = useState({ name: '', title: '', start: '09:00', end: '10:00' })
  const create = useMutation({ mutationFn: () => plan.saveTemplate({ name: template.name, blocks: [{
    title: template.title, start: template.start + ':00', end: template.end + ':00'
  }] }), onSuccess: () => client.invalidateQueries({ queryKey: ['templates'] }) })
  return <>
    <Notice error={day.error || week.error || templates.error} />
    {day.data && week.data && <PlanForm key={date} day={day.data} week={week.data} />}
    <Card>
      <Label kind="heading">{s.templates}</Label>
      {templates.data?.map(value => <Button key={value.id} title={`${value.name} · ${s.apply}`} action={() => apply.mutate(value.id)} secondary />)}
      <Field label={s.templateName} value={template.name} onChangeText={name => setTemplate({ ...template, name })} maxLength={100} />
      <Field label={s.eventTitle} value={template.title} onChangeText={title => setTemplate({ ...template, title })} maxLength={200} />
      <Field label={s.starts} value={template.start} onChangeText={start => setTemplate({ ...template, start })} maxLength={5} />
      <Field label={s.ends} value={template.end} onChangeText={end => setTemplate({ ...template, end })} maxLength={5} />
      <Notice error={create.error || apply.error}>{(create.isSuccess || apply.isSuccess) && s.saved}</Notice>
      <Button title={s.save} action={() => create.mutate()} disabled={!template.name.trim() || !template.title.trim() ||
        !timePattern.test(template.start) || !timePattern.test(template.end) || create.isPending} />
    </Card>
  </>
}

function PlanForm({ day, week }: { day: DayPlan; week: WeekPlan }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const [daily, setDaily] = useState(day)
  const [weekly, setWeekly] = useState(week)
  const tasks = useQuery({ queryKey: ['tasks', 'planning'], queryFn: () => api.tasks({ pageSize: 100 }) })
  const client = useQueryClient()
  const today = useMutation({ mutationFn: () => plan.saveDay(day.date, daily), onSuccess: value => { client.setQueryData(['day-plan', day.date], value) } })
  const thisWeek = useMutation({ mutationFn: () => plan.saveWeek(week.startsOn, weekly), onSuccess: () => client.invalidateQueries({ queryKey: ['week-plan'] }) })
  return <>
    <Card>
      <Label kind="heading">{s.dayPlan}</Label>
      <Field label={s.intent} value={daily.intent} onChangeText={intent => setDaily({ ...daily, intent })} multiline maxLength={1000} />
      <Label>{s.topTasks}</Label>
      {tasks.data?.items.map(task => <Toggle key={task.id} label={task.title} value={daily.topTasks.includes(task.id)}
        change={checked => setDaily(current => ({ ...current, topTasks: checked ? [...current.topTasks, task.id].slice(0, 3)
          : current.topTasks.filter(id => id !== task.id) }))} />)}
      <Notice error={today.error}>{today.isSuccess && s.saved}</Notice>
      <Button title={s.save} action={() => today.mutate()} disabled={today.isPending} />
    </Card>
    <Card>
      <Label kind="heading">{s.weekPlan}</Label>
      <Field label={s.goals} value={weekly.goals} onChangeText={goals => setWeekly({ ...weekly, goals })} multiline maxLength={3000} />
      <Field label={s.weekNotes} value={weekly.plan} onChangeText={plan => setWeekly({ ...weekly, plan })} multiline maxLength={3000} />
      <Notice error={thisWeek.error}>{thisWeek.isSuccess && s.saved}</Notice>
      <Button title={s.save} action={() => thisWeek.mutate()} disabled={thisWeek.isPending} />
    </Card>
  </>
}

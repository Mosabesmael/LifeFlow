import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CalendarDays, Clock3, Plus } from 'lucide-react'
import { calendarDate } from '@lifeflow/localization'
import { planningText } from '@lifeflow/localization/planning'
import { calendarDays, dateInZone, frequencies, movePeriod, planning, rangeFor, timeInZone } from '@lifeflow/api-client/planning'
import type { CalendarEntry, CalendarMode, EventWrite, Frequency, ScheduledKind } from '@lifeflow/api-client/planning'
import { api } from './api'
import { Dialog, Loading, Message, useSpaceName } from './ui'
import { CalendarPlans } from './CalendarPlans'

const plan = planning(api)
const modes: CalendarMode[] = ['day', 'week', 'month', 'agenda']

export function CalendarPage() {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const name = useSpaceName()
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const prefs = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const zone = prefs.data?.timeZone
  const day = params.get('date') ?? dateInZone(new Date(), zone)
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : dateInZone(new Date(), zone)
  const [mode, setMode] = useState<CalendarMode>('week')
  const [showPrayers, setShowPrayers] = useState(false)
  const [space, setSpace] = useState('')
  const [item, setItem] = useState<CalendarEntry | null>(null)
  const [newEvent, setNewEvent] = useState<string | null>(null)
  const [showPlans, setShowPlans] = useState(params.get('plan') === '1')
  const { from, to } = rangeFor(selected, mode, prefs.data?.firstDayOfWeek)
  const data = useQuery({ queryKey: ['calendar', from, to, showPrayers, space], queryFn: () => plan.calendar(from, to, showPrayers, space || undefined) })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ['calendar'] }), client.invalidateQueries({ queryKey: ['tasks'] })])
  const move = useMutation({ mutationFn: ({ entry, date }: { entry: CalendarEntry; date: string }) => plan.move(entry, date), onSuccess: refresh })

  function selectDate(date: string) {
    if (!date) return
    setParams(current => { current.set('date', date); return current })
  }
  function closeNew() {
    setNewEvent(null)
    setParams(current => { current.delete('new'); return current }, { replace: true })
  }

  return <>
    <section className="section-intro"><div><h1>{s.calendar}</h1>
      <p>{calendarDate(from, i18n.language)}{from !== to && ` · ${calendarDate(to, i18n.language)}`}</p></div>
      <button className="primary" type="button" onClick={() => setNewEvent(selected)}><Plus size={18}/>{s.newEvent}</button>
    </section>
    <section className="panel calendar-controls">
      <div className="filter-row" aria-label={s.calendar}>
        {modes.map(value => <button key={value} className={value === mode ? 'primary' : 'secondary'}
          type="button" aria-pressed={value === mode} onClick={() => setMode(value)}>{s[value]}</button>)}
      </div>
      <div className="filter-row">
        <button type="button" className="secondary" onClick={() => selectDate(movePeriod(selected, mode, -1))}>{s.previous}</button>
        <label>{s.date}<input type="date" value={selected} onChange={event => selectDate(event.target.value)} /></label>
        <button type="button" className="secondary" onClick={() => selectDate(movePeriod(selected, mode, 1))}>{s.next}</button>
        <label>{t('space')}<select value={space} onChange={event => setSpace(event.target.value)}>
          <option value="">{s.allSpaces}</option>{spaces.data?.items.map(value => <option key={value.id} value={value.id}>{name(value)}</option>)}
        </select></label>
        <label className="check-label"><input type="checkbox" checked={showPrayers} onChange={event => setShowPrayers(event.target.checked)} />{s.prayerOverlay}</label>
        <button className="secondary" type="button" aria-expanded={showPlans} onClick={() => setShowPlans(!showPlans)}>
          {mode === 'week' ? s.weekPlan : s.dayPlan}
        </button>
      </div>
    </section>
    {data.isPending && <Loading />}
    <Message error={data.error || move.error} />
    {data.data && <div className={`calendar-grid calendar-${mode}`}>
      {calendarDays(from, to).map(date => {
        const entries = data.data.entries.filter(entry => entry.date <= date && entry.endDate >= date)
        const prayers = data.data.prayers.filter(prayer => dateInZone(prayer.startsAt, zone) === date)
        return <section className="panel calendar-day" key={date} onDragOver={event => event.preventDefault()}
          onDrop={event => {
            event.preventDefault()
            const entry = data.data.entries.find(value => value.id === event.dataTransfer.getData('text/plain'))
            if (entry && entry.date !== date) move.mutate({ entry, date })
          }}>
          <h2><CalendarDays size={17} />{calendarDate(date, i18n.language)}</h2>
          <ul>{entries.map(entry => <li key={entry.id} draggable onDragStart={event => event.dataTransfer.setData('text/plain', entry.id)}>
            <button type="button" className="calendar-entry" onClick={() => setItem(entry)}>
              <span className={entry.completed ? 'task-completed' : ''} dir="auto">{entry.title}</span>
              <small>{entry.startsAt ? timeInZone(entry.startsAt, zone) : s.allDay} · {entry.timeBlock ? s.timeBlock : s[entry.kind]}</small>
              {entry.overlap && <small className="danger">{s.overlap}</small>}
            </button>
          </li>)}</ul>
          {prayers.map(prayer => <p className="prayer-overlay" key={prayer.name + prayer.startsAt}><Clock3 size={13} />
            {s[prayer.name as keyof typeof s] ?? prayer.name} {timeInZone(prayer.startsAt, zone)}</p>)}
          {!entries.length && !prayers.length && mode !== 'month' && <small>{s.noEntries}</small>}
        </section>
      })}
    </div>}
    {showPlans && <CalendarPlans key={selected} date={selected} refresh={() => void refresh()} />}
    {(newEvent || params.get('new') === 'event') && <EventDialog date={newEvent || selected} zone={zone} close={closeNew} refresh={refresh} />}
    {item?.kind === 'event' && <EventDialog key={item.id} item={item} date={item.date} zone={zone}
      close={() => setItem(null)} refresh={refresh} />}
    {item?.kind === 'task' && <Dialog title={item.title} close={() => setItem(null)}>
      <Link className="secondary" to={`/tasks?item=${item.id}`}>{s.taskDetails}</Link>
      <form className="stack calendar-subsection" onSubmit={event => {
        event.preventDefault()
        const date = String(new FormData(event.currentTarget).get('date'))
        move.mutate({ entry: item, date }, { onSuccess: () => setItem(null) })
      }}><label>{s.reschedule}<input name="date" type="date" defaultValue={item.date} required /></label>
        <button className="secondary" type="submit" disabled={move.isPending}>{s.reschedule}</button></form>
      <Message error={move.error} />
      <RepeatPanel kind="task" id={item.id} refresh={refresh} />
    </Dialog>}
  </>
}

function EventDialog({ item, date, zone, close, refresh }: { item?: CalendarEntry; date: string; zone?: string; close: () => void; refresh: () => Promise<unknown> }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const name = useSpaceName()
  const detail = useQuery({ queryKey: ['event', item?.id], queryFn: () => plan.event(item!.id), enabled: !!item })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const save = useMutation({ mutationFn: (input: EventWrite) => plan.saveEvent(input, item?.id),
    onSuccess: async () => { await refresh(); close() } })
  const remove = useMutation({ mutationFn: () => plan.deleteEvent(item!), onSuccess: async () => { await refresh(); close() } })
  const data = detail.data

  return <Dialog title={s[item ? 'editEvent' : 'newEvent']} close={close}>
    {item && detail.isPending && <Loading />}
    <Message error={detail.error} />
    {(!item || data) && <form className="stack" onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const read = (key: string) => String(form.get(key) ?? '')
      save.mutate({ title: read('title'), startDate: read('date'), endDate: read('endDate') || null,
        startTime: read('start') ? read('start') + ':00' : null, endTime: read('end') ? read('end') + ':00' : null,
        spaceId: read('space') || null, timeBlock: form.has('timeBlock'), notes: read('notes'), version: data?.version })
    }}>
      <label>{s.eventTitle}<input name="title" defaultValue={data?.title} autoFocus required maxLength={200} /></label>
      <div className="field-grid">
        <label>{s.date}<input type="date" name="date" defaultValue={data?.startDate ?? date} required /></label>
        <label>{s.endDate}<input type="date" name="endDate" defaultValue={data?.endDate === data?.startDate ? '' : data?.endDate ?? ''} /></label>
        <label>{s.starts}<input type="time" name="start" defaultValue={data?.startAt ? timeInZone(data.startAt, zone) : ''} /></label>
        <label>{s.ends}<input type="time" name="end" defaultValue={data?.endAt ? timeInZone(data.endAt, zone) : ''} /></label>
        <label>{t('space')}<select name="space" defaultValue={data?.spaceId ?? ''}>
          <option value="">{t('notSet')}</option>{spaces.data?.items.map(v => <option key={v.id} value={v.id}>{name(v)}</option>)}
          {data?.spaceId && !spaces.data?.items.some(space => space.id === data.spaceId) && <option key={data.spaceId} value={data.spaceId}>{t('space')}</option>}
        </select></label>
        <label className="check-label"><input type="checkbox" name="timeBlock" defaultChecked={data?.timeBlock} />{s.timeBlock}</label>
        <label className="wide">{s.eventNotes}<textarea name="notes" maxLength={4000} defaultValue={data?.notes ?? ''} /></label>
      </div>
      <Message error={save.error || remove.error}/>
      <div className="form-actions">
        {item && <button type="button" className="secondary danger" disabled={remove.isPending} onClick={() => remove.mutate()}>{s.remove}</button>}
        <button type="submit" className="primary" disabled={save.isPending}>{s.save}</button>
      </div>
    </form>}
    {item && <RepeatPanel kind="event" id={item.id} refresh={refresh} />}
  </Dialog>
}

export function RepeatPanel({ kind, id, refresh }: { kind: ScheduledKind; id: string; refresh: () => Promise<unknown> }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const client = useQueryClient()
  const query = useQuery({ queryKey: ['recurrence', kind, id], queryFn: () => plan.repeat(kind, id).then(value => value ?? null) })
  const fetch = async () => { await client.invalidateQueries({ queryKey: ['recurrence', kind, id] }); await refresh() }
  const mutate = useMutation({ mutationFn: (form: FormData) => plan.saveRepeat(kind, id, {
    frequency: String(form.get('frequency')) as Frequency, interval: Number(form.get('interval')),
    endsOn: String(form.get('end') ?? '') || null
  }), onSuccess: fetch })
  const stop = useMutation({ mutationFn: () => plan.clearRepeat(kind, id), onSuccess: fetch })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    mutate.mutate(new FormData(event.currentTarget))
  }

  return <details className="calendar-subsection"><summary>{s.repeat}</summary>
    <Message error={query.error || mutate.error || stop.error} />
    {query.isPending ? <Loading /> : <form className="stack" key={query.data?.seriesId ?? 'new'} onSubmit={submit}>
      <div className="field-grid">
        <label>{s.repeat}<select name="frequency" defaultValue={query.data?.frequency ?? 'weekly'}>
          {frequencies.map(value => <option key={value} value={value}>{s[value]}</option>)}
        </select></label>
        <label>{s.every}<input name="interval" type="number" min={1} max={60} defaultValue={query.data?.interval ?? 1} required /></label>
        <label>{s.endsOn}<input name="end" type="date" defaultValue={query.data?.endsOn ?? ''} /></label>
      </div>
      <div className="form-actions">
        {query.data && <button className="secondary" type="button" onClick={() => stop.mutate()} disabled={stop.isPending}>{s.stopRepeat}</button>}
        <button className="primary" type="submit" disabled={mutate.isPending}>{s.changeFuture}</button>
      </div>
      {(mutate.isSuccess || stop.isSuccess) && <Message>{s.saved}</Message>}
    </form>}
  </details>
}

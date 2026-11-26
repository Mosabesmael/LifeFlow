import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Bell, Plus } from 'lucide-react'
import { dateInZone, planning, reminderKinds, shiftDay, toLocalInput } from '@lifeflow/api-client/planning'
import type { Reminder, ReminderKind, ReminderSettings, ReminderWrite, Vacation } from '@lifeflow/api-client/planning'
import { planningText } from '@lifeflow/localization/planning'
import { api } from './api'
import { Dialog, Loading, Message, useSpaceName } from './ui'

const work = planning(api)
type Tab = 'notifications' | 'reminders' | 'settings'

export function NotificationsPage() {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const cache = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>(params.get('new') === 'reminder' ? 'reminders' : 'notifications')
  const [unread, setUnread] = useState(false)
  const [editing, setEditing] = useState<Reminder | 'new' | null>(params.get('new') === 'reminder' ? 'new' : null)
  const feed = useQuery({ queryKey: ['notifications', unread], queryFn: () => work.notifications(unread), enabled: tab === 'notifications' })
  const reminders = useQuery({ queryKey: ['reminders'], queryFn: work.reminders, enabled: tab === 'reminders' })
  const refresh = async () => {
    await Promise.all([cache.invalidateQueries({ queryKey: ['notifications'] }), cache.invalidateQueries({ queryKey: ['reminders'] })])
  }
  const mutate = useMutation({ mutationFn: async (action: {type: 'read' | 'snooze' | 'cancel'; id?: string}) => {
    if (action.type === 'snooze') await work.snooze(action.id!, 10)
    else if (action.type === 'cancel') await work.cancelReminder(action.id!)
    else await work.read(action.id)
  }, onSuccess: refresh })
  const when = (date: string) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date))
  function closeEditor() {
    setEditing(null)
    if (params.has('new')) setParams({}, { replace: true })
  }

  return <>
    <section className="section-intro"><h1>{s.notifications}</h1>
      <button className="primary" type="button" onClick={() => setEditing('new')}><Plus size={18}/>{s.newReminder}</button></section>
    <div className="filter-row">
      {(['notifications', 'reminders', 'settings'] as Tab[]).map(value =>
        <button key={value} type="button" className={value === tab ? 'primary' : 'secondary'} aria-pressed={value === tab}
          onClick={() => setTab(value)}>{value === 'settings' ? t('settings') : s[value]}</button>)}
    </div>
    <Message error={feed.error || reminders.error || mutate.error} />
    {tab === 'notifications' && <section className="panel stack">
      <div className="panel-heading"><h2><Bell size={18}/>{s.notifications}</h2>
        <label className="check-label"><input type="checkbox" checked={unread} onChange={event => setUnread(event.target.checked)} />{s.unread}</label>
        <button type="button" className="secondary" onClick={() => mutate.mutate({type: 'read'})} disabled={mutate.isPending}>{s.markAllRead}</button>
      </div>
      {feed.isPending && <Loading />}
      {feed.data?.length === 0 && <p>{s.noNotifications}</p>}
      {feed.data?.map(item => <div className="device-row" key={item.id}>
        <div><strong dir="auto">{item.title}</strong><p>{s[item.kind]} · {when(item.createdAt)}</p></div>
        {!item.readAt && <div className="filter-row"><button type="button" className="secondary" onClick={() => mutate.mutate({type: 'read', id: item.id})}>{s.markRead}</button>
          <button type="button" className="secondary" onClick={() => mutate.mutate({type: 'snooze', id: item.id})}>{s.snooze}</button></div>}
      </div>)}
    </section>}
    {tab === 'reminders' && <section className="panel stack">
      <h2>{s.reminders}</h2>
      {reminders.isPending && <Loading />}
      {reminders.data?.length === 0 && <p>{s.noReminders}</p>}
      {reminders.data?.map(item => <div className="device-row" key={item.id}>
        <div><strong dir="auto">{item.title}</strong><p>{s[item.kind]} · {when(item.dueAt)}{item.essential && ` · ${s.essential}`}</p></div>
        <div className="filter-row">
          {!item.automatic && <button className="secondary" type="button" onClick={() => setEditing(item)}>{s.edit}</button>}
          <button className="secondary" type="button" onClick={() => mutate.mutate({type: 'cancel', id: item.id})}>{s.cancel}</button>
        </div>
      </div>)}
    </section>}
    {tab === 'settings' && <RulesPanel />}
    {editing && <ReminderDialog item={editing === 'new' ? undefined : editing} close={closeEditor}
      saved={() => { closeEditor(); setTab('reminders'); void refresh() }} />}
  </>
}

function ReminderDialog({ item, close, saved }: { item?: Reminder; close: () => void; saved: () => void }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const [kind, setKind] = useState<ReminderKind>(item?.kind ?? 'system')
  const [source, setSource] = useState(item?.sourceId ?? '')
  const [relative, setRelative] = useState(item?.offsetMinutes != null)
  const today = dateInZone(new Date())
  const tasks = useQuery({ queryKey: ['tasks', 'planning'], queryFn: () => api.tasks({ pageSize: 100 }), enabled: kind === 'task' })
  const events = useQuery({ queryKey: ['calendar', 'reminder-sources', today], queryFn: () => work.calendar(today, shiftDay(today, 93), false), enabled: kind === 'event' })
  const save = useMutation({ mutationFn: (input: ReminderWrite) => work.saveReminder(input, item?.id), onSuccess: saved })

  const sources = kind === 'task' ? tasks.data?.items.filter(task => task.status !== 'completed' && task.status !== 'cancelled')
    : events.data?.entries.filter(entry => entry.kind === 'event')
  return <Dialog title={s.newReminder} close={close}>
    <form className="stack" onSubmit={event => {
      event.preventDefault()
      const fields = new FormData(event.currentTarget)
      const date = fields.get('due')
      save.mutate({ kind, sourceId: source || null, title: String(fields.get('title') ?? ''),
        dueAt: typeof date === 'string' && date ? new Date(date).toISOString() : null,
        offsetMinutes: relative ? Number(fields.get('offset')) : null, essential: fields.has('essential') })
    }}>
      <label>{s.categories}<select value={kind} disabled={!!item} onChange={event => {
        setKind(event.target.value as ReminderKind); setSource(''); setRelative(false)
      }}>{(['system','task','event'] as const).map(value => <option key={value} value={value}>{s[value]}</option>)}</select></label>
      {kind === 'system' ? <label>{s.reminderTitle}<input name="title" defaultValue={item?.title} required maxLength={200} /></label> :
        <label>{s[kind]}<select value={source} required disabled={!!item} onChange={event => setSource(event.target.value)}>
          <option value="">—</option>{sources?.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
          {!!item?.sourceId && !sources?.some(row => row.id === item.sourceId) && <option value={item.sourceId}>{item.title}</option>}
        </select></label>}
      {kind !== 'system' && <label className="check-label"><input type="checkbox" checked={relative} onChange={event => setRelative(event.target.checked)} />{s.useOffset}</label>}
      {relative ? <label>{s.offset}<input type="number" name="offset" min={0} max={43200} defaultValue={item?.offsetMinutes ?? 15} list="common-reminders" required />
        <datalist id="common-reminders">{[0,10,15,30,60,1440,4320,10080].map(value => <option key={value} value={value} />)}</datalist></label>
        : <label>{s.reminderTime}<input type="datetime-local" name="due" defaultValue={item?.dueAt ? toLocalInput(item.dueAt) : undefined} required /></label>}
      <label className="check-label"><input type="checkbox" name="essential" defaultChecked={item?.essential} />{s.essential}</label>
      <Message error={save.error || tasks.error || events.error} />
      <button className="primary" type="submit" disabled={save.isPending}>{s.save}</button>
    </form>
  </Dialog>
}

function RulesPanel() {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const name = useSpaceName()
  const cache = useQueryClient()
  const settings = useQuery({ queryKey: ['reminder-settings'], queryFn: work.reminderSettings })
  const vacation = useQuery({ queryKey: ['vacation'], queryFn: work.vacation })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const push = useQuery({ queryKey: ['push-config'], queryFn: work.push })
  const saveSettings = useMutation({ mutationFn: (input: ReminderSettings) => work.saveReminderSettings(input),
    onSuccess: (value) => { cache.setQueryData(['reminder-settings'], value) } })
  const saveVacation = useMutation({ mutationFn: (input: Vacation) => work.saveVacation(input),
    onSuccess: (value) => { cache.setQueryData(['vacation'], value) } })
  const clearVacation = useMutation({ mutationFn: work.clearVacation, onSuccess: () => cache.setQueryData(['vacation'], null) })
  const register = useMutation({ mutationFn: async (enable: boolean) => {
    if (!enable) {
      await work.removePush('web')
      const registration = await navigator.serviceWorker?.getRegistration('/lifeflow-sw.js')
      await (await registration?.pushManager.getSubscription())?.unsubscribe()
      return
    }
    if (!push.data?.webPublicKey || !('serviceWorker' in navigator) || !('PushManager' in window) ||
        await Notification.requestPermission() !== 'granted') throw new Error(s.pushUnavailable)
    await navigator.serviceWorker.register('/lifeflow-sw.js')
    const registration = await navigator.serviceWorker.ready
    const current = await registration.pushManager.getSubscription()
    const subscription = current ?? await registration.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: push.data.webPublicKey
    })
    const json = subscription.toJSON()
    await work.registerPush('web', subscription.endpoint, json.keys?.p256dh, json.keys?.auth)
  } })

  return <div className="planning-panels">
    <section className="panel stack"><h2>{s.reminders}</h2>
      <Message error={settings.error || saveSettings.error}>{saveSettings.isSuccess && s.saved}</Message>
      {settings.data && <form className="stack" onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        saveSettings.mutate({ dateOnlyTime: String(form.get('time')) + ':00', briefing: form.has('briefing'),
          motivation: form.has('motivation'), weeklyPlanning: form.has('weeklyPlanning') })
      }}>
        <label>{s.dateOnlyTime}<input required type="time" name="time" defaultValue={settings.data.dateOnlyTime.slice(0, 5)} /></label>
        {(['briefing','motivation','weeklyPlanning'] as const).map(key => <label key={key} className="check-label">
          <input type="checkbox" name={key} defaultChecked={settings.data?.[key]} />{s[key]}</label>)}
        <button className="primary" type="submit" disabled={saveSettings.isPending}>{s.save}</button>
      </form>}
    </section>
    <section className="panel stack"><h2>{s.vacation}</h2>
      <Message error={vacation.error || saveVacation.error || clearVacation.error}>{(saveVacation.isSuccess || clearVacation.isSuccess) && s.saved}</Message>
      {!vacation.isPending && <form className="stack" key={vacation.data ? vacation.data.startsOn + vacation.data.endsOn : 'none'}
        onSubmit={event => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          saveVacation.mutate({ startsOn: String(form.get('start')), endsOn: String(form.get('end')),
            categories: form.getAll('kind') as ReminderKind[], spaceIds: form.getAll('space').map(String), keepEssential: form.has('essential') })
        }}>
        <div className="field-grid">
          <label>{s.vacationStart}<input name="start" type="date" required defaultValue={vacation.data?.startsOn} /></label>
          <label>{s.vacationEnd}<input name="end" type="date" required defaultValue={vacation.data?.endsOn} /></label>
        </div>
        <fieldset><legend>{s.categories}</legend>
          <div className="filter-row">{reminderKinds.map(kind => <label className="check-label" key={kind}><input type="checkbox"
            name="kind" value={kind} defaultChecked={vacation.data?.categories.includes(kind) ?? kind !== 'islamic'} />{s[kind]}</label>)}</div>
        </fieldset>
        <fieldset><legend>{s.affectedSpaces} · {s.allSpaces}</legend>
          <div className="filter-row">{spaces.data?.items.map(space => <label className="check-label" key={space.id}>
            <input name="space" value={space.id} type="checkbox" defaultChecked={vacation.data?.spaceIds.includes(space.id)} />{name(space)}</label>)}</div>
        </fieldset>
        <label className="check-label"><input name="essential" type="checkbox" defaultChecked={vacation.data?.keepEssential ?? true} />{s.keepEssential}</label>
        <div className="filter-row">
          {vacation.data && <button type="button" className="secondary" onClick={() => clearVacation.mutate()}>{s.disableVacation}</button>}
          <button type="submit" className="primary" disabled={saveVacation.isPending}>{s.save}</button>
        </div>
      </form>}
    </section>
    <section className="panel stack"><h2>{s.push}</h2>
      <Message error={push.error || register.error}>{register.isSuccess && s.saved}</Message>
      {!push.data?.webPublicKey ? <small>{s.pushUnavailable}</small> : <div className="filter-row">
        <button type="button" className="primary" onClick={() => register.mutate(true)} disabled={register.isPending}>{s.enablePush}</button>
        <button type="button" className="secondary" onClick={() => register.mutate(false)} disabled={register.isPending}>{s.disablePush}</button>
      </div>}
    </section>
  </div>
}

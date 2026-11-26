import { useState } from 'react'
import { Platform, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { dateInZone, planning, reminderKinds, shiftDay } from '@lifeflow/api-client/planning'
import type { Reminder, ReminderKind, ReminderSettings, ReminderWrite, Vacation } from '@lifeflow/api-client/planning'
import { planningText } from '@lifeflow/localization/planning'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Screen, Sheet, Toggle, styles } from './ui'

const work = planning(api)
type Tab = 'notifications' | 'reminders' | 'settings'
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function NotificationsScreen() {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const router = useRouter()
  const params = useLocalSearchParams<{ new?: string }>()
  const [tab, setTab] = useState<Tab>(params.new === 'reminder' ? 'reminders' : 'notifications')
  const [unread, setUnread] = useState(false)
  const [draft, setDraft] = useState<Reminder | 'new' | null>(null)
  const cache = useQueryClient()
  const feed = useQuery({ queryKey: ['notifications', unread], queryFn: () => work.notifications(unread), enabled: tab === 'notifications' })
  const reminders = useQuery({ queryKey: ['reminders'], queryFn: work.reminders, enabled: tab === 'reminders' })
  const refresh = () => Promise.all([cache.invalidateQueries({ queryKey: ['notifications'] }), cache.invalidateQueries({ queryKey: ['reminders'] })])
  const action = useMutation({
    mutationFn: async (input: { kind: 'read' | 'snooze' | 'cancel'; id?: string }) => {
      if (input.kind === 'snooze') await work.snooze(input.id!, 10)
      else if (input.kind === 'cancel') await work.cancelReminder(input.id!)
      else await work.read(input.id)
    }, onSuccess: refresh
  })
  const when = (date: string) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date))
  const close = () => { setDraft(null); if (params.new) router.setParams({ new: '' }) }

  return <Screen>
    <Label kind="title">{s.notifications}</Label>
    <Choices label={s.notifications} value={tab} choose={setTab} options={(['notifications','reminders','settings'] as const)
      .map(value => ({ value, label: value === 'settings' ? t('settings') : s[value] }))} />
    <Button title={s.newReminder} action={() => setDraft('new')} />
    <Notice error={feed.error || reminders.error || action.error} />
    {tab === 'notifications' && <>
      <Toggle label={s.unread} value={unread} change={setUnread} />
      <Button title={s.markAllRead} secondary action={() => action.mutate({ kind: 'read' })} />
      {feed.isPending && <Busy />}
      {feed.data?.length === 0 && <Label kind="muted">{s.noNotifications}</Label>}
      {feed.data?.map(item => <Card key={item.id}>
        <Label>{item.title}</Label><Label kind="muted">{s[item.kind]} · {when(item.createdAt)}</Label>
        {!item.readAt && <View style={styles.wrap}>
          <Button title={s.markRead} secondary action={() => action.mutate({ kind: 'read', id: item.id })} />
          <Button title={s.snooze} secondary action={() => action.mutate({ kind: 'snooze', id: item.id })} />
        </View>}
      </Card>)}
    </>}
    {tab === 'reminders' && <>
      {reminders.isPending && <Busy />}
      {reminders.data?.length === 0 && <Label kind="muted">{s.noReminders}</Label>}
      {reminders.data?.map(item => <Card key={item.id}>
        <Label>{item.title}</Label><Label kind="muted">{s[item.kind]} · {when(item.dueAt)}</Label>
        <View style={styles.wrap}>
          {!item.automatic && <Button title={s.edit} secondary action={() => setDraft(item)} />}
          <Button title={s.cancel} secondary action={() => action.mutate({ kind: 'cancel', id: item.id })} />
        </View>
      </Card>)}
    </>}
    {tab === 'settings' && <RuleCards />}
    {(draft || params.new === 'reminder') && <ReminderSheet item={draft === 'new' ? undefined : draft ?? undefined}
      close={close} saved={() => { close(); setTab('reminders'); void refresh() }} />}
  </Screen>
}

function ReminderSheet({ item, close, saved }: { item?: Reminder; close: () => void; saved: () => void }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const [title, setTitle] = useState(item?.title ?? '')
  const [kind, setKind] = useState<ReminderKind>(item?.kind ?? 'system')
  const [source, setSource] = useState(item?.sourceId ?? '')
  const [relative, setRelative] = useState(item?.offsetMinutes != null)
  const [offset, setOffset] = useState(String(item?.offsetMinutes ?? 15))
  const initial = new Date(item?.dueAt ?? Date.now() + 3600_000)
  const [date, setDate] = useState(dateInZone(initial))
  const [time, setTime] = useState(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(initial))
  const [essential, setEssential] = useState(item?.essential ?? false)
  const today = dateInZone(new Date())
  const tasks = useQuery({ queryKey: ['tasks', 'planning'], queryFn: () => api.tasks({ pageSize: 100 }), enabled: kind === 'task' })
  const events = useQuery({ queryKey: ['calendar', 'reminder-sources', today], queryFn: () => work.calendar(today, shiftDay(today, 93), false), enabled: kind === 'event' })
  const mutation = useMutation({ mutationFn: (input: ReminderWrite) => work.saveReminder(input, item?.id), onSuccess: saved })
  const allowedKinds: ReminderKind[] = ['system','task','event']
  const candidates = kind === 'task' ? tasks.data?.items.filter(task => task.status !== 'completed' && task.status !== 'cancelled')
    : events.data?.entries.filter(entry => entry.kind === 'event')
  const instant = new Date(`${date}T${time}`)
  const allowed = kind === 'system' ? !!title.trim() : !!source

  return <Sheet title={s.newReminder} close={close}>
    {!item && <Choices label={s.categories} value={kind} options={allowedKinds.map(value => ({ value, label: s[value] }))}
      choose={value => { setKind(value); setSource(''); setRelative(false) }} />}
    {kind === 'system' ? <Field label={s.reminderTitle} value={title} onChangeText={setTitle} maxLength={200} />
      : !item && <Choices label={s[kind]} value={source} choose={setSource}
        options={(candidates ?? []).map(value => ({ value: value.id, label: value.title }))} />}
    {kind !== 'system' && <Toggle label={s.useOffset} value={relative} change={setRelative} />}
    {relative ? <Field label={s.offset} value={offset} onChangeText={setOffset} keyboardType="number-pad" /> : <>
      <Field label={s.date} value={date} onChangeText={setDate} maxLength={10} />
      <Field label={s.reminderTime} value={time} onChangeText={setTime} maxLength={5} />
    </>}
    <Toggle label={s.essential} value={essential} change={setEssential} />
    <Notice error={mutation.error || tasks.error || events.error} />
    <Button title={s.save} disabled={!allowed || mutation.isPending || (relative ? !/^\d{1,5}$/.test(offset) : !Number.isFinite(instant.getTime()))}
      action={() => mutation.mutate({ title, kind, sourceId: source || null, essential,
        dueAt: relative ? null : instant.toISOString(), offsetMinutes: relative ? Number(offset) : null })} />
  </Sheet>
}

function RuleCards() {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const rules = useQuery({ queryKey: ['reminder-settings'], queryFn: work.reminderSettings })
  const vacation = useQuery({ queryKey: ['vacation'], queryFn: work.vacation })
  const push = useQuery({ queryKey: ['push-config'], queryFn: work.push })
  const cache = useQueryClient()
  const device = useMutation({ mutationFn: async (enable: boolean) => {
    if (!enable) { await work.removePush('expo'); return }
    if (!push.data?.expoEnabled || !push.data.expoProjectId || Platform.OS === 'web') throw new Error(s.pushUnavailable)
    const native = await import('expo-notifications')
    if (Platform.OS === 'android')
      await native.setNotificationChannelAsync('reminders', { name: s.reminders, importance: native.AndroidImportance.DEFAULT })
    const current = await native.getPermissionsAsync()
    const permission = current.granted ? current : await native.requestPermissionsAsync()
    if (!permission.granted) throw new Error(s.pushUnavailable)
    const token = await native.getExpoPushTokenAsync({ projectId: push.data.expoProjectId })
    await work.registerPush('expo', token.data)
  } })

  return <>
    {rules.isPending && <Busy />}
    <Notice error={rules.error || vacation.error || push.error} />
    {rules.data && <ReminderRules initial={rules.data} />}
    {!vacation.isPending && <VacationCard key={vacation.data?.startsOn + '-' + vacation.data?.endsOn}
      initial={vacation.data} changed={() => cache.invalidateQueries({ queryKey: ['vacation'] })} />}
    <Card><Label kind="heading">{s.push}</Label>
      <Notice error={device.error}>{device.isSuccess && s.saved}</Notice>
      {push.data?.expoEnabled && Platform.OS !== 'web' ? <View style={styles.wrap}>
        <Button title={s.enablePush} action={() => device.mutate(true)} disabled={device.isPending} />
        <Button title={s.disablePush} secondary action={() => device.mutate(false)} disabled={device.isPending} />
      </View> : <Label kind="muted">{s.pushUnavailable}</Label>}
    </Card>
  </>
}

function ReminderRules({ initial }: { initial: ReminderSettings }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const [draft, setDraft] = useState(initial)
  const save = useMutation({ mutationFn: () => work.saveReminderSettings({ ...draft, dateOnlyTime: draft.dateOnlyTime.slice(0, 5) + ':00' }) })
  return <Card><Label kind="heading">{s.reminders}</Label>
    <Field label={s.dateOnlyTime} value={draft.dateOnlyTime.slice(0, 5)} maxLength={5} onChangeText={dateOnlyTime => setDraft({ ...draft, dateOnlyTime })} />
    {(['briefing','motivation','weeklyPlanning'] as const).map(key => <Toggle key={key} label={s[key]} value={draft[key]}
      change={checked => setDraft({ ...draft, [key]: checked })} />)}
    <Notice error={save.error}>{save.isSuccess && s.saved}</Notice>
    <Button title={s.save} action={() => save.mutate()} disabled={save.isPending || !timePattern.test(draft.dateOnlyTime.slice(0, 5))} />
  </Card>
}

function VacationCard({ initial, changed }: { initial?: Vacation | null; changed: () => Promise<void> }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const today = dateInZone(new Date())
  const [draft, setDraft] = useState<Vacation>(initial ?? {
    startsOn: today, endsOn: shiftDay(today, 6), categories: ['task','event','habit','briefing','motivation','weeklyPlanning','goal'], spaceIds: [], keepEssential: true
  })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const save = useMutation({ mutationFn: () => work.saveVacation(draft), onSuccess: changed })
  const clear = useMutation({ mutationFn: work.clearVacation, onSuccess: changed })
  return <Card><Label kind="heading">{s.vacation}</Label>
    <Field label={s.vacationStart} value={draft.startsOn} maxLength={10} onChangeText={startsOn => setDraft({ ...draft, startsOn })} />
    <Field label={s.vacationEnd} value={draft.endsOn} maxLength={10} onChangeText={endsOn => setDraft({ ...draft, endsOn })} />
    <Label>{s.categories}</Label>
    {reminderKinds.map(kind => <Toggle key={kind} label={s[kind]} value={draft.categories.includes(kind)}
      change={checked => setDraft({ ...draft, categories: checked ? [...draft.categories, kind] : draft.categories.filter(value => value !== kind) })} />)}
    <Label>{s.affectedSpaces} · {s.allSpaces}</Label>
    {spaces.data?.items.map(item => <Toggle key={item.id} label={item.name} value={draft.spaceIds.includes(item.id)}
      change={checked => setDraft({ ...draft, spaceIds: checked ? [...draft.spaceIds, item.id] : draft.spaceIds.filter(id => id !== item.id) })} />)}
    <Toggle label={s.keepEssential} value={draft.keepEssential} change={keepEssential => setDraft({ ...draft, keepEssential })} />
    <Notice error={save.error || clear.error}>{save.isSuccess && s.saved}</Notice>
    <Button title={s.save} action={() => save.mutate()} disabled={save.isPending || !draft.categories.length} />
    {initial && <Button title={s.disableVacation} secondary action={() => clear.mutate()} disabled={clear.isPending} />}
  </Card>
}

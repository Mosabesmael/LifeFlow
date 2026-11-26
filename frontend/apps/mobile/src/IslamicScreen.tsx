import { useState } from 'react'
import { Linking, Switch, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  adhkar, calculateIslamicSchedule, defaultIslamicSettings, formatPrayerTime, hijriLabel, islamicApi,
  islamicCalculationSources, islamicCopy, prayerCities, prayerCityLabel, prayerLocalDay, prayerMethods,
  prayerMoments, quranKinds, quranUnits, shiftPrayerDate, trackedPrayers, validPrayerDate, validPrayerLocation
} from '@lifeflow/api-client/islamic'
import type {
  IslamicCopy, IslamicSettings, IslamicSettingsWrite, QuranGoal, QuranGoalWrite,
  QuranLog, RamadanPlan, TrackedPrayer
} from '@lifeflow/api-client/islamic'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Screen, Sheet, Toggle, styles } from './ui'

const islamic = islamicApi(api)
const settingsKey = ['islamic', 'settings'] as const
const daysKey = ['islamic', 'day'] as const
const goalsKey = ['islamic', 'goals'] as const

export function IslamicScreen() {
  const { i18n } = useTranslation()
  const language = i18n.language
  const t = islamicCopy(language)
  const navigation = useRouter()
  const cache = useQueryClient()
  const [selectedDate, setSelectedDate] = useState<string>()
  const [preview, setPreview] = useState<IslamicSettingsWrite>()
  const [panel, setPanel] = useState<'preferences' | 'ramadan'>()
  const stored = useQuery({ queryKey: settingsKey, queryFn: islamic.settings, gcTime: Infinity })
  const settings = { ...defaultIslamicSettings, ...stored.data, ...preview }
  const today = prayerLocalDay(new Date(), settings.location.timeZone)
  const date = selectedDate ?? today
  const schedule = calculateIslamicSchedule(date, settings)
  const day = useQuery({ queryKey: [...daysKey, date], queryFn: () => islamic.day(date) })
  const record = useMutation({
    mutationFn: ({ prayer, complete }: { prayer: TrackedPrayer; complete: boolean }) => islamic.setPrayer(date, prayer, complete),
    onSuccess: () => cache.invalidateQueries({ queryKey: daysKey })
  })
  const clock = (value: string | null) => formatPrayerTime(value, schedule.timeZone, language)
  const ar = language.startsWith('ar')
  return <Screen>
    <Label kind="title">{t.title}</Label>
    <Label kind="muted">{t.offline}</Label>
    <Card>
      <Label kind="heading">{t.prayerTimes}</Label>
      <View style={styles.wrap}>
        <Button title={t.previousDay} secondary disabled={date === '1900-01-01'}
          action={() => setSelectedDate(shiftPrayerDate(date, -1))} />
        <Button title={t.nextDay} secondary disabled={date === '2100-12-31'}
          action={() => setSelectedDate(shiftPrayerDate(date, 1))} />
        {date !== today && <Button title={t.today} secondary action={() => setSelectedDate(undefined)} />}
      </View>
      <DateField date={date} label={t.chooseDate} apply={setSelectedDate} />
      <Label>{prayerCityLabel(settings.location.city, language)} · {t[settings.method]}</Label>
      <Label kind="muted">{t.localTimes}</Label>
      <Label kind="heading">{t.yourPrayers}</Label>
      {prayerMoments.map(prayer => <View style={styles.row} key={prayer}>
        <View style={{ flex: 1 }}><Label>{t[prayer]} · {clock(schedule.times[prayer])}</Label></View>
        {prayer !== 'sunrise' && <PrayerToggle prayer={prayer} checked={day.data?.completedPrayers.includes(prayer) ?? false}
          pending={!day.data || record.isPending} label={t[prayer]} change={complete => record.mutate({ prayer, complete })} />}
      </View>)}
      {Object.values(schedule.times).some(value => value === null) && <Label kind="muted">{t.unavailableTimes}</Label>}
      <Notice error={day.error || record.error} />
      {schedule.ramadanActive && <Label>{t.suhoor} {clock(schedule.times.fajr)} · {t.iftar} {clock(schedule.times.maghrib)}</Label>}
    </Card>
    <Card>
      <Label kind="heading">{t.hijri}</Label>
      <Label>{hijriLabel(schedule.hijri, language)}</Label>
      <Label kind="muted">{t.hijriCivil}</Label>
    </Card>
    <Card>
      <Label kind="heading">{t.qibla}</Label>
      <Label>{schedule.qiblaDegrees === null ? t.unavailable :
        `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(schedule.qiblaDegrees)}° ${t.trueNorth}`}</Label>
      <Label kind="muted">{t.qiblaHint}</Label>
    </Card>
    <QuranSection date={date} logs={day.data?.quranLogs} t={t} />
    <Button title={t.preferences} secondary action={() => setPanel('preferences')} />
    <Button title={t.ramadan} secondary disabled={!stored.data} action={() => setPanel('ramadan')} />
    <Notice error={stored.error}>{preview && t.previewReady}</Notice>
    {panel === 'preferences' && <PreferencesSheet key={stored.data ? 'synced' : 'local'}
      input={{ ...settings }} t={t} language={language} stored={Boolean(stored.data)} close={() => setPanel(undefined)}
      preview={data => { setPreview(data); setPanel(undefined) }} saved={() => { setPreview(undefined); setPanel(undefined) }} />}
    {panel === 'ramadan' && stored.data && <RamadanSheet input={stored.data.ramadan} t={t} close={() => setPanel(undefined)} />}
    <Card>
      <Label kind="heading">{t.adhkar}</Label>
      {adhkar.map(item => <View style={styles.field} key={item.source}>
        <Label>{item.arabic}</Label>
        {!ar && <Label>{item.meaning}</Label>}
        <Label kind="muted">{t[item.count]} · {t[item.grade]}</Label>
        <Button title={item.reference[ar ? 'ar' : 'en']} secondary action={() => void Linking.openURL(item.source)} />
      </View>)}
    </Card>
    <View style={styles.wrap}>
      <Button title={t.notes} secondary action={() => navigation.push({ pathname: '/library', params: { section: 'notes' } })} />
      <Button title={t.resources} secondary action={() => navigation.push({ pathname: '/library', params: { section: 'resources' } })} />
      <Button title={t.habits} secondary action={() => navigation.push('/productivity')} />
    </View>
    <Label kind="heading">{t.methodology}</Label>
    <View style={styles.wrap}>{islamicCalculationSources.map(source =>
      <Button key={source.url} title={source.label} secondary action={() => void Linking.openURL(source.url)} />)}</View>
  </Screen>
}

function PrayerToggle({ prayer, checked, pending, label, change }: {
  prayer: TrackedPrayer; checked: boolean; pending: boolean; label: string; change: (value: boolean) => void
}) {
  return <Switch accessibilityLabel={label} testID={`prayer-check-${prayer}`} value={checked} onValueChange={change} disabled={pending} />
}

function DateField({ date, label, apply }: { date: string; label: string; apply: (date: string) => void }) {
  const [typed, setTyped] = useState<string>()
  return <Field label={label} placeholder="YYYY-MM-DD" maxLength={10} value={typed ?? date}
    onChangeText={value => {
      if (validPrayerDate(value)) { apply(value); setTyped(undefined) }
      else setTyped(value)
    }} onBlur={() => setTyped(undefined)} autoCorrect={false} />
}

function PreferencesSheet({ input, t, language, stored, close, preview, saved }: {
  input: IslamicSettings; t: IslamicCopy; language: string; stored: boolean; close: () => void
  preview: (input: IslamicSettingsWrite) => void; saved: () => void
}) {
  const cache = useQueryClient()
  const [draft, setDraft] = useState(input)
  const [latitude, setLatitude] = useState(String(input.location.latitude))
  const [longitude, setLongitude] = useState(String(input.location.longitude))
  const [offsets, setOffsets] = useState(Object.fromEntries(prayerMoments.map(prayer => [prayer, String(input.offsets[prayer])])))
  const [adjustment, setAdjustment] = useState(String(input.hijriAdjustment))
  const save = useMutation({ mutationFn: islamic.saveSettings, onSuccess: async result => {
    cache.setQueryData(settingsKey, result)
    await cache.invalidateQueries({ queryKey: daysKey })
    saved()
  } })
  const location = { ...draft.location, city: draft.location.city.trim(), timeZone: draft.location.timeZone.trim(),
    latitude: latitude.trim() ? Number(latitude) : NaN, longitude: longitude.trim() ? Number(longitude) : NaN }
  const preset = prayerCities.find(city => JSON.stringify(city) === JSON.stringify(location))?.city ?? ''
  const within = (value: string, max: number) => /^-?\d+$/.test(value) && Math.abs(Number(value)) <= max
  const valid = validPrayerLocation(location) && within(adjustment, 2) && prayerMoments.every(prayer => within(offsets[prayer], 120))
  const data: IslamicSettingsWrite = { location, method: draft.method, asrSchool: draft.asrSchool,
    reminders: draft.reminders, hijriAdjustment: Number(adjustment),
    offsets: Object.fromEntries(prayerMoments.map(prayer => [prayer, Number(offsets[prayer])])) as IslamicSettingsWrite['offsets'] }
  return <Sheet title={t.preferences} close={close}>
    <Choices label={t.preset} value={preset} options={[{ value: '', label: t.manual },
      ...prayerCities.map(city => ({ value: city.city, label: prayerCityLabel(city.city, language) }))]} choose={value => {
      const match = prayerCities.find(city => city.city === value)
      if (!match) { setDraft({ ...draft, location: { ...draft.location, city: '' } }); return }
      setDraft({ ...draft, location: match })
      setLatitude(String(match.latitude)); setLongitude(String(match.longitude))
    }} />
    <Field label={t.city} maxLength={100} value={draft.location.city}
      onChangeText={city => setDraft({ ...draft, location: { ...draft.location, city } })} />
    <Field label={t.timeZone} maxLength={100} value={draft.location.timeZone} autoCapitalize="none"
      onChangeText={timeZone => setDraft({ ...draft, location: { ...draft.location, timeZone } })} />
    <Field label={t.latitude} value={latitude} onChangeText={setLatitude} autoCorrect={false} />
    <Field label={t.longitude} value={longitude} onChangeText={setLongitude} autoCorrect={false} />
    <Choices label={t.method} options={prayerMethods.map(value => ({ value, label: t[value] }))}
      value={draft.method} choose={method => setDraft({ ...draft, method })} />
    <Choices label={t.asrSchool} value={draft.asrSchool}
      options={(['standard', 'hanafi'] as const).map(value => ({ value, label: t[value] }))}
      choose={asrSchool => setDraft({ ...draft, asrSchool })} />
    <Field label={t.hijriAdjustment} value={adjustment} maxLength={2} onChangeText={setAdjustment} />
    <Card><Label kind="heading">{t.offsets}</Label>
      {prayerMoments.map(prayer => <Field key={prayer} label={t[prayer]} value={offsets[prayer]} maxLength={4}
        onChangeText={value => setOffsets({ ...offsets, [prayer]: value })} />)}
    </Card>
    <Card><Label kind="heading">{t.reminders}</Label>
      <Label kind="muted">{t.remindersNote}</Label>
      {trackedPrayers.map(prayer => <Toggle key={prayer} label={t[prayer]} value={draft.reminders.includes(prayer)}
        change={value => setDraft({ ...draft, reminders: value ? [...draft.reminders, prayer] : draft.reminders.filter(item => item !== prayer) })} />)}
    </Card>
    <Notice error={save.error}>{!valid && t.validSettings}</Notice>
    <View style={styles.wrap}>
      <Button title={t.preview} secondary disabled={!valid} action={() => preview(data)} />
      <Button title={t.save} disabled={!valid || !stored || save.isPending} action={() => save.mutate(data)} />
    </View>
  </Sheet>
}

function RamadanSheet({ input, t, close }: { input: RamadanPlan; t: IslamicCopy; close: () => void }) {
  const cache = useQueryClient()
  const [draft, setDraft] = useState(input)
  const [minutes, setMinutes] = useState(String(input.suhoorMinutesBeforeFajr))
  const save = useMutation({ mutationFn: islamic.saveRamadan, onSuccess: async result => {
    cache.setQueryData(settingsKey, result)
    await cache.invalidateQueries({ queryKey: daysKey })
    close()
  } })
  const { startsOn, endsOn } = draft
  const datesValid = !startsOn && !endsOn || Boolean(startsOn && endsOn && validPrayerDate(startsOn) &&
    validPrayerDate(endsOn) && endsOn >= startsOn && Date.parse(endsOn) - Date.parse(startsOn) <= 30 * 86400000)
  const minutesValid = /^\d+$/.test(minutes) && Number(minutes) <= 180
  return <Sheet title={t.ramadan} close={close}>
    <Toggle label={t.enabled} value={draft.enabled} change={enabled => setDraft({ ...draft, enabled })} />
    <Label kind="muted">{t.ramadanDates}</Label>
    <Field label={t.start} placeholder="YYYY-MM-DD" maxLength={10} value={startsOn ?? ''}
      onChangeText={value => setDraft({ ...draft, startsOn: value || null })} />
    <Field label={t.end} placeholder="YYYY-MM-DD" maxLength={10} value={endsOn ?? ''}
      onChangeText={value => setDraft({ ...draft, endsOn: value || null })} />
    <Toggle label={t.suhoorReminder} value={draft.suhoorReminder} change={suhoorReminder => setDraft({ ...draft, suhoorReminder })} />
    <Toggle label={t.iftarReminder} value={draft.iftarReminder} change={iftarReminder => setDraft({ ...draft, iftarReminder })} />
    <Field label={t.suhoorMinutes} value={minutes} keyboardType="number-pad" maxLength={3} onChangeText={setMinutes} />
    <Notice error={save.error}>{!datesValid && t.ramadanInvalid}</Notice>
    <Button title={t.save} disabled={!datesValid || !minutesValid || save.isPending}
      action={() => save.mutate({ ...draft, suhoorMinutesBeforeFajr: Number(minutes) })} />
  </Sheet>
}

function QuranSection({ date, logs, t }: { date: string; logs?: QuranLog[]; t: IslamicCopy }) {
  const [archived, setArchived] = useState(false)
  const [editing, setEditing] = useState<QuranGoal | 'new'>()
  const goals = useQuery({ queryKey: [...goalsKey, archived], queryFn: () => islamic.goals(archived) })
  return <Card>
    <Label kind="heading">{t.quran}</Label>
    <Button title={t.addGoal} action={() => setEditing('new')} />
    <Toggle label={t.archived} value={archived} change={setArchived} />
    {goals.isPending && <Busy />}
    <Notice error={goals.error} />
    {goals.data?.length === 0 && <Label kind="muted">{archived ? t.noArchived : t.noGoals}</Label>}
    {goals.data?.map(goal => {
      const log = logs?.find(entry => entry.goalId === goal.id)
      return <GoalCard key={`${goal.id}-${date}-${JSON.stringify(log)}`} goal={goal} date={date} log={log}
        canRecord={Boolean(logs)} edit={() => setEditing(goal)} t={t} />
    })}
    {editing && <GoalSheet goal={editing === 'new' ? undefined : editing} t={t} close={() => setEditing(undefined)} />}
  </Card>
}

function GoalCard({ goal, date, log, canRecord, edit, t }: {
  goal: QuranGoal; date: string; log?: QuranLog; canRecord: boolean; edit: () => void; t: IslamicCopy
}) {
  const cache = useQueryClient()
  const [amount, setAmount] = useState(log ? String(log.amount) : '')
  const [passage, setPassage] = useState(log?.passage ?? '')
  const save = useMutation({
    mutationFn: () => islamic.saveLog(goal.id, date, { amount: Number(amount), passage: passage.trim() || null }),
    onSuccess: () => cache.invalidateQueries({ queryKey: daysKey })
  })
  const remove = useMutation({
    mutationFn: () => islamic.removeLog(goal.id, date), onSuccess: () => cache.invalidateQueries({ queryKey: daysKey })
  })
  const visibility = useMutation({
    mutationFn: () => islamic.updateGoal(goal.id, { title: goal.title, dailyTarget: goal.dailyTarget, archived: !goal.archived }),
    onSuccess: () => cache.invalidateQueries({ queryKey: goalsKey })
  })
  const pending = save.isPending || remove.isPending
  return <Card>
    <Label kind="heading">{goal.title}</Label>
    <Label kind="muted">{t[goal.kind]} · {t.target} {goal.dailyTarget} {t[goal.unit]}</Label>
    <View style={styles.wrap}>
      <Button title={t.editGoal} secondary action={edit} />
      <Button title={goal.archived ? t.restore : t.archive} secondary disabled={visibility.isPending} action={() => visibility.mutate()} />
    </View>
    {canRecord && (!goal.archived || log) && <>
      <Field label={t.amount} value={amount} keyboardType="number-pad" maxLength={5} onChangeText={setAmount} />
      <Field label={t.passage} value={passage} maxLength={200} onChangeText={setPassage} />
      <View style={styles.wrap}>
        <Button title={t.saveLog} disabled={pending || !positiveAmount(amount)} action={() => save.mutate()} />
        {log && <Button title={t.removeLog} secondary disabled={pending} action={() => remove.mutate()} />}
      </View>
    </>}
    <Notice error={save.error || remove.error || visibility.error} />
  </Card>
}

function GoalSheet({ goal, t, close }: { goal?: QuranGoal; t: IslamicCopy; close: () => void }) {
  const cache = useQueryClient()
  const [title, setTitle] = useState(goal?.title ?? '')
  const [kind, setKind] = useState<QuranGoalWrite['kind']>(goal?.kind ?? 'reading')
  const [unit, setUnit] = useState<QuranGoalWrite['unit']>(goal?.unit ?? 'pages')
  const [target, setTarget] = useState(String(goal?.dailyTarget ?? 1))
  const save = useMutation({ mutationFn: () => goal
    ? islamic.updateGoal(goal.id, { title, dailyTarget: Number(target), archived: goal.archived })
    : islamic.addGoal({ title, kind, unit, dailyTarget: Number(target) }),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: goalsKey }); close() }
  })
  return <Sheet title={goal ? t.editGoal : t.newGoal} close={close}>
    <Field label={t.goalTitle} value={title} maxLength={120} onChangeText={setTitle} />
    {!goal && <>
      <Choices label={t.goalType} value={kind} options={quranKinds.map(value => ({ value, label: t[value] }))} choose={setKind} />
      <Choices label={t.unit} value={unit} options={quranUnits.map(value => ({ value, label: t[value] }))} choose={setUnit} />
    </>}
    <Field label={t.target} value={target} keyboardType="number-pad" maxLength={5} onChangeText={setTarget} />
    <Notice error={save.error} />
    <Button title={t.saveGoal} disabled={save.isPending || !title.trim() || !positiveAmount(target)} action={() => save.mutate()} />
  </Sheet>
}

function positiveAmount(value: string) {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 10000
}


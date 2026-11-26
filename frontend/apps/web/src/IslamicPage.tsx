import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { BookOpen, Compass, Moon, Sun } from 'lucide-react'
import {
  adhkar, calculateIslamicSchedule, defaultIslamicSettings, formatPrayerTime, hijriLabel, islamicApi,
  islamicCalculationSources, islamicCopy, prayerCities, prayerCityLabel, prayerLocalDay, prayerMethods,
  prayerMoments, quranKinds, quranUnits, shiftPrayerDate, trackedPrayers, validPrayerDate, validPrayerLocation
} from '@lifeflow/api-client/islamic'
import type {
  IslamicCopy, IslamicLocation, IslamicSettings, IslamicSettingsWrite, QuranGoal, QuranGoalWrite,
  QuranLog, RamadanPlan, TrackedPrayer
} from '@lifeflow/api-client/islamic'
import { api } from './api'
import { Dialog, Loading, Message } from './ui'
import './IslamicPage.css'

const islamic = islamicApi(api)
const settingsKey = ['islamic', 'settings'] as const
const daysKey = ['islamic', 'day'] as const
const goalsKey = ['islamic', 'goals'] as const

export function IslamicPage() {
  const { i18n } = useTranslation()
  const language = i18n.language
  const t = islamicCopy(language)
  const cache = useQueryClient()
  const [selectedDate, setSelectedDate] = useState<string>()
  const [preview, setPreview] = useState<IslamicSettingsWrite>()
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

  return <div className="islamic-page stack">
    <section className="section-intro">
      <div><h1>{t.title}</h1><p>{t.offline}</p></div>
    </section>
    <div className="islamic-grid">
      <section className="panel islamic-panel stack">
        <h2><Sun size={20} aria-hidden />{t.prayerTimes}</h2>
        <div className="islamic-date">
          <button type="button" className="secondary" disabled={date === '1900-01-01'}
            onClick={() => setSelectedDate(shiftPrayerDate(date, -1))}>{t.previousDay}</button>
          <label>{t.chooseDate}<input type="date" min="1900-01-01" max="2100-12-31" value={date} dir="ltr"
            onChange={event => { if (validPrayerDate(event.target.value)) setSelectedDate(event.target.value) }} /></label>
          <button type="button" className="secondary" disabled={date === '2100-12-31'}
            onClick={() => setSelectedDate(shiftPrayerDate(date, 1))}>{t.nextDay}</button>
          {date !== today && <button type="button" className="secondary" onClick={() => setSelectedDate(undefined)}>{t.today}</button>}
        </div>
        <p><strong>{prayerCityLabel(settings.location.city, language)}</strong> · {t[settings.method]}</p>
        <p className="islamic-muted">{t.localTimes}</p>
        <fieldset className="islamic-fieldset">
          <legend>{t.yourPrayers}</legend>
          {prayerMoments.map(prayer => <div className="islamic-prayer" key={prayer}>
            {prayer === 'sunrise' ? <span>{t[prayer]}</span> : <label className="check-label">
              <input type="checkbox" disabled={!day.data || record.isPending}
                checked={day.data?.completedPrayers.includes(prayer) ?? false}
                onChange={event => record.mutate({ prayer, complete: event.target.checked })} />{t[prayer]}
            </label>}
            <time dateTime={schedule.times[prayer] ?? undefined}>{clock(schedule.times[prayer])}</time>
          </div>)}
        </fieldset>
        {Object.values(schedule.times).some(value => value === null) && <p className="islamic-muted">{t.unavailableTimes}</p>}
        <Message error={day.error || record.error} />
        {schedule.ramadanActive && <div className="islamic-prayer">
          <span>{t.suhoor} <strong>{clock(schedule.times.fajr)}</strong></span>
          <span>{t.iftar} <strong>{clock(schedule.times.maghrib)}</strong></span>
        </div>}
      </section>
      <div className="stack">
        <section className="panel islamic-panel stack">
          <h2><Moon size={20} aria-hidden />{t.hijri}</h2>
          <strong className="islamic-metric">{hijriLabel(schedule.hijri, language)}</strong>
          <p className="islamic-muted">{t.hijriCivil}</p>
        </section>
        <section className="panel islamic-panel stack">
          <h2><Compass size={20} aria-hidden />{t.qibla}</h2>
          {schedule.qiblaDegrees === null ? <p>{t.unavailable}</p> : <p>
            <strong className="islamic-metric">{new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(schedule.qiblaDegrees)}°</strong>
            {' '}{t.trueNorth}</p>}
          <p className="islamic-muted">{t.qiblaHint}</p>
        </section>
      </div>
    </div>
    <QuranPanel date={date} logs={day.data?.quranLogs} t={t} />
    <details className="panel islamic-panel">
      <summary>{t.preferences}</summary>
      <PrayerSettingsForm key={stored.data ? 'synced' : 'local'} initial={stored.data ?? defaultIslamicSettings}
        preview={setPreview} stored={Boolean(stored.data)} t={t} language={language} />
      <Message error={stored.error} />
    </details>
    <details className="panel islamic-panel">
      <summary>{t.ramadan}</summary>
      {stored.data ? <RamadanForm key={JSON.stringify(stored.data.ramadan)} input={stored.data.ramadan} t={t} /> :
        stored.isPending ? <Loading /> : <Message error={stored.error} />}
    </details>
    <section className="panel islamic-panel stack">
      <h2>{t.adhkar}</h2>
      {adhkar.map(item => <div className="islamic-dhikr" key={item.source}>
        <p lang="ar" dir="rtl">{item.arabic}</p>
        {!ar && <p>{item.meaning}</p>}
        <p className="islamic-muted">{t[item.count]} · {t[item.grade]} ·{' '}
          <a href={item.source} target="_blank" rel="noreferrer">{item.reference[ar ? 'ar' : 'en']}</a></p>
      </div>)}
    </section>
    <nav aria-label={t.title} className="islamic-links">
      <Link to="/library?section=notes">{t.notes}</Link>
      <Link to="/library?section=resources">{t.resources}</Link>
      <Link to="/productivity">{t.habits}</Link>
    </nav>
    <p className="islamic-links"><span>{t.methodology}</span>
      {islamicCalculationSources.map(source => <a key={source.url} href={source.url} target="_blank"
        rel="noreferrer">{source.label}</a>)}</p>
  </div>
}

function PrayerSettingsForm({ initial, preview, stored, t, language }: {
  initial: IslamicSettings; preview: (data?: IslamicSettingsWrite) => void; stored: boolean; t: IslamicCopy; language: string
}) {
  const cache = useQueryClient()
  const [location, setLocation] = useState(initial.location)
  const [showingPreview, setShowingPreview] = useState(false)
  const [validation, setValidation] = useState(false)
  const save = useMutation({ mutationFn: islamic.saveSettings, onSuccess: async data => {
    cache.setQueryData(settingsKey, data)
    setShowingPreview(false)
    preview(undefined)
    await cache.invalidateQueries({ queryKey: daysKey })
  } })
  const cityPreset = prayerCities.find(city => JSON.stringify(city) === JSON.stringify(location))?.city ?? ''
  function set<K extends keyof IslamicLocation>(key: K, value: IslamicLocation[K]) {
    setLocation(current => ({ ...current, [key]: value }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const input: IslamicSettingsWrite = {
      location: { ...location, city: location.city.trim(), timeZone: location.timeZone.trim() },
      method: fields.get('method') as IslamicSettingsWrite['method'],
      asrSchool: fields.get('asrSchool') as IslamicSettingsWrite['asrSchool'],
      hijriAdjustment: Number(fields.get('hijriAdjustment')),
      offsets: Object.fromEntries(prayerMoments.map(prayer => [prayer, Number(fields.get(prayer))])) as IslamicSettingsWrite['offsets'],
      reminders: trackedPrayers.filter(prayer => fields.has(`remind-${prayer}`))
    }
    const valid = validPrayerLocation(input.location)
    setValidation(!valid)
    if (!valid) return
    if (submitter?.getAttribute('value') === 'preview') {
      preview(input)
      setShowingPreview(true)
    } else save.mutate(input)
  }

  return <form className="stack islamic-details" onSubmit={submit}>
    <label>{t.preset}<select value={cityPreset} onChange={event => {
      const chosen = prayerCities.find(city => city.city === event.target.value)
      if (chosen) setLocation(chosen)
      else set('city', '')
    }}>
      <option value="">{t.manual}</option>
      {prayerCities.map(city => <option key={city.city} value={city.city}>{prayerCityLabel(city.city, language)}</option>)}
    </select></label>
    <div className="field-grid">
      <label>{t.city}<input required value={location.city} maxLength={100} onChange={event => set('city', event.target.value)} /></label>
      <label>{t.timeZone}<input required value={location.timeZone} maxLength={100} dir="ltr"
        onChange={event => set('timeZone', event.target.value)} /></label>
      <label>{t.latitude}<input type="number" step="any" min="-90" max="90" required dir="ltr"
        value={Number.isNaN(location.latitude) ? '' : location.latitude} onChange={event => set('latitude', event.target.valueAsNumber)} /></label>
      <label>{t.longitude}<input type="number" step="any" min="-180" max="180" required dir="ltr"
        value={Number.isNaN(location.longitude) ? '' : location.longitude} onChange={event => set('longitude', event.target.valueAsNumber)} /></label>
      <label>{t.method}<select name="method" defaultValue={initial.method}>
        {prayerMethods.map(method => <option value={method} key={method}>{t[method]}</option>)}
      </select></label>
      <label>{t.asrSchool}<select name="asrSchool" defaultValue={initial.asrSchool}>
        <option value="standard">{t.standard}</option><option value="hanafi">{t.hanafi}</option>
      </select></label>
      <label>{t.hijriAdjustment}<input name="hijriAdjustment" type="number" required min="-2" max="2" defaultValue={initial.hijriAdjustment} /></label>
    </div>
    <fieldset className="islamic-fieldset field-grid">
      <legend>{t.offsets}</legend>
      {prayerMoments.map(prayer => <label key={prayer}>{t[prayer]}<input name={prayer} type="number" required
        min="-120" max="120" defaultValue={initial.offsets[prayer]} /></label>)}
    </fieldset>
    <fieldset className="islamic-fieldset field-grid">
      <legend>{t.reminders}</legend>
      {trackedPrayers.map(prayer => <label className="check-label" key={prayer}><input type="checkbox" name={`remind-${prayer}`}
        defaultChecked={initial.reminders.includes(prayer)} />{t[prayer]}</label>)}
    </fieldset>
    <p className="islamic-muted">{t.remindersNote}</p>
    {validation && <p role="alert" className="message error">{t.validSettings}</p>}
    <Message error={save.error}>{showingPreview ? t.previewReady : save.isSuccess && t.settingsSaved}</Message>
    <div className="islamic-links">
      <button type="submit" value="preview" className="secondary">{t.preview}</button>
      <button type="submit" value="save" className="primary" disabled={!stored || save.isPending}>{t.save}</button>
    </div>
  </form>
}

function RamadanForm({ input, t }: { input: RamadanPlan; t: IslamicCopy }) {
  const cache = useQueryClient()
  const [invalid, setInvalid] = useState(false)
  const save = useMutation({ mutationFn: islamic.saveRamadan, onSuccess: async data => {
    cache.setQueryData(settingsKey, data)
    await cache.invalidateQueries({ queryKey: daysKey })
  } })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const startsOn = String(fields.get('startsOn') ?? '') || null
    const endsOn = String(fields.get('endsOn') ?? '') || null
    const valid = !startsOn && !endsOn || Boolean(startsOn && endsOn && endsOn >= startsOn &&
      Date.parse(endsOn) - Date.parse(startsOn) <= 30 * 86400000)
    setInvalid(!valid)
    if (valid) save.mutate({ startsOn, endsOn, enabled: fields.has('enabled'), suhoorReminder: fields.has('suhoor'),
      iftarReminder: fields.has('iftar'), suhoorMinutesBeforeFajr: Number(fields.get('minutes')) })
  }
  return <form onSubmit={submit} className="stack islamic-details">
    <label className="check-label"><input type="checkbox" name="enabled" defaultChecked={input.enabled} />{t.enabled}</label>
    <p className="islamic-muted">{t.ramadanDates}</p>
    <div className="field-grid">
      <label>{t.start}<input type="date" name="startsOn" min="1900-01-01" max="2100-12-31" defaultValue={input.startsOn ?? ''} /></label>
      <label>{t.end}<input type="date" name="endsOn" min="1900-01-01" max="2100-12-31" defaultValue={input.endsOn ?? ''} /></label>
      <label>{t.suhoorMinutes}<input type="number" name="minutes" min="0" max="180" required defaultValue={input.suhoorMinutesBeforeFajr} /></label>
    </div>
    <label className="check-label"><input type="checkbox" name="suhoor" defaultChecked={input.suhoorReminder} />{t.suhoorReminder}</label>
    <label className="check-label"><input type="checkbox" name="iftar" defaultChecked={input.iftarReminder} />{t.iftarReminder}</label>
    {invalid && <p className="message error" role="alert">{t.ramadanInvalid}</p>}
    <Message error={save.error}>{save.isSuccess && t.ramadanSaved}</Message>
    <button className="primary" type="submit" disabled={save.isPending}>{t.save}</button>
  </form>
}

function QuranPanel({ date, logs, t }: { date: string; logs?: QuranLog[]; t: IslamicCopy }) {
  const [archived, setArchived] = useState(false)
  const [editing, setEditing] = useState<QuranGoal | 'new'>()
  const goals = useQuery({ queryKey: [...goalsKey, archived], queryFn: () => islamic.goals(archived) })
  return <section className="panel islamic-panel stack">
    <div className="islamic-toolbar">
      <h2><BookOpen size={20} aria-hidden />{t.quran}</h2>
      <button className="primary" type="button" onClick={() => setEditing('new')}>{t.addGoal}</button>
    </div>
    <label className="check-label"><input type="checkbox" checked={archived} onChange={event => setArchived(event.target.checked)} />
      {t.archived}</label>
    {goals.isPending && <Loading />}
    <Message error={goals.error} />
    {goals.data?.length === 0 && <p className="islamic-muted">{archived ? t.noArchived : t.noGoals}</p>}
    {goals.data?.map(goal => <QuranGoalCard key={`${goal.id}-${date}`} goal={goal} date={date} t={t}
      log={logs?.find(log => log.goalId === goal.id)} canRecord={!!logs}
      edit={() => setEditing(goal)} />)}
    {editing && <GoalDialog goal={editing === 'new' ? undefined : editing} t={t} close={() => setEditing(undefined)} />}
  </section>
}

function QuranGoalCard({ goal, date, t, log, canRecord, edit }: {
  goal: QuranGoal; date: string; t: IslamicCopy; log?: QuranLog; canRecord: boolean; edit: () => void
}) {
  const cache = useQueryClient()
  const visibility = useMutation({
    mutationFn: () => islamic.updateGoal(goal.id, { title: goal.title, dailyTarget: goal.dailyTarget, archived: !goal.archived }),
    onSuccess: () => cache.invalidateQueries({ queryKey: goalsKey })
  })
  const save = useMutation({
    mutationFn: ({ amount, passage }: { amount: number; passage: string }) => islamic.saveLog(goal.id, date, { amount, passage: passage || null }),
    onSuccess: () => cache.invalidateQueries({ queryKey: daysKey })
  })
  const remove = useMutation({
    mutationFn: () => islamic.removeLog(goal.id, date), onSuccess: () => cache.invalidateQueries({ queryKey: daysKey })
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    save.mutate({ amount: Number(fields.get('amount')), passage: String(fields.get('passage') ?? '') })
  }
  return <article className="islamic-goal stack">
    <div className="islamic-toolbar">
      <div><h3 dir="auto">{goal.title}</h3><p className="islamic-muted">{t[goal.kind]} · {t.target} {goal.dailyTarget} {t[goal.unit]}</p></div>
      <div className="islamic-links">
        <button type="button" className="secondary" onClick={edit}>{t.editGoal}</button>
        <button type="button" className="secondary" disabled={visibility.isPending} onClick={() => visibility.mutate()}>
          {goal.archived ? t.restore : t.archive}</button>
      </div>
    </div>
    {canRecord && (!goal.archived || log) && <form key={JSON.stringify(log)} className="stack" onSubmit={submit}>
      <div className="field-grid">
        <label>{t.amount}<input type="number" name="amount" required min="1" max="10000" defaultValue={log?.amount} /></label>
        <label>{t.passage}<input name="passage" maxLength={200} defaultValue={log?.passage ?? ''} /></label>
      </div>
      <div className="islamic-links">
        <button className="primary" type="submit" disabled={save.isPending || remove.isPending}>{t.saveLog}</button>
        {log && <button className="secondary" type="button" disabled={save.isPending || remove.isPending}
          onClick={() => remove.mutate()}>{t.removeLog}</button>}
      </div>
    </form>}
    <Message error={save.error || remove.error || visibility.error} />
  </article>
}

function GoalDialog({ goal, t, close }: { goal?: QuranGoal; t: IslamicCopy; close: () => void }) {
  const cache = useQueryClient()
  const mutation = useMutation({
    mutationFn: (body: QuranGoalWrite) => goal ? islamic.updateGoal(goal.id, { ...body, archived: goal.archived }) : islamic.addGoal(body),
    onSuccess: async () => { await cache.invalidateQueries({ queryKey: goalsKey }); close() }
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    mutation.mutate({ title: String(fields.get('title')).trim(), dailyTarget: Number(fields.get('target')),
      kind: goal?.kind ?? fields.get('kind') as QuranGoalWrite['kind'], unit: goal?.unit ?? fields.get('unit') as QuranGoalWrite['unit'] })
  }
  return <Dialog title={goal ? t.editGoal : t.newGoal} close={close}>
    <form onSubmit={submit} className="stack">
      <label>{t.goalTitle}<input name="title" required maxLength={120} defaultValue={goal?.title} /></label>
      {!goal && <div className="field-grid">
        <label>{t.goalType}<select name="kind">{quranKinds.map(kind => <option key={kind} value={kind}>{t[kind]}</option>)}</select></label>
        <label>{t.unit}<select name="unit">{quranUnits.map(unit => <option key={unit} value={unit}>{t[unit]}</option>)}</select></label>
      </div>}
      <label>{t.target}<input type="number" name="target" required min="1" max="10000" defaultValue={goal?.dailyTarget || 1} /></label>
      <Message error={mutation.error} />
      <button className="primary" type="submit" disabled={mutation.isPending}>{t.saveGoal}</button>
    </form>
  </Dialog>
}

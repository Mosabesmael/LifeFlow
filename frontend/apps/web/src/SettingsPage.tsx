import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { KeyRound, MonitorSmartphone, SlidersHorizontal, UserRound } from 'lucide-react'
import { weekDays } from '@lifeflow/localization'
import type { Preferences, Profile } from '@lifeflow/shared-types'
import { api } from './api'
import { Loading, Message } from './ui'
import { AccountDataPanel } from './AccountDataPanel'

export function SettingsPage({ leave }: { leave: () => void }) {
  const { t, i18n } = useTranslation()
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.profile })
  const prefs = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const devices = useQuery({ queryKey: ['devices'], queryFn: api.devices })
  const client = useQueryClient()
  const revoke = useMutation({
    mutationFn: api.revoke,
    onSuccess: async (_, id) => {
      if (!id || devices.data?.find(device => device.id === id)?.isCurrent) { await api.clearSession(); leave() }
      else await client.invalidateQueries({ queryKey: ['devices'] })
    }
  })

  return <>
    <section className="section-intro"><h1>{t('settings')}</h1></section>
    <div className="settings-grid">
      {profile.data && <ProfileForm profile={profile.data} />}
      {prefs.data && <PreferencesForm input={prefs.data} />}
      {(prefs.isPending || profile.isPending) && <Loading />}
      <Message error={profile.error || prefs.error} />
      <PasswordForm leave={leave} />
      <AccountDataPanel leave={leave} />
      <section className="panel settings-panel">
        <h2><MonitorSmartphone size={20} />{t('devices')}</h2>
        {devices.isPending && <Loading />}
        <Message error={devices.error || revoke.error} />
        {devices.data?.length === 0 && <p>{t('noDevices')}</p>}
        {devices.data?.map(device => <div className="device-row" key={device.id}>
          <div><strong>{device.name}</strong>{device.isCurrent && <p>{t('thisDevice')}</p>}
            <p>{t('lastUsed', { date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
              .format(new Date(device.lastUsedAt)) })}</p></div>
          <button type="button" className="secondary" disabled={revoke.isPending} onClick={() => revoke.mutate(device.id)}>{t('revoke')}</button>
        </div>)}
        {!!devices.data?.length && <button type="button" className="text-button danger" disabled={revoke.isPending}
          onClick={() => { if (window.confirm(t('confirmRevokeAll'))) revoke.mutate(undefined) }}>{t('revokeAll')}</button>}
      </section>
    </div>
  </>
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const save = useMutation({ mutationFn: api.saveProfile, onSuccess: result => { client.setQueryData(['profile'], result) } })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate(String(new FormData(event.currentTarget).get('name')))
  }

  return <form className="panel settings-panel stack" onSubmit={submit}>
    <h2><UserRound size={20} />{t('profile')}</h2>
    <label>{t('email')}<input value={profile.email} readOnly dir="ltr" /></label>
    <label>{t('displayName')}<input name="name" defaultValue={profile.displayName} required maxLength={80} dir="auto" /></label>
    <Message error={save.error}>{save.isSuccess && t('saved')}</Message>
    <button className="primary" type="submit" disabled={save.isPending}>{t('save')}</button>
  </form>
}

function PreferencesForm({ input }: { input: Preferences }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: api.savePreferences,
    onSuccess: async result => {
      client.setQueryData(['preferences'], result)
      await client.invalidateQueries({ queryKey: ['tasks'] })
    }
  })
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const text = (key: string) => String(fields.get(key) ?? '')
    const time = (key: string) => text(key) ? `${text(key)}:00` : null
    save.mutate({
      language: text('language') as Preferences['language'], timeZone: text('timeZone'),
      theme: text('theme') as Preferences['theme'], firstDayOfWeek: Number(text('firstDay')),
      dateFormat: text('dateFormat') as Preferences['dateFormat'], timeFormat: text('timeFormat') as Preferences['timeFormat'],
      defaultReminderMinutes: Number(text('reminderMinutes')), quietStartsAt: time('quietStart'), quietEndsAt: time('quietEnd'),
      notificationsEnabled: fields.has('notifications'), islamicRemindersEnabled: fields.has('religiousReminders'),
      showIslamicOnDashboard: fields.has('showIslamic')
    })
  }
  const languages = [{ value: 'en', key: 'english' }, { value: 'ar', key: 'arabic' }]
  return <form className="panel settings-panel stack settings-preferences" onSubmit={submit}>
    <h2><SlidersHorizontal size={20} />{t('preferences')}</h2>
    <div className="field-grid">
      <label>{t('language')}<select name="language" aria-label={t('language')} defaultValue={input.language}>
        {languages.map(option => <option value={option.value} key={option.value}>{t(option.key)}</option>)}</select></label>
      <label>{t('timeZone')}<input name="timeZone" required maxLength={100} defaultValue={input.timeZone} dir="ltr" /></label>
      <label>{t('theme')}<select name="theme" defaultValue={input.theme}>
        {['system', 'light', 'dark'].map(value => <option value={value} key={value}>{t(value)}</option>)}</select></label>
      <label>{t('firstDay')}<select name="firstDay" defaultValue={input.firstDayOfWeek}>
        {weekDays.map((day, index) => <option value={index} key={day}>{t(day)}</option>)}</select></label>
      <label>{t('dateFormat')}<select name="dateFormat" defaultValue={input.dateFormat}>
        {['locale', 'iso'].map(value => <option value={value} key={value}>{t(value)}</option>)}</select></label>
      <label>{t('timeFormat')}<select name="timeFormat" defaultValue={input.timeFormat}>
        {['locale', '12h', '24h'].map(value => <option value={value} key={value}>{t(value)}</option>)}</select></label>
      <label>{t('reminderMinutes')}<input type="number" required name="reminderMinutes" min={0} max={10080} defaultValue={input.defaultReminderMinutes} /></label>
      <div />
      <label>{t('quietStart')}<input type="time" name="quietStart" defaultValue={input.quietStartsAt?.slice(0, 5)} /></label>
      <label>{t('quietEnd')}<input type="time" name="quietEnd" defaultValue={input.quietEndsAt?.slice(0, 5)} /></label>
    </div>
    <label className="check-label"><input type="checkbox" name="notifications" defaultChecked={input.notificationsEnabled} />{t('notifications')}</label>
    <label className="check-label"><input type="checkbox" name="religiousReminders" defaultChecked={input.islamicRemindersEnabled} />{t('religiousReminders')}</label>
    <label className="check-label"><input type="checkbox" name="showIslamic" defaultChecked={input.showIslamicOnDashboard} />{t('showIslamic')}</label>
    <Message error={save.error}>{save.isSuccess && t('saved')}</Message>
    <button className="primary" type="submit" disabled={save.isPending}>{t('save')}</button>
  </form>
}

function PasswordForm({ leave }: { leave: () => void }) {
  const { t } = useTranslation()
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError(undefined)
    try {
      await api.changePassword(String(data.get('current')), String(data.get('replacement')))
      await api.logout()
      leave()
    } catch (problem) { setError(problem) }
    finally { setBusy(false) }
  }

  return <form className="panel settings-panel stack" onSubmit={event => void submit(event)}>
    <h2><KeyRound size={20} />{t('changePassword')}</h2>
    <label>{t('currentPassword')}<input type="password" name="current" autoComplete="current-password" required maxLength={128} /></label>
    <label>{t('newPassword')}<input type="password" name="replacement" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
    <Message error={error} />
    <button className="primary" type="submit" disabled={busy}>{t('changePassword')}</button>
  </form>
}

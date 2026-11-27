import { useContext, useState } from 'react'
import { Alert, View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { weekDays } from '@lifeflow/localization'
import type { Preferences, Profile } from '@lifeflow/shared-types'
import { api } from './api'
import { AccountDataCard } from './AccountDataCard'
import { Busy, Button, Card, Choices, Field, Label, Notice, Screen, SessionExit, Toggle, styles } from './ui'

export function SettingsScreen() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const leave = useContext(SessionExit)
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.profile })
  const settings = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const devices = useQuery({ queryKey: ['devices'], queryFn: api.devices })
  const signOut = useMutation({ mutationFn: () => api.logout(), onSuccess: leave })
  const revoke = useMutation({
    mutationFn: api.revoke,
    onSuccess: async (_, id) => {
      if (!id || devices.data?.find(device => device.id === id)?.isCurrent) { await api.clearSession(); leave() }
      else await client.invalidateQueries({ queryKey: ['devices'] })
    }
  })
  return <Screen>
    <Label kind="title">{t('settings')}</Label>
    <Button title={t('signOut')} secondary disabled={signOut.isPending} action={() => signOut.mutate()} />
    <Notice error={signOut.error || profile.error || settings.error} />
    {(profile.isPending || settings.isPending) && <Busy />}
    {profile.data && <ProfileCard profile={profile.data} />}
    {settings.data && <PreferencesCard input={settings.data} />}
    <PasswordCard />
    <AccountDataCard />
    <Card>
      <Label kind="heading">{t('devices')}</Label>
      {devices.isPending && <Busy />}
      <Notice error={devices.error || revoke.error} />
      {devices.data?.length === 0 && <Label kind="muted">{t('noDevices')}</Label>}
      {devices.data?.map(device => <View style={styles.row} key={device.id}>
        <View style={{ flex: 1 }}><Label>{device.name}</Label>
          {device.isCurrent && <Label kind="muted">{t('thisDevice')}</Label>}</View>
        <Button title={t('revoke')} secondary disabled={revoke.isPending} action={() => revoke.mutate(device.id)} />
      </View>)}
      {!!devices.data?.length && <Button title={t('revokeAll')} secondary disabled={revoke.isPending} action={() =>
        Alert.alert(t('revokeAll'), t('confirmRevokeAll'), [
          { text: t('cancel'), style: 'cancel' },
          { text: t('revoke'), style: 'destructive', onPress: () => revoke.mutate(undefined) }
        ])} />}
    </Card>
  </Screen>
}

function ProfileCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [name, setName] = useState(profile.displayName)
  const save = useMutation({ mutationFn: () => api.saveProfile(name), onSuccess: data => { client.setQueryData(['profile'], data) } })
  return <Card>
    <Label kind="heading">{t('profile')}</Label>
    <Label kind="muted">{profile.email}</Label>
    <Field label={t('displayName')} value={name} onChangeText={setName} maxLength={80} />
    <Notice error={save.error}>{save.isSuccess && t('saved')}</Notice>
    <Button title={t('save')} disabled={!name.trim() || save.isPending} action={() => save.mutate()} />
  </Card>
}

function PreferencesCard({ input }: { input: Preferences }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(input)
  const [quietStart, setQuietStart] = useState(input.quietStartsAt?.slice(0, 5) || '')
  const [quietEnd, setQuietEnd] = useState(input.quietEndsAt?.slice(0, 5) || '')
  const client = useQueryClient()
  const save = useMutation({
    mutationFn: () => api.savePreferences({ ...draft, quietStartsAt: quietStart ? `${quietStart}:00` : null,
      quietEndsAt: quietEnd ? `${quietEnd}:00` : null }),
    onSuccess: async result => {
      client.setQueryData(['preferences'], result)
      await client.invalidateQueries({ queryKey: ['tasks'] })
    }
  })
  function set<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setDraft(current => ({ ...current, [key]: value }))
  }
  const quietValid = (!quietStart && !quietEnd) ||
    [quietStart, quietEnd].every(value => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))

  return <Card>
    <Label kind="heading">{t('preferences')}</Label>
    <Choices label={t('language')} value={draft.language} choose={language => set('language', language)}
      options={[{ value: 'en', label: t('english') }, { value: 'ar', label: t('arabic') }]} />
    <Field label={t('timeZone')} value={draft.timeZone} onChangeText={zone => set('timeZone', zone)} autoCapitalize="none" maxLength={100} />
    <Choices label={t('theme')} value={draft.theme} choose={theme => set('theme', theme)}
      options={(['system', 'light', 'dark'] as const).map(value => ({ value, label: t(value) }))} />
    <Choices label={t('firstDay')} value={String(draft.firstDayOfWeek)} choose={day => set('firstDayOfWeek', Number(day))}
      options={weekDays.map((day, index) => ({ value: String(index), label: t(day) }))} />
    <Choices label={t('dateFormat')} value={draft.dateFormat} choose={value => set('dateFormat', value)}
      options={(['locale', 'iso'] as const).map(value => ({ value, label: t(value) }))} />
    <Choices label={t('timeFormat')} value={draft.timeFormat} choose={value => set('timeFormat', value)}
      options={(['locale', '12h', '24h'] as const).map(value => ({ value, label: t(value) }))} />
    <Field label={t('reminderMinutes')} value={String(draft.defaultReminderMinutes)} keyboardType="number-pad"
      onChangeText={value => set('defaultReminderMinutes', Number(value.replace(/\D/g, '')))} />
    <Field label={t('quietStart')} value={quietStart} onChangeText={setQuietStart} placeholder="HH:MM" maxLength={5} />
    <Field label={t('quietEnd')} value={quietEnd} onChangeText={setQuietEnd} placeholder="HH:MM" maxLength={5} />
    <Toggle label={t('notifications')} value={draft.notificationsEnabled} change={value => set('notificationsEnabled', value)} />
    <Toggle label={t('religiousReminders')} value={draft.islamicRemindersEnabled} change={value => set('islamicRemindersEnabled', value)} />
    <Toggle label={t('showIslamic')} value={draft.showIslamicOnDashboard} change={value => set('showIslamicOnDashboard', value)} />
    <Notice error={save.error}>{!quietValid ? t('invalidInput') : save.isSuccess && t('saved')}</Notice>
    <Button title={t('save')} disabled={!quietValid || !draft.timeZone.trim() || save.isPending} action={() => save.mutate()} />
  </Card>
}

function PasswordCard() {
  const { t } = useTranslation()
  const [current, setCurrent] = useState('')
  const [replacement, setReplacement] = useState('')
  const leave = useContext(SessionExit)
  const change = useMutation({
    mutationFn: async () => { await api.changePassword(current, replacement); await api.logout() },
    onSuccess: leave
  })
  return <Card>
    <Label kind="heading">{t('changePassword')}</Label>
    <Field label={t('currentPassword')} value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />
    <Field label={t('newPassword')} value={replacement} onChangeText={setReplacement} secureTextEntry autoComplete="new-password" />
    <Notice error={change.error} />
    <Button title={t('changePassword')} disabled={!current || replacement.length < 12 || change.isPending}
      action={() => change.mutate()} />
  </Card>
}

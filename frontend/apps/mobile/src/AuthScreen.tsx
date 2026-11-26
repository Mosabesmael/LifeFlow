import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { languageOf } from '@lifeflow/localization'
import { api } from './api'
import { Button, Card, Field, Label, Notice, Screen } from './ui'

type Mode = 'login' | 'register' | 'forgot' | 'verify' | 'reset'

export function AuthScreen({ loggedIn }: { loggedIn: () => void }) {
  const { t, i18n } = useTranslation()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const language = languageOf(i18n.language)
  const title = { login: 'signInHeading', register: 'registerHeading', forgot: 'forgotPassword',
    verify: 'verifyEmail', reset: 'resetPassword' }[mode]
  const action = { login: 'signIn', register: 'register', forgot: 'resetPassword', verify: 'verifyEmail', reset: 'resetPassword' }[mode]

  function navigate(next: Mode) {
    setMode(next)
    setPassword('')
    setCode('')
    setMessage('')
    setError(undefined)
  }

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    setMessage('')
    try { await work() }
    catch (problem) { setError(problem) }
    finally { setBusy(false) }
  }

  function submit() {
    void run(async () => {
      switch (mode) {
        case 'login':
          await api.login(email, password, 'LifeFlow mobile')
          loggedIn()
          break
        case 'register':
          await api.register({ email, password, displayName: name, language,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' })
          setMessage('emailSent')
          break
        case 'forgot':
          await api.forgotPassword(email)
          setMessage('emailSent')
          break
        case 'verify':
          await api.confirmEmail(email, code)
          setMessage('emailVerified')
          break
        case 'reset':
          await api.resetPassword(email, code, password)
          setMessage('passwordReset')
          break
      }
    })
  }

  return <Screen>
    <Label kind="heading">LifeFlow</Label>
    <Label kind="muted">{t('tagline')}</Label>
    <Button title={t(language === 'ar' ? 'english' : 'arabic')} secondary
      action={() => void i18n.changeLanguage(language === 'ar' ? 'en' : 'ar')} />
    <Label kind="title">{t(title)}</Label>
    <Card>
      {mode === 'register' && <Field label={t('displayName')} value={name} onChangeText={setName} maxLength={80} autoComplete="name" />}
      <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
        keyboardType="email-address" maxLength={254} />
      {(mode === 'reset' || mode === 'verify') && <Field label={t('verificationCode')} value={code} onChangeText={setCode}
        autoCapitalize="none" autoCorrect={false} />}
      {(mode === 'login' || mode === 'register' || mode === 'reset') && <Field
        label={t(mode === 'reset' ? 'newPassword' : 'password')} value={password} onChangeText={setPassword}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'} secureTextEntry maxLength={128} />}
      <Notice error={error}>{message && t(message)}</Notice>
      <Button title={t(busy ? 'loading' : action)} disabled={busy || !email.includes('@') ||
        (mode === 'login' && !password) || (mode === 'register' && (password.length < 12 || !name.trim())) ||
        (mode === 'reset' && (!code.trim() || password.length < 12)) || (mode === 'verify' && !code.trim())} action={submit} />
    </Card>
    {mode === 'login' ? <>
      <Button title={t('register')} secondary action={() => navigate('register')} />
      <Button title={t('forgotPassword')} secondary action={() => navigate('forgot')} />
      <Button title={t('verifyEmail')} secondary action={() => navigate('verify')} />
      <Button title={t('resetPassword')} secondary action={() => navigate('reset')} />
    </> : <Button title={t('backToSignIn')} secondary action={() => navigate('login')} />}
    {mode === 'verify' && <Button title={t('resendVerification')} secondary disabled={busy || !email.includes('@')}
      action={() => void run(async () => { await api.resendVerification(email); setMessage('emailSent') })} />}
  </Screen>
}

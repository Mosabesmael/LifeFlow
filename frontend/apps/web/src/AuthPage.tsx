import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { languageOf } from '@lifeflow/localization'
import { api } from './api'
import { Brand, deviceTimeZone, Message } from './ui'

export type AuthMode = 'login' | 'register' | 'forgot' | 'verify' | 'reset'

export function AuthPage({ mode, signedIn }: { mode: AuthMode; signedIn: () => void }) {
  const { i18n, t } = useTranslation()
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [code, setCode] = useState(params.get('code') ?? '')
  const [error, setError] = useState<unknown>()
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const language = languageOf(i18n.language)
  const title = { login: 'signInHeading', register: 'registerHeading', forgot: 'forgotPassword',
    verify: 'verifyEmail', reset: 'resetPassword' }[mode]
  const action = { login: 'signIn', register: 'register', forgot: 'resetPassword',
    verify: 'verifyEmail', reset: 'resetPassword' }[mode]

  async function run(work: () => Promise<void>) {
    setError(undefined)
    setDone('')
    setBusy(true)
    try { await work() }
    catch (problem) { setError(problem) }
    finally { setBusy(false) }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    void run(async () => {
      switch (mode) {
        case 'login':
          await api.login(email, password, 'Web browser')
          signedIn()
          break
        case 'register':
          await api.register({ email, password, displayName: String(form.get('displayName')), language, timeZone: deviceTimeZone() })
          setDone('emailSent')
          break
        case 'forgot':
          await api.forgotPassword(email)
          setDone('emailSent')
          break
        case 'verify':
          await api.confirmEmail(email, code)
          setDone('emailVerified')
          break
        case 'reset':
          await api.resetPassword(email, code, password)
          setDone('passwordReset')
          break
      }
    })
  }

  return <div className="auth-layout">
    <aside className="auth-brand"><Brand /><div className="auth-decoration" aria-hidden="true"><i /><i /><i /></div>
      <p>{t('tagline')}</p></aside>
    <main className="auth-main">
      <div className="auth-mobile-brand"><Brand /></div>
      <div className="auth-card">
        <button type="button" className="text-button language-switch" onClick={() => void i18n.changeLanguage(language === 'en' ? 'ar' : 'en')}>
          {t(language === 'en' ? 'arabic' : 'english')}
        </button>
        <h1>{t(title)}</h1>
        <form className="stack" onSubmit={submit}>
          {mode === 'register' && <label>{t('displayName')}<input name="displayName" autoComplete="name" required maxLength={80} /></label>}
          <label>{t('email')}<input name="email" type="email" dir="ltr" value={email} onChange={event => setEmail(event.target.value)}
            autoComplete="email" required maxLength={254} /></label>
          {(mode === 'verify' || mode === 'reset') && <label>{t('verificationCode')}<input dir="ltr" value={code}
            onChange={event => setCode(event.target.value)} autoComplete="off" required /></label>}
          {['login', 'register', 'reset'].includes(mode) && <label>
            {t(mode === 'reset' ? 'newPassword' : 'password')}
            <input name="password" type="password" dir="ltr" required minLength={mode === 'login' ? undefined : 12}
              maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {mode !== 'login' && <small>{t('passwordHint')}</small>}
          </label>}
          <Message error={error}>{done && t(done)}</Message>
          <button className="primary auth-submit" type="submit" disabled={busy}>{t(busy ? 'loading' : action)}</button>
        </form>
        <div className="auth-links">
          {mode === 'login' ? <><Link to="/register">{t('register')}</Link><Link to="/forgot-password">{t('forgotPassword')}</Link>
            <Link to="/verify-email">{t('verifyEmail')}</Link></> : <Link to="/login">{t('backToSignIn')}</Link>}
          {mode === 'verify' && <button type="button" className="text-button" disabled={busy || !email.includes('@')}
            onClick={() => void run(async () => { await api.resendVerification(email); setDone('emailSent') })}>
            {t('resendVerification')}
          </button>}
        </div>
      </div>
    </main>
  </div>
}

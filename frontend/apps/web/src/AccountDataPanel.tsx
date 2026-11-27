import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { downloadArchive } from '@lifeflow/api-client'
import { api } from './api'
import { Dialog, Message } from './ui'

export function AccountDataPanel({ leave }: { leave: () => void }) {
  const { t } = useTranslation()
  const [action, setAction] = useState<'export' | 'delete'>()
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<unknown>()
  const label = action === 'delete' ? 'deleteAccount' : 'exportAccount'

  function close() {
    if (working) return
    setAction(undefined)
    setError(undefined)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password'))
    setWorking(true)
    setError(undefined)
    try {
      if (action === 'delete') {
        await api.eraseAccount(password)
        try { await api.clearSession(true) }
        finally { leave() }
      } else {
        downloadArchive(await api.exportAccount(password))
        setAction(undefined)
      }
    } catch (problem) { setError(problem) }
    finally { setWorking(false) }
  }

  return <section className="panel settings-panel stack">
    <h2>{t('accountData')}</h2>
    <button className="secondary" type="button" onClick={() => setAction('export')}>{t('exportAccount')}</button>
    <button className="text-button danger" type="button" onClick={() => setAction('delete')}>{t('deleteAccount')}</button>
    {action && <Dialog title={t(label)} close={close}>
      <form key={action} className="stack" onSubmit={event => void submit(event)}>
        <p>{t(action === 'delete' ? 'deleteAccountDetails' : 'exportAccountDetails')}</p>
        <label>{t('currentPassword')}<input type="password" name="password" autoComplete="current-password" required maxLength={128} /></label>
        <Message error={error} />
        <button className={action === 'delete' ? 'secondary danger' : 'primary'} type="submit" disabled={working}>
          {working ? t('loading') : t(label)}
        </button>
      </form>
    </Dialog>}
  </section>
}

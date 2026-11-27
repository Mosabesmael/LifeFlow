import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import { saveArchive } from './saveArchive'
import { Button, Card, Field, Label, Notice, SessionExit, Sheet } from './ui'

export function AccountDataCard() {
  const { t } = useTranslation()
  const leave = useContext(SessionExit)
  const [action, setAction] = useState<'export' | 'delete'>()
  const [password, setPassword] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<unknown>()
  const label = action === 'delete' ? 'deleteAccount' : 'exportAccount'

  function close() {
    if (working) return
    setAction(undefined)
    setPassword('')
    setError(undefined)
  }

  async function submit() {
    setWorking(true)
    setError(undefined)
    try {
      if (action === 'delete') {
        await api.eraseAccount(password)
        try { await api.clearSession(true) }
        finally { leave() }
      } else {
        await saveArchive(await api.exportAccount(password))
        setAction(undefined)
        setPassword('')
      }
    } catch (problem) { setError(problem) }
    finally { setWorking(false) }
  }

  return <Card>
    <Label kind="heading">{t('accountData')}</Label>
    <Button title={t('exportAccount')} secondary action={() => setAction('export')} />
    <Button title={t('deleteAccount')} secondary action={() => setAction('delete')} />
    {action && <Sheet title={t(label)} close={close}>
      <Label>{t(action === 'delete' ? 'deleteAccountDetails' : 'exportAccountDetails')}</Label>
      <Field label={t('currentPassword')} secureTextEntry autoComplete="current-password" maxLength={128}
        value={password} onChangeText={setPassword} editable={!working} />
      <Notice error={error} />
      <Button title={t(working ? 'loading' : label)} disabled={!password || working} action={() => void submit()} />
    </Sheet>}
  </Card>
}

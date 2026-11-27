import { useEffect, useState } from 'react'
import { AppState, Linking } from 'react-native'
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import { Button, Label, Notice, Sheet } from './ui'

export function IncomingShare() {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const [text, setText] = useState('')
  const [error, setError] = useState<unknown>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    function load() {
      const incoming = getSharedPayloads().find(item => ['text', 'url'].includes(item.shareType) && item.value.trim())
      setText(incoming?.value.trim().slice(0, 4000) ?? '')
    }
    load()
    const app = AppState.addEventListener('change', state => { if (state === 'active') load() })
    const links = Linking.addEventListener('url', load)
    return () => { app.remove(); links.remove() }
  }, [])

  function close() {
    clearSharedPayloads()
    setText('')
    setError(undefined)
  }

  async function save() {
    setSaving(true)
    try {
      const title = text.slice(0, 200).replace(/[\uD800-\uDBFF]$/, '')
      await api.saveTask({ title, description: text })
      close()
      await cache.invalidateQueries({ queryKey: ['tasks'] })
    } catch (problem) { setError(problem) }
    finally { setSaving(false) }
  }

  if (!text) return null
  return <Sheet title={t('shareToInbox')} close={() => { if (!saving) close() }}>
    <Label>{text}</Label>
    <Notice error={error} />
    <Button title={t('save')} disabled={saving} action={() => void save()} />
  </Sheet>
}

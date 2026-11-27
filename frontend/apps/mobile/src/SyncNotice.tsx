import { useEffect, useState, useSyncExternalStore } from 'react'
import { AppState, Platform, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from './api'
import { offline } from './offline'
import { Button, Label, Notice, styles } from './ui'

export function SyncNotice() {
  return offline ? <WorkspaceSync /> : null
}

function WorkspaceSync() {
  const store = offline!
  const { t } = useTranslation()
  const cache = useQueryClient()
  const status = useSyncExternalStore(store.subscribe, store.getStatus)
  const [error, setError] = useState<unknown>()
  const [resolving, setResolving] = useState(false)

  useEffect(() => {
    let active = true
    let running = false
    async function sync() {
      if (running || AppState.currentState === 'background' || Platform.OS === 'web' && !navigator.onLine) return
      running = true
      try {
        if (await api.syncWorkspace() && active) await refreshLists()
        if (active) setError(undefined)
      } catch (problem) { if (active) setError(problem) }
      finally { running = false }
    }
    const interval = setInterval(() => void sync(), 15_000)
    const app = AppState.addEventListener('change', state => { if (state === 'active') void sync() })
    const reconnect = () => { void sync() }
    if (Platform.OS === 'web') window.addEventListener('online', reconnect)
    void sync()
    return () => {
      active = false
      app.remove()
      clearInterval(interval)
      if (Platform.OS === 'web') window.removeEventListener('online', reconnect)
    }
  }, [cache])

  async function refreshLists() {
    await cache.invalidateQueries({ predicate: query => ['tasks', 'task', 'spaces', 'space', 'calendar'].includes(String(query.queryKey[0])) })
  }

  async function resolve(keep: boolean) {
    setResolving(true)
    try {
      await store.resolve(keep)
      await api.syncWorkspace()
      await refreshLists()
      setError(undefined)
    } catch (problem) { setError(problem) }
    finally { setResolving(false) }
  }

  if (!status.pending && !status.disconnected && !error) return null
  return <View style={{ paddingHorizontal: 18, paddingVertical: 6 }}>
    <Notice error={error}>{status.disconnected ? t('offlineWorkspace') :
      status.pending > 0 ? t('pendingChanges', { count: status.pending }) : undefined}</Notice>
    {status.issue && <>
      <Label>{t('syncDraft', { name: status.issue.draft })}</Label>
      {status.issue.server && <Label>{t('syncServer', { name: status.issue.server })}</Label>}
      <View style={styles.wrap}>
        {status.issue.canRetry && <Button title={t('syncKeep')} disabled={resolving} action={() => void resolve(true)} />}
        <Button title={t('syncDiscard')} secondary disabled={resolving} action={() => void resolve(false)} />
      </View>
    </>}
  </View>
}

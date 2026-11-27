import { useEffect, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api, offline } from './api'
import { Message } from './ui'

export function SyncBanner() {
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
      if (running || !navigator.onLine) return
      running = true
      try {
        if (await api.syncWorkspace() && active) await refreshLists()
        if (active) setError(undefined)
      } catch (problem) { if (active) setError(problem) }
      finally { running = false }
    }
    const interval = window.setInterval(() => void sync(), 15_000)
    const reconnect = () => { void sync() }
    window.addEventListener('online', reconnect)
    void sync()
    return () => {
      active = false
      window.removeEventListener('online', reconnect)
      window.clearInterval(interval)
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
  return <section className="connection-banner stack" aria-label={t('pendingChanges', { count: status.pending })}>
    <div role="status">{status.disconnected && <p>{t('offlineWorkspace')}</p>}
      {status.pending > 0 && <p>{t('pendingChanges', { count: status.pending })}</p>}</div>
    <Message error={error} />
    {status.issue && <>
      <p dir="auto">{t('syncDraft', { name: status.issue.draft })}</p>
      {status.issue.server && <p dir="auto">{t('syncServer', { name: status.issue.server })}</p>}
      <div className="row-actions">
        {status.issue.canRetry && <button className="primary" disabled={resolving} onClick={() => void resolve(true)}>{t('syncKeep')}</button>}
        <button className="secondary" disabled={resolving} onClick={() => void resolve(false)}>{t('syncDiscard')}</button>
      </div>
    </>}
  </section>
}

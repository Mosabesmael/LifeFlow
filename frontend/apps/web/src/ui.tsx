import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleAlert, X } from 'lucide-react'
import { errorKey } from '@lifeflow/localization'
import type { Page, Space } from '@lifeflow/shared-types'

export function Brand() {
  return <div className="brand"><img src="/lifeflow.svg" width="36" height="36" alt="" /><span>LifeFlow</span></div>
}

export function Message({ error, children }: { error?: unknown; children?: ReactNode }) {
  const { t } = useTranslation()
  if (!error && !children) return null
  return <p className={error ? 'message error' : 'message success'} role={error ? 'alert' : 'status'}>
    {error ? <><CircleAlert size={17} />{t(errorKey(error))}</> : children}
  </p>
}

export function Loading() {
  const { t } = useTranslation()
  return <p className="message" role="status">{t('loading')}</p>
}

export function Dialog({ title, close, children, className = '' }: { title: string; close: () => void; children: ReactNode; className?: string }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} className={`dialog ${className}`} aria-label={title} onCancel={event => { event.preventDefault(); close() }}>
    <div className="dialog-heading"><h2>{title}</h2><button className="icon-button" type="button" onClick={close}
      aria-label={t('close')}><X size={21} /></button></div>
    {children}
  </dialog>
}

export function Pagination<T>({ page, setPage }: { page: Page<T>; setPage: (page: number) => void }) {
  const { t } = useTranslation()
  if (page.pageNumber === 1 && page.total <= page.pageSize) return null
  return <div className="pagination">
    <button type="button" className="secondary" disabled={page.pageNumber <= 1}
      onClick={() => setPage(page.pageNumber - 1)}>{t('previous')}</button>
    <span>{t('page', { page: page.pageNumber })}</span>
    <button type="button" className="secondary" disabled={page.pageNumber * page.pageSize >= page.total}
      onClick={() => setPage(page.pageNumber + 1)}>{t('next')}</button>
  </div>
}

export function useSpaceName() {
  const { t } = useTranslation()
  return (space: Space) => space.isBuiltIn && space.name === 'Islamic Life' ? t('islamicLife') : space.name
}

export function deviceTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

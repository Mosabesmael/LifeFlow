import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { LockKeyhole, Plus } from 'lucide-react'
import { ApiError } from '@lifeflow/api-client'
import { api } from './api'
import { useSketchText } from './SketchHome'
import { Dialog, Message } from './ui'

const categories = ['positives', 'negatives', 'notes'] as const
type Category = typeof categories[number]
type Draft = { title: string; body: string; category: Category; version?: number }
type Entry = Draft & { id: string; updatedAt: string }

export function JournalPage() {
  const copy = useSketchText()
  const { t, i18n } = useTranslation()
  const [token, setToken] = useState('')
  const [rows, setRows] = useState<Entry[]>([])
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  const [listError, setListError] = useState<unknown>()
  const [editor, setEditor] = useState<Entry | 'new' | null>(null)
  const [category, setCategory] = useState<Category>('notes')

  function lock() {
    setToken('')
    setRows([])
    setEditor(null)
    setPage(1)
    setListError(undefined)
  }
  useEffect(() => {
    if (!token) return
    const timer = window.setTimeout(lock, 10 * 60 * 1000)
    return () => window.clearTimeout(timer)
  }, [token])
  useEffect(() => {
    if (!token) return
    let active = true
    setRows([])
    setBusy(true)
    setListError(undefined)
    void api.request<Entry[]>(`/journal?page=${page}`, { journalToken: token }).then(result => {
      if (active) setRows(result)
    }).catch(error => {
      if (!active) return
      if (error instanceof ApiError && error.code === 'journalLocked') lock()
      else setListError(error)
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [page, token])

  return <section className="stack">
    <header className="section-intro"><h1>{copy.journal}</h1>
      {token && <button className="secondary" type="button" onClick={lock}><LockKeyhole size={17} />{copy.lock}</button>}
    </header>
    {!token ? <Unlock unlocked={setToken} /> : <>
      <div className="filter-row">
        {categories.map(value => <button type="button" key={value} className={category === value ? 'primary' : 'secondary'}
          aria-pressed={category === value} onClick={() => setCategory(value)}>{copy[value]}</button>)}
        <button type="button" className="secondary" onClick={() => setEditor('new')}><Plus size={17} />{copy.newEntry}</button>
      </div>
      <Message error={listError} />
      {busy && <p role="status">{t('loading')}</p>}
      {!busy && !listError && !rows.some(row => row.category === category) && <p className="panel sketch-empty">{copy.emptyJournal}</p>}
      {rows.filter(row => row.category === category).map(row => <article key={row.id} className="panel stack sketch-journal-entry">
        <button className="text-button" type="button" onClick={() => setEditor(row)}><strong dir="auto">{row.title}</strong></button>
        <time dateTime={row.updatedAt}>{new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(row.updatedAt))}</time>
        <p dir="auto">{row.body}</p>
      </article>)}
      {(page > 1 || rows.length === 25) && <div className="filter-row">
        <button className="secondary" disabled={page === 1 || busy} onClick={() => setPage(page - 1)}>{t('previous')}</button>
        <button className="secondary" disabled={rows.length < 25 || busy} onClick={() => setPage(page + 1)}>{t('next')}</button>
      </div>}
      {editor && <Editor token={token} initial={editor === 'new' ? undefined : editor} category={category} close={() => setEditor(null)}
        expired={lock} saved={row => {
          setEditor(null)
          setCategory(row.category)
          if (page !== 1) setPage(1)
          else setRows(current => [row, ...current.filter(item => item.id !== row.id)].slice(0, 25))
        }} />}
    </>}
  </section>
}

function Unlock({ unlocked }: { unlocked: (token: string) => void }) {
  const copy = useSketchText()
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const action = useMutation({
    gcTime: 0,
    mutationFn: () => api.request<{ token: string }>('/journal/unlock', { method: 'POST', body: { password } }),
    onSettled: () => setPassword(''), onSuccess: result => unlocked(result.token)
  })
  const rejected = action.error instanceof ApiError && action.error.code === 'journalPassword'
  return <form className="panel stack sketch-unlock" onSubmit={event => { event.preventDefault(); action.mutate() }}>
    <LockKeyhole size={24} />
    <p>{copy.journalHint}</p>
    <label>{t('currentPassword')}<input type="password" autoComplete="current-password" required maxLength={128}
      value={password} onChange={event => setPassword(event.target.value)} /></label>
    {rejected ? <p className="message error" role="alert">{copy.badPassword}</p> : <Message error={action.error} />}
    <button className="primary" type="submit" disabled={action.isPending || !password}>{copy.unlock}</button>
  </form>
}

function Editor({ token, initial, category, close, expired, saved }: {
  token: string; initial?: Entry; category: Category; close: () => void; expired: () => void; saved: (row: Entry) => void
}) {
  const copy = useSketchText()
  const { t } = useTranslation()
  const [draft, setDraft] = useState<Draft>(initial ?? { title: '', body: '', category })
  const action = useMutation({ gcTime: 0, mutationFn: () => api.request<Entry>(initial ? `/journal/${initial.id}` : '/journal',
    { method: initial ? 'PUT' : 'POST', body: draft, journalToken: token }),
    onSuccess: saved,
    onError: error => { if (error instanceof ApiError && error.code === 'journalLocked') expired() }
  })
  return <Dialog title={initial?.title ?? copy.newEntry} close={close}>
    <form className="stack" onSubmit={event => { event.preventDefault(); action.mutate() }}>
      <label>{copy.journalTitle}<input autoFocus dir="auto" value={draft.title} required maxLength={200}
        onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
      <label>{copy.journalType}<select value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value as Category })}>
        {categories.map(value => <option key={value} value={value}>{copy[value]}</option>)}
      </select></label>
      <label>{copy.journalText}<textarea rows={6} dir="auto" value={draft.body} required maxLength={6000}
        onChange={event => setDraft({ ...draft, body: event.target.value })} /></label>
      <Message error={action.error} />
      <button type="submit" className="primary" disabled={action.isPending || !draft.title.trim() || !draft.body.trim()}>{t('save')}</button>
    </form>
  </Dialog>
}

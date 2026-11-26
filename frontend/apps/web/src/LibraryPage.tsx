import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { BookOpen, Search } from 'lucide-react'
import { conversionRequestId, library, linkTypes, progressStates, resourceTypes, searchKinds, toLibraryInput } from '@lifeflow/api-client/library'
import type { LibraryAction, LibraryEntry, LibraryInput, LibraryKind, LibraryProgress, LibraryResourceType, LibrarySearchKind,
  LibrarySearchResult, LibrarySection, LibraryState, LibraryTarget } from '@lifeflow/api-client/library'
import { productivity } from '@lifeflow/api-client/productivity'
import { formatStorage, libraryCopy, parseLibraryMarkdown } from '@lifeflow/localization/library'
import { api } from './api'
import { Dialog, Loading, Message, Pagination, useSpaceName } from './ui'
import './LibraryPage.css'

const service = library(api)
const projectsApi = productivity(api)
type Section = LibrarySection | 'search'
type ComposeKind = Exclude<LibraryKind, 'brainDump'>
type Copy = ReturnType<typeof libraryCopy>
const sections: Section[] = ['notes', 'brainDump', 'resources', 'search']
const states: LibraryState[] = ['active', 'archived', 'trash']

function useLibraryCopy() {
  const { i18n } = useTranslation()
  return libraryCopy(i18n.language)
}

export function LibraryPage() {
  const copy = useLibraryCopy()
  const [params, setParams] = useSearchParams()
  const selected = params.get('section') as Section | null
  const section = selected && sections.includes(selected) ? selected : 'notes'
  const requested = params.get('new')
  const compose = requested === 'file' || requested === 'link' || requested === 'note' ? requested : undefined
  const entry = params.get('entry') ?? undefined
  const project = params.get('projectId') ?? undefined
  const task = params.get('taskId') ?? undefined
  const client = useQueryClient()

  function closeCompose() {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      next.delete('new')
      return next
    }, { replace: true })
  }

  return <div className="library-page">
    <section className="section-intro"><h1>{copy.library}</h1></section>
    <nav className="library-tabs" aria-label={copy.library}>
      {sections.map(value => <Link key={value} to={`/library?section=${value}`} aria-current={section === value ? 'page' : undefined}>
        {value === 'search' && <Search size={17} aria-hidden="true" />}{copy[value]}
      </Link>)}
    </nav>
    {section === 'search' ? <LibrarySearch /> : section === 'brainDump' ? <Drafts key={entry} entryId={entry} />
      : <Collection key={`${section}-${entry}-${project}`} section={section} entryId={entry} projectId={project}
        compose={kind => setParams({ section, new: kind, ...(project ? { projectId: project } : {}) })} />}
    {compose && <Editor key={compose} kind={compose} projectId={project} taskId={task} close={closeCompose} saved={() => {
      void client.invalidateQueries({ queryKey: ['library'] })
      closeCompose()
    }} />}
  </div>
}

function LibrarySearch() {
  const copy = useLibraryCopy()
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<LibrarySearchKind>()
  const [page, setPage] = useState(1)
  const results = useQuery({ queryKey: ['library', 'search', query, kind, page], queryFn: () => service.search(query, kind, page), enabled: !!query })
  return <section className="panel library-panel" aria-label={copy.search}>
    <form className="filter-row" onSubmit={event => { event.preventDefault(); setQuery(text.trim()); setPage(1) }}>
      <label className="search"><Search size={17} aria-hidden="true" /><input type="search" maxLength={120} value={text}
        aria-label={copy.searchPlaceholder} placeholder={copy.searchPlaceholder} onChange={event => setText(event.target.value)} /></label>
      <select aria-label={copy.type} value={kind ?? ''} onChange={event => { setKind(event.target.value as LibrarySearchKind || undefined); setPage(1) }}>
        <option value="">{copy.all}</option>{searchKinds.map(value => <option key={value} value={value}>{copy[value]}</option>)}
      </select>
      <button type="submit">{copy.search}</button>
    </form>
    {!query ? <p className="empty">{copy.startSearch}</p> : results.isPending ? <Loading /> : <Message error={results.error} />}
    {results.data && (results.data.items.length ? <ul className="library-results">{results.data.items.map(result => <li key={`${result.kind}-${result.id}`}>
      <Link to={resultPath(result)}><bdi>{result.title}</bdi><span>{copy[result.kind]}</span></Link>
    </li>)}</ul> : <p className="empty">{copy.noMatches}</p>)}
    {results.data && <Pagination page={results.data} setPage={setPage} />}
  </section>
}

function resultPath(result: LibrarySearchResult) {
  switch (result.kind) {
    case 'task': return `/tasks?item=${result.id}&q=${encodeURIComponent(result.title)}`
    case 'space': return `/spaces?item=${result.id}&q=${encodeURIComponent(result.title)}`
    case 'project': return `/productivity?section=projects&item=${result.id}&q=${encodeURIComponent(result.title)}`
    case 'goal': return `/productivity?section=goals&item=${result.id}&q=${encodeURIComponent(result.title)}`
    case 'note': return `/library?section=notes&entry=${result.id}`
    case 'brainDump': return `/library?section=brainDump&entry=${result.id}`
    case 'resource': return `/library?section=resources&entry=${result.id}`
  }
}

function Collection({ section, entryId, projectId, compose }: {
  section: 'notes' | 'resources'; entryId?: string; projectId?: string; compose: (kind: ComposeKind) => void
}) {
  const copy = useLibraryCopy()
  const { i18n } = useTranslation()
  const spaceName = useSpaceName()
  const client = useQueryClient()
  const [state, setState] = useState<LibraryState>('active')
  const [q, setQuery] = useState('')
  const [spaceId, setSpace] = useState<string>()
  const [type, setType] = useState<LibraryResourceType>()
  const [progress, setProgress] = useState<LibraryProgress>()
  const [favorite, setFavorite] = useState(false)
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<LibraryEntry>()
  const [confirm, setConfirm] = useState<LibraryEntry>()
  const [preview, setPreview] = useState<{ title: string; address: string }>()
  const filter = { section, state, q, spaceId, projectId, resourceType: type, progress, favorite, page }
  const entries = useQuery({ queryKey: ['library', filter], queryFn: () => service.list(filter), enabled: !entryId })
  const entry = useQuery({ queryKey: ['library', 'entry', entryId], queryFn: () => service.entry(entryId!), enabled: !!entryId })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const storage = useQuery({ queryKey: ['library', 'storage'], queryFn: service.storage, enabled: section === 'resources' })
  const refresh = () => client.invalidateQueries({ queryKey: ['library'] })
  const change = useMutation({ mutationFn: ({ item, action }: { item: LibraryEntry; action: LibraryAction }) => service.state(item, action),
    onSettled: refresh })
  const download = useMutation({ mutationFn: async ({ item, preview }: { item: LibraryEntry; preview: boolean }) => {
    const address = await service.download(item.id, preview)
    if (preview) setPreview({ title: item.title, address })
    else {
      const anchor = document.createElement('a')
      anchor.href = address
      anchor.referrerPolicy = 'no-referrer'
      anchor.click()
    }
  } })
  const items = entryId ? entry.data ? [entry.data] : [] : entries.data?.items ?? []
  return <section className="panel library-panel" aria-label={copy[section]}>
    <header className="panel-heading">
      <h2><BookOpen size={20} aria-hidden="true" />{copy[section]}</h2>
      <div className="library-actions">
        {section === 'notes' ? <button type="button" onClick={() => compose('note')}>{copy.addNote}</button> : <>
          <button type="button" onClick={() => compose('link')}>{copy.addLink}</button>
          <button type="button" className="secondary" onClick={() => compose('file')}>{copy.addFile}</button>
        </>}
      </div>
    </header>
    {storage.data && <p className="library-meta">{copy.storage} · {formatStorage(storage.data.usedBytes, i18n.language)} / {formatStorage(storage.data.quotaBytes, i18n.language)}</p>}
    {!entryId && <div className="filter-row">
      <label className="search"><Search size={17} aria-hidden="true" /><input type="search" maxLength={120} value={q}
        aria-label={copy.searchPlaceholder} placeholder={copy.searchPlaceholder} onChange={event => { setQuery(event.target.value); setPage(1) }} /></label>
      <select aria-label={copy[section]} value={state} onChange={event => { setState(event.target.value as LibraryState); setPage(1) }}>
        {states.map(value => <option key={value} value={value}>{copy[value]}</option>)}
      </select>
      <select aria-label={copy.space} value={spaceId ?? ''} onChange={event => { setSpace(event.target.value || undefined); setPage(1) }}>
        <option value="">{copy.space} · {copy.all}</option>
        {spaces.data?.items.map(value => <option key={value.id} value={value.id}>{spaceName(value)}</option>)}
      </select>
      {section === 'resources' && <>
        <select aria-label={copy.resourceType} value={type ?? ''} onChange={event => { setType(event.target.value as LibraryResourceType || undefined); setPage(1) }}>
          <option value="">{copy.resourceType} · {copy.all}</option>
          {resourceTypes.map(value => <option key={value} value={value}>{copy[value]}</option>)}
        </select>
        <select aria-label={copy.progress} value={progress ?? ''} onChange={event => { setProgress(event.target.value as LibraryProgress || undefined); setPage(1) }}>
          <option value="">{copy.progress} · {copy.all}</option>
          {progressStates.map(value => <option key={value} value={value}>{copy[value]}</option>)}
        </select>
        <label className="library-check"><input type="checkbox" checked={favorite} onChange={event => { setFavorite(event.target.checked); setPage(1) }} />{copy.favorites}</label>
      </>}
    </div>}
    {(entryId ? entry.isPending : entries.isPending) && <Loading />}
    <Message error={entry.error || entries.error || change.error || download.error} />
    {items.length === 0 && (entry.isSuccess || entries.isSuccess) && <p className="empty">{copy.empty}</p>}
    {items.map(item => <article className="library-entry" key={item.id}>
      <h3 dir="auto">{item.title}</h3>
      <EntryBody entry={item} />
      {item.kind !== 'note' && <p className="library-meta">{item.resourceType && copy[item.resourceType]} · {copy[item.progress]}</p>}
      {item.tags && <p className="library-meta" dir="auto">{item.tags}</p>}
      <div className="library-actions">
        {item.deletedAt ? <button type="button" className="secondary" disabled={change.isPending}
          onClick={() => change.mutate({ item, action: 'restore' })}>{copy.restore}</button> : <>
          {item.url && <a className="secondary library-anchor" href={item.url} target="_blank" rel="noreferrer">{copy.openLink}</a>}
          {item.fileName && <button className="secondary" type="button" disabled={download.isPending}
            onClick={() => download.mutate({ item, preview: false })}>{copy.download}</button>}
          {item.contentType && item.contentType !== 'application/pdf' && <button className="secondary" type="button" disabled={download.isPending}
            onClick={() => download.mutate({ item, preview: true })}>{copy.preview}</button>}
          <button className="secondary" type="button" onClick={() => setEditing(item)}>{copy.edit}</button>
          {item.kind === 'note' ? <button className="secondary" type="button" disabled={change.isPending}
            onClick={() => change.mutate({ item, action: item.isPinned ? 'unpin' : 'pin' })}>{copy[item.isPinned ? 'unpin' : 'pin']}</button>
            : <button className="secondary" type="button" disabled={change.isPending}
              onClick={() => change.mutate({ item, action: item.isFavorite ? 'unfavorite' : 'favorite' })}>{copy[item.isFavorite ? 'unfavorite' : 'favorite']}</button>}
          <button className="secondary" type="button" disabled={change.isPending}
            onClick={() => change.mutate({ item, action: item.archivedAt ? 'unarchive' : 'archive' })}>{copy[item.archivedAt ? 'unarchive' : 'archive']}</button>
          <button className="secondary" type="button" disabled={change.isPending}
            onClick={() => item.kind === 'file' ? setConfirm(item) : change.mutate({ item, action: 'trash' })}>
            {copy[item.kind === 'file' ? 'removeFile' : 'remove']}
          </button>
        </>}
      </div>
    </article>)}
    {!entryId && entries.data && <Pagination page={entries.data} setPage={setPage} />}
    {editing && <Editor entry={editing} kind={editing.kind as ComposeKind} close={() => setEditing(undefined)} saved={() => {
      setEditing(undefined)
      void refresh()
    }} />}
    {confirm && <Dialog title={copy.confirmDelete} close={() => setConfirm(undefined)}>
      <p dir="auto">{confirm.title}</p><button type="button" onClick={() => { change.mutate({ item: confirm, action: 'trash' }); setConfirm(undefined) }}>{copy.confirm}</button>
    </Dialog>}
    {preview && <Dialog title={`${copy.preview} · ${preview.title}`} close={() => setPreview(undefined)}>
      <iframe className="library-preview" src={preview.address} title={preview.title} sandbox="" referrerPolicy="no-referrer" />
    </Dialog>}
  </section>
}

function EntryBody({ entry }: { entry: LibraryEntry }) {
  if (!entry.body) return null
  if (entry.format !== 'markdown') return <p className="library-plain" dir="auto">{entry.body}</p>
  const inline = (line: ReturnType<typeof parseLibraryMarkdown>[number]['lines'][number]) => line.map((token, index) => {
    if (token.type === 'strong') return <strong key={index}>{token.text}</strong>
    if (token.type === 'emphasis') return <em key={index}>{token.text}</em>
    if (token.type === 'code') return <code key={index}>{token.text}</code>
    if (token.type === 'link') return <a key={index} href={token.url} target="_blank" rel="noreferrer">{token.text}</a>
    return <span key={index}>{token.text}</span>
  })
  return <div className="library-markdown" dir="auto">{parseLibraryMarkdown(entry.body).map((block, index) => {
    if (block.type === 'list') return <ul key={index}>{block.lines.map((line, item) => <li key={item}>{inline(line)}</li>)}</ul>
    if (block.type === 'heading') return <h4 key={index}>{inline(block.lines[0])}</h4>
    if (block.type === 'code') return <pre dir="ltr" key={index}>{inline(block.lines[0])}</pre>
    return <p key={index}>{inline(block.lines[0])}</p>
  })}</div>
}

function Editor({ entry, kind, projectId, taskId, close, saved }: {
  entry?: LibraryEntry; kind: ComposeKind; projectId?: string; taskId?: string; close: () => void; saved: () => void
}) {
  const copy = useLibraryCopy()
  const spaceName = useSpaceName()
  const [form, setForm] = useState<LibraryInput>(entry ? toLibraryInput(entry) : { kind, projectId, taskId })
  const [file, setFile] = useState<File>()
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const tasks = useQuery({ queryKey: ['tasks', 'library-choices'], queryFn: () => api.tasks({ pageSize: 100 }) })
  const projects = useQuery({ queryKey: ['productivity', 'library-projects'], queryFn: () => projectsApi.projects() })
  const upload = kind === 'file' && !entry
  const mutation = useMutation({ mutationFn: () => {
    if (!upload || !file) return service.save(form, entry?.id)
    const data = new FormData()
    data.append('file', file)
    for (const field of ['title', 'body', 'tags', 'spaceId', 'projectId', 'taskId'] as const) if (form[field]) data.append(field, form[field])
    return service.upload(data)
  }, onSuccess: saved })
  const set = <K extends keyof LibraryInput>(key: K, value: LibraryInput[K]) => setForm(current => ({ ...current, [key]: value }))
  const title = entry ? copy.edit : copy[kind === 'note' ? 'addNote' : kind === 'link' ? 'addLink' : 'addFile']

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!upload || file) mutation.mutate()
  }

  return <Dialog title={title} close={close}>
    <form className="form-grid" onSubmit={submit}>
      <label>{copy.title}<input dir="auto" value={form.title ?? ''} maxLength={200} required={!upload} onChange={event => set('title', event.target.value)} /></label>
      {upload && <label>{copy.chooseFile}<input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.md" required
        onChange={event => setFile(event.target.files?.[0])} /><small>{copy.acceptedFiles}</small></label>}
      {kind === 'link' && <>
        <label>{copy.url}<input dir="ltr" type="url" maxLength={2048} required value={form.url ?? ''} onChange={event => set('url', event.target.value)} /></label>
        <label>{copy.resourceType}<select value={form.resourceType ?? 'website'} onChange={event => set('resourceType', event.target.value as LibraryResourceType)}>
          {linkTypes.map(value => <option key={value} value={value}>{copy[value]}</option>)}
        </select></label>
      </>}
      <label>{copy[kind === 'note' ? 'noteBody' : 'body']}<textarea dir="auto" value={form.body ?? ''} rows={5}
        maxLength={32000} onChange={event => set('body', event.target.value)} /></label>
      {kind === 'note' && <label>{copy.format}<select value={form.format ?? 'text'} onChange={event => set('format', event.target.value as LibraryInput['format'])}>
        <option value="text">{copy.text}</option><option value="markdown">{copy.markdown}</option>
      </select></label>}
      {kind !== 'note' && !upload && <label>{copy.progress}<select value={form.progress ?? 'notStarted'}
        onChange={event => set('progress', event.target.value as LibraryProgress)}>
        {progressStates.map(value => <option key={value} value={value}>{copy[value]}</option>)}
      </select></label>}
      <label>{copy.tags}<input dir="auto" value={form.tags ?? ''} maxLength={400} onChange={event => set('tags', event.target.value)} /></label>
      <label>{copy.space}<select value={form.spaceId ?? ''} onChange={event => set('spaceId', event.target.value || undefined)}>
        <option value="">—</option>{spaces.data?.items.map(item => <option key={item.id} value={item.id}>{spaceName(item)}</option>)}
      </select></label>
      <label>{copy.project}<select value={form.projectId ?? ''} onChange={event => set('projectId', event.target.value || undefined)}>
        <option value="">—</option>{projects.data?.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <label>{copy.task}<select value={form.taskId ?? ''} onChange={event => set('taskId', event.target.value || undefined)}>
        <option value="">—</option>{tasks.data?.items.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <Message error={mutation.error || spaces.error || projects.error || tasks.error} />
      <button disabled={mutation.isPending} type="submit">{mutation.isPending ? copy[upload ? 'uploading' : 'saving'] : copy.save}</button>
    </form>
  </Dialog>
}

function Drafts({ entryId }: { entryId?: string }) {
  const copy = useLibraryCopy()
  const client = useQueryClient()
  const [body, setBody] = useState('')
  const [record, setRecord] = useState<LibraryEntry>()
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ id: string; target: LibraryTarget }>()
  const [page, setPage] = useState(1)
  const current = useRef<LibraryEntry | undefined>(undefined)
  const pending = useRef<Promise<LibraryEntry | undefined> | undefined>(undefined)
  const editor = useRef<HTMLTextAreaElement>(null)
  const history = useQuery({ queryKey: ['library', 'drafts', page], queryFn: () => service.list({ section: 'brainDump', page }) })
  const initial = useQuery({ queryKey: ['library', 'draft', entryId], queryFn: () => service.entry(entryId!), enabled: !!entryId })
  const dirty = !!body.trim() && body !== record?.body

  const open = useCallback((entry?: LibraryEntry) => {
    current.current = entry
    setRecord(entry)
    setBody(entry?.body ?? '')
    setError(undefined)
    setResult(undefined)
  }, [])
  const opened = useRef(false)
  useEffect(() => {
    if (initial.data && !opened.current) { opened.current = true; open(initial.data) }
  }, [initial.data, open])

  const persist = useCallback(async function saveDraft(text: string): Promise<LibraryEntry | undefined> {
    if (pending.current) {
      await pending.current
      return saveDraft(text)
    }
    const latest = current.current
    if (!text.trim() || text === latest?.body) return latest
    setBusy(true)
    setError(undefined)
    const operation = service.save({ kind: 'brainDump', body: text, version: latest?.version }, latest?.id)
    pending.current = operation
    try {
      const entry = await operation
      current.current = entry
      setRecord(entry)
      void client.invalidateQueries({ queryKey: ['library', 'drafts'] })
      return entry
    } catch (failure) {
      setError(failure)
      throw failure
    } finally {
      pending.current = undefined
      setBusy(false)
    }
  }, [client])

  useEffect(() => {
    if (!dirty || error) return
    const timeout = window.setTimeout(() => { void persist(body).catch(() => undefined) }, 500)
    return () => window.clearTimeout(timeout)
  }, [body, dirty, error, persist])

  const convert = useMutation({ mutationFn: async (target: LibraryTarget) => {
    const field = editor.current
    const selected = field && body.slice(field.selectionStart, field.selectionEnd)
    const entry = await persist(body)
    if (!entry) return undefined
    return service.convert(entry, target, conversionRequestId(), selected || undefined)
  }, onSuccess: value => {
    setResult(value)
    void client.invalidateQueries({ queryKey: ['library'] })
    void client.invalidateQueries({ queryKey: ['tasks'] })
  } })

  return <section className="panel library-panel">
    <header className="panel-heading"><h2>{copy.brainDump}</h2><button type="button" className="secondary"
      disabled={busy || dirty || convert.isPending} onClick={() => open()}>{copy.addDraft}</button></header>
    <label className="library-editor">{copy.draftBody}<textarea ref={editor} dir="auto" rows={9} maxLength={32000} value={body}
      disabled={!!entryId && initial.isPending} onChange={event => { setBody(event.target.value); setResult(undefined) }}
      onBlur={() => { if (dirty && !error) void persist(body).catch(() => undefined) }} /></label>
    <p className="library-meta" role="status">{busy ? copy.saving : dirty ? copy.unsaved : record ? copy.saved : copy.draftsDescription}</p>
    <Message error={error || history.error || initial.error || convert.error} />
    <div className="library-actions">
      {error != null && dirty && <button type="button" onClick={() => { void persist(body).catch(() => undefined) }}>{copy.retry}</button>}
      <button type="button" className="secondary" disabled={!body.trim() || convert.isPending}
        onClick={() => convert.mutate('inbox')}>{copy.toInbox}</button>
      <button type="button" className="secondary" disabled={!body.trim() || convert.isPending}
        onClick={() => convert.mutate('note')}>{copy.toNote}</button>
    </div>
    <p className="library-meta">{copy.convertSelection}</p>
    {result && <Message><Link to={result.target === 'inbox' ? `/inbox?item=${result.id}` : `/library?section=notes&entry=${result.id}`}>
      {copy[result.target === 'inbox' ? 'sentToInbox' : 'convertedToNote']}
    </Link></Message>}
    <h3>{copy.drafts}</h3>
    {history.isPending && <Loading />}
    {history.data?.items.length === 0 && <p className="empty">{copy.empty}</p>}
    <ul className="library-results">{history.data?.items.map(item => <li key={item.id}><button type="button" className="secondary"
      disabled={busy || dirty || convert.isPending} aria-pressed={record?.id === item.id} onClick={() => open(item)}><bdi>{item.title}</bdi></button></li>)}</ul>
    {history.data && <Pagination page={history.data} setPage={setPage} />}
  </section>
}

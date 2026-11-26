import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Linking, Platform, Text, View } from 'react-native'
import { getDocumentAsync } from 'expo-document-picker'
import type { DocumentPickerAsset } from 'expo-document-picker'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { conversionRequestId, library, linkTypes, progressStates, resourceTypes, searchKinds, toLibraryInput } from '@lifeflow/api-client/library'
import type { LibraryAction, LibraryEntry, LibraryFormat, LibraryInput, LibraryKind, LibraryProgress, LibraryResourceType,
  LibrarySearchKind, LibrarySearchResult, LibrarySection, LibraryState, LibraryTarget } from '@lifeflow/api-client/library'
import { productivity } from '@lifeflow/api-client/productivity'
import { formatStorage, libraryCopy, parseLibraryMarkdown } from '@lifeflow/localization/library'
import type { Page } from '@lifeflow/shared-types'
import { api } from '../src/api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Palette, Screen, Sheet, Toggle, styles } from '../src/ui'

const service = library(api)
const projectApi = productivity(api)
type Section = LibrarySection | 'search'
type ComposeKind = Exclude<LibraryKind, 'brainDump'>
const sections: Section[] = ['notes', 'brainDump', 'resources', 'search']
const visibility: LibraryState[] = ['active', 'archived', 'trash']

function useCopy() { return libraryCopy(useTranslation().i18n.language) }

export default function LibraryRoute() {
  const copy = useCopy()
  const router = useRouter()
  const params = useLocalSearchParams<{ section?: Section; entry?: string; projectId?: string; taskId?: string; new?: ComposeKind }>()
  const section = params.section && sections.includes(params.section) ? params.section : 'notes'
  const compose = params.new === 'file' || params.new === 'link' || params.new === 'note' ? params.new : undefined
  const client = useQueryClient()
  function close() {
    router.replace({ pathname: '/library', params: { section, ...(params.projectId ? { projectId: params.projectId } : {}) } })
  }
  return <Screen>
    <Label kind="title">{copy.library}</Label>
    <Choices label={copy.library} value={section} options={sections.map(value => ({ value, label: copy[value] }))}
      choose={next => router.replace({ pathname: '/library', params: { section: next } })} />
    {section === 'search' ? <SearchPage /> : section === 'brainDump' ? <DraftPage key={params.entry} id={params.entry} />
      : <Collection key={`${section}-${params.entry}-${params.projectId}`} section={section} id={params.entry} projectId={params.projectId}
        compose={kind => router.setParams({ section, new: kind })} />}
    {compose && <Editor key={compose} kind={compose} projectId={params.projectId} taskId={params.taskId} close={close} saved={() => {
      void client.invalidateQueries({ queryKey: ['library'] })
      close()
    }} />}
  </Screen>
}

function SearchPage() {
  const copy = useCopy()
  const router = useRouter()
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [kind, setKind] = useState<LibrarySearchKind | ''>('')
  const [page, setPage] = useState(1)
  const results = useQuery({ queryKey: ['library', 'search', term, kind, page], queryFn: () => service.search(term, kind || undefined, page), enabled: !!term })

  function open(result: LibrarySearchResult) {
    switch (result.kind) {
      case 'task': router.push({ pathname: '/tasks', params: { item: result.id, q: result.title } }); break
      case 'space': router.push({ pathname: '/spaces', params: { item: result.id, q: result.title } }); break
      case 'project': router.push({ pathname: '/productivity', params: { section: 'projects', item: result.id, q: result.title } }); break
      case 'goal': router.push({ pathname: '/productivity', params: { section: 'goals', item: result.id, q: result.title } }); break
      case 'note': router.push({ pathname: '/library', params: { section: 'notes', entry: result.id } }); break
      case 'brainDump': router.push({ pathname: '/library', params: { section: 'brainDump', entry: result.id } }); break
      case 'resource': router.push({ pathname: '/library', params: { section: 'resources', entry: result.id } }); break
    }
  }
  const choices = [{ value: '' as const, label: copy.all }, ...searchKinds.map(value => ({ value, label: copy[value] }))]
  function search() { setTerm(text.trim()); setPage(1) }
  return <>
    <Field label={copy.searchPlaceholder} returnKeyType="search" value={text} onChangeText={setText} maxLength={120} onSubmitEditing={search} />
    <Choices label={copy.type} value={kind} options={choices} choose={value => { setKind(value); setPage(1) }} />
    <Button title={copy.search} action={search} />
    {!term && <Label kind="muted">{copy.startSearch}</Label>}
    {term && results.isPending && <Busy />}
    <Notice error={results.error} />
    {results.data?.items.length === 0 && <Label kind="muted">{copy.noMatches}</Label>}
    {results.data?.items.map(result => <Card key={`${result.kind}-${result.id}`}>
      <Label kind="muted">{copy[result.kind]}</Label><Button title={result.title} secondary action={() => open(result)} />
    </Card>)}
    <Pages data={results.data} setPage={setPage} />
  </>
}

function Collection({ section, id, projectId, compose }: { section: 'notes' | 'resources'; id?: string; projectId?: string; compose: (kind: ComposeKind) => void }) {
  const copy = useCopy()
  const { i18n, t } = useTranslation()
  const client = useQueryClient()
  const [state, setState] = useState<LibraryState>('active')
  const [q, setQuery] = useState('')
  const [space, setSpace] = useState('')
  const [progress, setProgress] = useState<LibraryProgress | ''>('')
  const [type, setType] = useState<LibraryResourceType | ''>('')
  const [favorite, setFavorite] = useState(false)
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<LibraryEntry>()
  const [confirm, setConfirm] = useState<LibraryEntry>()
  const [showFilters, setShowFilters] = useState(false)
  const filter = { section, state, q, favorite, page, projectId, spaceId: space || undefined,
    progress: progress || undefined, resourceType: type || undefined }
  const items = useQuery({ queryKey: ['library', filter], queryFn: () => service.list(filter), enabled: !id })
  const entry = useQuery({ queryKey: ['library', 'entry', id], queryFn: () => service.entry(id!), enabled: !!id })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100), enabled: showFilters })
  const usage = useQuery({ queryKey: ['library', 'storage'], queryFn: service.storage, enabled: section === 'resources' })
  const refresh = () => client.invalidateQueries({ queryKey: ['library'] })
  const change = useMutation({ mutationFn: ({ item, action }: { item: LibraryEntry; action: LibraryAction }) => service.state(item, action), onSettled: refresh })
  const file = useMutation({ mutationFn: async ({ id, preview }: { id: string; preview: boolean }) => Linking.openURL(await service.download(id, preview)) })
  const external = useMutation({ mutationFn: (url: string) => Linking.openURL(url) })
  const entries = id ? entry.data ? [entry.data] : [] : items.data?.items ?? []
  return <>
    <View style={styles.wrap}>
      {section === 'notes' ? <Button title={copy.addNote} action={() => compose('note')} /> : <>
        <Button title={copy.addLink} action={() => compose('link')} /><Button title={copy.addFile} action={() => compose('file')} secondary />
      </>}
    </View>
    {usage.data && <Label kind="muted">{copy.storage} · {formatStorage(usage.data.usedBytes, i18n.language)} / {formatStorage(usage.data.quotaBytes, i18n.language)}</Label>}
    {!id && <>
      <Field label={copy.searchPlaceholder} value={q} maxLength={120} onChangeText={value => { setQuery(value); setPage(1) }} />
      <Button title={t('filter')} action={() => setShowFilters(value => !value)} secondary />
      {showFilters && <Card>
        <Choices label={copy[section]} options={visibility.map(value => ({ value, label: copy[value] }))} value={state}
          choose={value => { setState(value); setPage(1) }} />
        <Choices label={copy.space} value={space} choose={value => { setSpace(value); setPage(1) }}
          options={[{ value: '', label: copy.all }, ...(spaces.data?.items.map(item => ({ value: item.id, label: item.name })) ?? [])]} />
        {section === 'resources' && <>
          <Choices label={copy.resourceType} value={type} choose={value => { setType(value); setPage(1) }}
            options={[{ value: '' as const, label: copy.all }, ...resourceTypes.map(value => ({ value, label: copy[value] }))]} />
          <Choices label={copy.progress} value={progress} choose={value => { setProgress(value); setPage(1) }}
            options={[{ value: '' as const, label: copy.all }, ...progressStates.map(value => ({ value, label: copy[value] }))]} />
          <Toggle label={copy.favorites} value={favorite} change={value => { setFavorite(value); setPage(1) }} />
        </>}
      </Card>}
    </>}
    {(id ? entry.isPending : items.isPending) && <Busy />}
    <Notice error={items.error || entry.error || change.error || file.error || external.error} />
    {!entries.length && (items.isSuccess || entry.isSuccess) && <Label kind="muted">{copy.empty}</Label>}
    {entries.map(item => <Card key={item.id}>
      <Label kind="heading">{item.title}</Label>
      <EntryBody entry={item} />
      {item.kind !== 'note' && <Label kind="muted">{item.resourceType && copy[item.resourceType]} · {copy[item.progress]}</Label>}
      {item.tags && <Label kind="muted">{item.tags}</Label>}
      <View style={styles.wrap}>
        {item.deletedAt ? <Button secondary title={copy.restore} disabled={change.isPending} action={() => change.mutate({ item, action: 'restore' })} /> : <>
          {item.url && <Button title={copy.openLink} secondary action={() => external.mutate(item.url!)} />}
          {item.fileName && <Button title={copy.download} secondary disabled={file.isPending} action={() => file.mutate({ id: item.id, preview: false })} />}
          {item.contentType && item.contentType !== 'application/pdf' && <Button title={copy.preview} secondary disabled={file.isPending}
            action={() => file.mutate({ id: item.id, preview: true })} />}
          <Button title={copy.edit} secondary action={() => setEditing(item)} />
          {item.kind === 'note' ? <Button title={copy[item.isPinned ? 'unpin' : 'pin']} secondary disabled={change.isPending}
            action={() => change.mutate({ item, action: item.isPinned ? 'unpin' : 'pin' })} />
            : <Button title={copy[item.isFavorite ? 'unfavorite' : 'favorite']} secondary disabled={change.isPending}
              action={() => change.mutate({ item, action: item.isFavorite ? 'unfavorite' : 'favorite' })} />}
          <Button title={copy[item.archivedAt ? 'unarchive' : 'archive']} secondary disabled={change.isPending}
            action={() => change.mutate({ item, action: item.archivedAt ? 'unarchive' : 'archive' })} />
          <Button title={copy[item.kind === 'file' ? 'removeFile' : 'remove']} secondary disabled={change.isPending}
            action={() => item.kind === 'file' ? setConfirm(item) : change.mutate({ item, action: 'trash' })} />
        </>}
      </View>
    </Card>)}
    {!id && <Pages data={items.data} setPage={setPage} />}
    {editing && <Editor kind={editing.kind as ComposeKind} entry={editing} close={() => setEditing(undefined)} saved={() => {
      setEditing(undefined)
      void refresh()
    }} />}
    {confirm && <Sheet title={copy.confirmDelete} close={() => setConfirm(undefined)}>
      <Label>{confirm.title}</Label><Button title={copy.confirm} action={() => { change.mutate({ item: confirm, action: 'trash' }); setConfirm(undefined) }} />
    </Sheet>}
  </>
}

function EntryBody({ entry }: { entry: LibraryEntry }) {
  const palette = useContext(Palette)
  const external = useMutation({ mutationFn: (address: string) => Linking.openURL(address) })
  if (!entry.body) return null
  if (entry.format !== 'markdown') return <Label>{entry.body}</Label>
  return <>
    {parseLibraryMarkdown(entry.body).map((block, index) => <View key={index}>
      {block.lines.map((line, item) => <Label key={item} kind={block.type === 'heading' ? 'heading' : 'normal'}>
        {block.type === 'list' ? '• ' : ''}
        {line.map((token, tokenIndex) => <Text key={tokenIndex}
          accessibilityRole={token.url ? 'link' : undefined} onPress={token.url ? () => external.mutate(token.url!) : undefined}
          style={{ fontWeight: token.type === 'strong' ? '700' : undefined, fontStyle: token.type === 'emphasis' ? 'italic' : undefined,
            fontFamily: token.type === 'code' ? (Platform.OS === 'ios' ? 'Menlo' : 'monospace') : undefined,
            color: token.url ? palette.primary : undefined, textDecorationLine: token.url ? 'underline' : undefined }}>{token.text}</Text>)}
      </Label>)}
    </View>)}
    <Notice error={external.error} />
  </>
}

function Editor({ kind, entry, projectId, taskId, close, saved }: {
  kind: ComposeKind; entry?: LibraryEntry; projectId?: string; taskId?: string; close: () => void; saved: () => void
}) {
  const copy = useCopy()
  const [input, setInput] = useState<LibraryInput>(entry ? toLibraryInput(entry) : { kind, projectId, taskId })
  const [asset, setAsset] = useState<DocumentPickerAsset>()
  const [showLinks, setShowLinks] = useState(!!(entry?.spaceId || entry?.projectId || entry?.taskId || projectId))
  const { t } = useTranslation()
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100), enabled: showLinks })
  const tasks = useQuery({ queryKey: ['tasks', 'library-choices'], queryFn: () => api.tasks({ pageSize: 100 }), enabled: showLinks })
  const projects = useQuery({ queryKey: ['productivity', 'library-projects'], queryFn: () => projectApi.projects(), enabled: showLinks })
  const upload = kind === 'file' && !entry
  const picker = useMutation({ mutationFn: () => getDocumentAsync({ multiple: false, copyToCacheDirectory: true }),
    onSuccess: result => { if (!result.canceled) setAsset(result.assets[0]) } })
  const submit = useMutation({ mutationFn: () => {
    if (!upload || !asset) return service.save(input, entry?.id)
    const form = new FormData()
    if (asset.file) form.append('file', asset.file)
    else form.append('file', { uri: asset.uri, name: asset.name, type: asset.mimeType ?? 'application/octet-stream' } as unknown as Blob)
    for (const field of ['title', 'body', 'tags', 'projectId', 'spaceId', 'taskId'] as const) if (input[field]) form.append(field, input[field])
    return service.upload(form)
  }, onSuccess: saved })
  function set<K extends keyof LibraryInput>(key: K, value: LibraryInput[K]) { setInput(current => ({ ...current, [key]: value })) }
  const noValue = { value: '', label: '—' }
  return <Sheet title={entry ? copy.edit : copy[kind === 'note' ? 'addNote' : kind === 'file' ? 'addFile' : 'addLink']} close={close}>
    {upload && <>
      <Button title={copy.chooseFile} secondary action={() => picker.mutate()} />
      <Label kind="muted">{asset?.name ?? copy.acceptedFiles}</Label>
    </>}
    <Field label={copy.title} value={input.title ?? ''} maxLength={200} onChangeText={value => set('title', value)} />
    {kind === 'link' && <>
      <Field label={copy.url} value={input.url ?? ''} maxLength={2048} autoCapitalize="none" keyboardType="url" onChangeText={value => set('url', value)} />
      <Choices label={copy.resourceType} value={input.resourceType ?? 'website'} choose={value => set('resourceType', value)}
        options={linkTypes.map(value => ({ value, label: copy[value] }))} />
    </>}
    <Field label={copy[kind === 'note' ? 'noteBody' : 'body']} value={input.body ?? ''} multiline numberOfLines={5} maxLength={32000}
      onChangeText={value => set('body', value)} />
    {kind === 'note' && <Choices<LibraryFormat> label={copy.format} value={input.format ?? 'text'} choose={value => set('format', value)}
      options={[{ value: 'text', label: copy.text }, { value: 'markdown', label: copy.markdown }]} />}
    {kind !== 'note' && !upload && <Choices label={copy.progress} value={input.progress ?? 'notStarted'} choose={value => set('progress', value)}
      options={progressStates.map(value => ({ value, label: copy[value] }))} />}
    <Field label={copy.tags} value={input.tags ?? ''} maxLength={400} onChangeText={value => set('tags', value)} />
    <Button title={t('optional')} secondary action={() => setShowLinks(value => !value)} />
    {showLinks && <>
      <Choices label={copy.space} value={input.spaceId ?? ''} choose={value => set('spaceId', value || undefined)} options={[noValue,
        ...(spaces.data?.items.map(item => ({ value: item.id, label: item.isBuiltIn ? t('islamicLife') : item.name })) ?? [])]} />
      <Choices label={copy.project} value={input.projectId ?? ''} choose={value => set('projectId', value || undefined)} options={[noValue,
        ...(projects.data?.map(item => ({ value: item.id, label: item.title })) ?? [])]} />
      <Choices label={copy.task} value={input.taskId ?? ''} choose={value => set('taskId', value || undefined)} options={[noValue,
        ...(tasks.data?.items.map(item => ({ value: item.id, label: item.title })) ?? [])]} />
    </>}
    <Notice error={submit.error || picker.error || spaces.error || projects.error || tasks.error} />
    <Button title={submit.isPending ? copy[upload ? 'uploading' : 'saving'] : copy.save} action={() => submit.mutate()}
      disabled={submit.isPending || (upload ? !asset : !input.title?.trim() || (kind === 'link' && !input.url?.trim()))} />
  </Sheet>
}

function DraftPage({ id }: { id?: string }) {
  const copy = useCopy()
  const client = useQueryClient()
  const router = useRouter()
  const [body, setBody] = useState('')
  const [record, setRecord] = useState<LibraryEntry>()
  const [error, setError] = useState<unknown>()
  const [busy, setBusy] = useState(false)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<{ id: string; target: LibraryTarget }>()
  const current = useRef<LibraryEntry | undefined>(undefined)
  const pending = useRef<Promise<LibraryEntry> | undefined>(undefined)
  const selection = useRef({ start: 0, end: 0 })
  const opened = useRef(false)
  const initial = useQuery({ queryKey: ['library', 'draft', id], queryFn: () => service.entry(id!), enabled: !!id })
  const history = useQuery({ queryKey: ['library', 'drafts', page], queryFn: () => service.list({ section: 'brainDump', page }) })
  const dirty = !!body.trim() && body !== record?.body

  const open = useCallback((entry?: LibraryEntry) => {
    current.current = entry
    selection.current = { start: 0, end: 0 }
    setRecord(entry)
    setBody(entry?.body ?? '')
    setError(undefined)
    setResult(undefined)
  }, [])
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
    const timeout = setTimeout(() => { void persist(body).catch(() => undefined) }, 550)
    return () => clearTimeout(timeout)
  }, [body, dirty, error, persist])

  const convert = useMutation({ mutationFn: async (target: LibraryTarget) => {
    const selected = body.slice(selection.current.start, selection.current.end)
    const saved = await persist(body)
    if (!saved) return undefined
    return service.convert(saved, target, conversionRequestId(), selected || undefined)
  }, onSuccess: value => {
    setResult(value)
    void client.invalidateQueries({ queryKey: ['library'] })
    void client.invalidateQueries({ queryKey: ['tasks'] })
  } })

  return <>
    <Button title={copy.addDraft} secondary disabled={busy || dirty || convert.isPending} action={() => open()} />
    <Field label={copy.draftBody} multiline numberOfLines={9} maxLength={32000} value={body} editable={!id || !initial.isPending}
      onChangeText={value => { setBody(value); setResult(undefined) }} onSelectionChange={event => { selection.current = event.nativeEvent.selection }}
      onBlur={() => { if (dirty && !error) void persist(body).catch(() => undefined) }} />
    <Label kind="muted">{busy ? copy.saving : dirty ? copy.unsaved : record ? copy.saved : copy.draftsDescription}</Label>
    <Notice error={error || convert.error || history.error || initial.error} />
    {error != null && dirty && <Button title={copy.retry} action={() => { void persist(body).catch(() => undefined) }} />}
    <View style={styles.wrap}>
      <Button title={copy.toInbox} secondary disabled={!body.trim() || convert.isPending} action={() => convert.mutate('inbox')} />
      <Button title={copy.toNote} secondary disabled={!body.trim() || convert.isPending} action={() => convert.mutate('note')} />
    </View>
    <Label kind="muted">{copy.convertSelection}</Label>
    {result && <Button title={copy[result.target === 'note' ? 'convertedToNote' : 'sentToInbox']} secondary action={() => {
      if (result.target === 'note') router.push({ pathname: '/library', params: { section: 'notes', entry: result.id } })
      else router.push({ pathname: '/inbox', params: { item: result.id } })
    }} />}
    <Label kind="heading">{copy.drafts}</Label>
    {history.isPending && <Busy />}
    {history.data?.items.length === 0 && <Label kind="muted">{copy.empty}</Label>}
    {history.data?.items.map(item => <Button key={item.id} title={item.title} secondary={record?.id !== item.id}
      disabled={busy || dirty || convert.isPending} action={() => open(item)} />)}
    <Pages data={history.data} setPage={setPage} />
  </>
}

function Pages<T>({ data, setPage }: { data?: Page<T>; setPage: (page: number) => void }) {
  const copy = useCopy()
  const { t } = useTranslation()
  if (!data || (data.pageNumber === 1 && data.pageSize >= data.total)) return null
  return <View style={styles.row}>
    <Button title={copy.previous} secondary disabled={data.pageNumber <= 1} action={() => setPage(data.pageNumber - 1)} />
    <Label kind="muted">{t('page', { page: data.pageNumber })}</Label>
    <Button title={copy.next} secondary disabled={data.pageNumber * data.pageSize >= data.total} action={() => setPage(data.pageNumber + 1)} />
  </View>
}

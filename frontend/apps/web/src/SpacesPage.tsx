import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { BookOpen, Briefcase, Folder, FolderOpen, GraduationCap, Heart, Leaf, Moon, Pencil, Plus } from 'lucide-react'
import { spaceColors, spaceIcons } from '@lifeflow/design-tokens'
import { ApiError } from '@lifeflow/api-client'
import type { Space, SpaceWrite } from '@lifeflow/shared-types'
import { api } from './api'
import { Dialog, Loading, Message, Pagination, useSpaceName } from './ui'

const icons = { folder: Folder, 'book-open': BookOpen, 'graduation-cap': GraduationCap, briefcase: Briefcase, moon: Moon, heart: Heart, leaf: Leaf }

export function SpacesPage() {
  const { t } = useTranslation()
  const name = useSpaceName()
  const [archived, setArchived] = useState(false)
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Space | 'new' | null>(null)
  const client = useQueryClient()
  const invalidate = () => { void client.invalidateQueries({ queryKey: ['spaces'] }) }
  const spaces = useQuery({ queryKey: ['spaces', archived, page], queryFn: () => api.spaces(archived, page) })
  const options = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const visibility = useMutation({
    mutationFn: (space: Space) => api.changeSpace(space, space.archivedAt ? 'restore' : 'archive'), onSuccess: invalidate
  })

  return <>
    <section className="section-intro"><div><h1>{t('spaces')}</h1><p>{t('spacesDescription')}</p></div>
      <button type="button" className="primary" onClick={() => setEditing('new')}><Plus size={18} />{t('addSpace')}</button>
    </section>
    <div className="list-toolbar">
      <h2>{t(archived ? 'archived' : 'spaces')}</h2>
      <button type="button" className="secondary" onClick={() => { setArchived(!archived); setPage(1) }}>
        {t(archived ? 'showActive' : 'showArchived')}
      </button>
    </div>
    <Message error={spaces.error || visibility.error} />
    {spaces.isPending && <Loading />}
    {spaces.data && <>
      {spaces.data.items.length ? <div className="space-grid">{spaces.data.items.map(space => {
        const parent = options.data?.items.find(item => item.id === space.parentId)
        const Icon = icons[space.icon as keyof typeof icons] ?? Folder
        return <article className="space-card" key={space.id}>
          <span className="space-icon" style={{ color: space.color }}><Icon size={26} /></span>
          <h3 dir="auto">{name(space)}</h3>
          {parent && <p dir="auto">{name(parent)}</p>}
          <div className="space-actions">
            <Link className="secondary" to={`/tasks?space=${space.id}`}>{t('viewSpace')}</Link>
            <button type="button" className="icon-button" aria-label={t('editSpace')} onClick={() => setEditing(space)}><Pencil size={17} /></button>
            {!space.isBuiltIn && <button type="button" className="text-button" disabled={visibility.isPending}
              onClick={() => visibility.mutate(space)}>{t(space.archivedAt ? 'unarchive' : 'archive')}</button>}
          </div>
        </article>
      })}</div> : <div className="panel empty"><FolderOpen size={28} /><p>{t('emptySpaces')}</p></div>}
      <Pagination page={spaces.data} setPage={setPage} />
    </>}
    {editing && <SpaceDialog space={editing === 'new' ? undefined : editing} options={options.data?.items ?? []}
      cancel={() => setEditing(null)} saved={() => { setEditing(null); invalidate() }} />}
  </>
}

function SpaceDialog({ space, options, cancel, saved }: { space?: Space; options: Space[]; cancel: () => void; saved: () => void }) {
  const { t } = useTranslation()
  const name = useSpaceName()
  const [parent, setParent] = useState(space?.parentId ?? '')
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: (input: SpaceWrite) => api.saveSpace(input, space?.id), onSuccess: saved,
    onError: error => {
      if (error instanceof ApiError && error.status === 409) void client.invalidateQueries({ queryKey: ['spaces'] })
    }
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    mutation.mutate({
      name: String(data.get('name')), color: String(data.get('color')), icon: String(data.get('icon')),
      parentId: parent || null, sortOrder: Number(data.get('sortOrder') || 0), version: space?.version
    })
  }

  return <Dialog title={t(space ? 'editSpace' : 'addSpace')} close={cancel}>
    <form className="stack" onSubmit={submit}>
      <label>{t('spaceName')}<input name="name" autoFocus required maxLength={80} defaultValue={space?.name} dir="auto" /></label>
      <div className="field-grid">
        <label>{t('color')}<input name="color" type="color" list="space-colors" defaultValue={space?.color ?? spaceColors[0]} />
          <datalist id="space-colors">{spaceColors.map(color => <option value={color} key={color} />)}</datalist></label>
        <label>{t('icon')}<select name="icon" defaultValue={space?.icon ?? 'folder'}>
          {spaceIcons.map(icon => <option key={icon} value={icon}>{t(icon)}</option>)}
          {space && !spaceIcons.some(icon => icon === space.icon) && <option value={space.icon}>{space.icon}</option>}
        </select></label>
        {!space?.isBuiltIn && <label>{t('parentSpace')}<select name="parent" value={parent}
          onChange={event => setParent(event.target.value)}>
          <option value="">{t('notSet')}</option>
          {options.filter(option => option.id !== space?.id).map(option => <option key={option.id} value={option.id}>{name(option)}</option>)}
          {parent && !options.some(option => option.id === parent) &&
            <option key={parent} value={parent}>{t('parentSpace')}</option>}
        </select></label>}
        <label>{t('sortOrder')}<input name="sortOrder" type="number" defaultValue={space?.sortOrder ?? 0} /></label>
      </div>
      <Message error={mutation.error} />
      <div className="form-actions"><button type="button" className="secondary" onClick={cancel}>{t('cancel')}</button>
        <button type="submit" className="primary" disabled={mutation.isPending}>{t('save')}</button></div>
    </form>
  </Dialog>
}

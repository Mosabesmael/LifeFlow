import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Archive, CalendarDays, Check, Circle, ClipboardList, Inbox, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { calendarDate } from '@lifeflow/localization'
import { ApiError } from '@lifeflow/api-client'
import { planning } from '@lifeflow/api-client/planning'
import type { TaskAction } from '@lifeflow/api-client/planning'
import { productivity } from '@lifeflow/api-client/productivity'
import { planningText } from '@lifeflow/localization/planning'
import type { Priority, Task, TaskStatus, TaskWrite, View } from '@lifeflow/shared-types'
import { api } from './api'
import { Dialog, Loading, Message, Pagination, useSpaceName } from './ui'
import { TaskAdvanced } from './TaskAdvanced'

const plan = planning(api)
const growth = productivity(api)

const views: View[] = ['all', 'today', 'upcoming', 'overdue', 'unscheduled', 'completed', 'archived', 'trash']
const statuses: TaskStatus[] = ['todo', 'inProgress', 'completed', 'cancelled']
const priorities: Priority[] = ['none', 'low', 'medium', 'high', 'urgent']

export function TasksPage({ baseView, name, timeZone, overview }: { baseView: View; name?: string; timeZone?: string; overview?: ReactNode }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const spaceName = useSpaceName()
  const [params, setParams] = useSearchParams()
  const view = baseView === 'all' && views.includes(params.get('view') as View) ? params.get('view') as View : baseView
  const spaceId = baseView === 'all' ? params.get('space') || undefined : undefined
  const [search, setSearch] = useState(params.get('q') ?? '')
  const projectId = params.get('projectId') || undefined
  const goalId = params.get('goalId') || undefined
  const itemId = params.get('item')
  const [board, setBoard] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<'manual' | 'due' | 'priority' | 'recent'>('manual')
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [created, setCreated] = useState(false)
  const client = useQueryClient()
  const query = { view, search, spaceId, page, sort, projectId, goalId }
  const tasks = useQuery({ queryKey: ['tasks', query], queryFn: () => api.tasks(query) })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const detail = useQuery({ queryKey: ['task', itemId], queryFn: () => api.task(itemId!), enabled: !!itemId })
  const refresh = () => client.invalidateQueries({ queryKey: ['tasks'] })
  const bulk = useMutation({ mutationFn: (action: TaskAction) => plan.bulk(action,
    (tasks.data?.items ?? []).filter(task => selected.includes(task.id)).map(task => ({ id: task.id, version: task.version }))),
    onSuccess: async () => { setSelected([]); await refresh() } })
  const move = useMutation({ mutationFn: (input: { task: Task; status: TaskStatus }) =>
    api.saveTask({ ...input.task, status: input.status }, input.task.id), onSuccess: refresh })
  const change = useMutation({
    mutationFn: async ({ task, action }: { task: Task; action: 'toggle' | 'delete' | 'archive' | 'restore' | 'unarchive' }) => {
      if (action === 'delete') await api.deleteTask(task)
      else if (action === 'toggle') await api.saveTask({ ...task, status: task.status === 'completed' ? 'todo' : 'completed' }, task.id)
      else await api.changeTask(task, action)
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['tasks'] })
  })

  function selectFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
    setPage(1)
    setSelected([])
  }

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full', timeZone }).format(new Date())
  const Icon = view === 'inbox' ? Inbox : view === 'today' ? CalendarDays : ClipboardList

  return <>
    <section className={baseView === 'today' ? 'section-intro today-intro' : 'section-intro'}>
      <div>
        {baseView === 'today' && <p className="date-line"><CalendarDays size={17} />{date}</p>}
        <h1>{baseView === 'today' && name ? t('welcome', { name }) : t(baseView)}</h1>
        <p>{t(baseView === 'today' ? 'todayDescription' : baseView === 'inbox' ? 'inboxDescription' : 'allDescription')}</p>
      </div>
      <button type="button" className="secondary" onClick={() => { setCreated(false); setEditing('new') }}><Plus size={18} />{t('addTask')}</button>
    </section>
    {overview}
    <section className={baseView === 'today' ? 'panel today-tasks' : 'panel'} aria-label={t(view)}>
      <header className="panel-heading"><h2><Icon size={20} />{t(view)}</h2>
        <label className="search"><Search size={17} /><input type="search" aria-label={t('search')}
          placeholder={t('search')} value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
      </header>
      {baseView === 'all' && <div className="filter-row">
        <select aria-label={t('filter')} value={view} onChange={event => selectFilter('view', event.target.value)}>
          {views.map(value => <option key={value} value={value}>{t(value)}</option>)}
        </select>
        <select aria-label={t('space')} value={spaceId ?? ''} onChange={event => selectFilter('space', event.target.value)}>
          <option value="">{t('space')} · {t('any')}</option>
          {spaces.data?.items.map(space => <option key={space.id} value={space.id}>{spaceName(space)}</option>)}
        </select>
        <select aria-label={t('sort')} value={sort} onChange={event => {
          setSort(event.target.value as typeof sort); setPage(1)
        }}>{(['manual', 'due', 'priority', 'recent'] as const).map(value => <option value={value} key={value}>{t(value)}</option>)}</select>
        <button className="secondary" type="button" aria-pressed={board} onClick={() => setBoard(!board)}>{s.board}</button>
        {!board && <button className="secondary" type="button" aria-pressed={selecting} onClick={() => {
          setSelecting(!selecting); setSelected([])
        }}>{s.selectTasks}</button>}
      </div>}
      {selecting && !board && selected.length > 0 && <div className="filter-row">
        {(view === 'trash' ? ['restore'] : ['complete','archive','trash']).map(action =>
          <button className="secondary" key={action} type="button" disabled={bulk.isPending}
            onClick={() => bulk.mutate(action as TaskAction)}>{s[action as TaskAction]} ({selected.length})</button>)}
      </div>}
      {created && <Message>{t('saved')}</Message>}
      <Message error={change.error || bulk.error || move.error || detail.error} />
      {tasks.isPending && <Loading />}
      {tasks.isError && <><Message error={tasks.error} /><button type="button" className="secondary" onClick={() => void tasks.refetch()}>{t('retry')}</button></>}
      {tasks.data && <>
        {board && baseView === 'all' ? <div className="task-board">{statuses.map(status => <div key={status} onDragOver={event => event.preventDefault()}
          onDrop={event => {
            event.preventDefault()
            const task = tasks.data.items.find(item => item.id === event.dataTransfer.getData('text/plain'))
            if (task && !task.deletedAt && task.status !== status) move.mutate({ task, status })
          }}>
          <h3>{t(status)}</h3>
          <ul className="task-list">{tasks.data.items.filter(task => task.status === status).map(task => <li key={task.id}
            className="task-row" draggable onDragStart={event => event.dataTransfer.setData('text/plain', task.id)}>
            <button type="button" className="text-button" onClick={() => selectFilter('item', task.id)}>{task.title}</button>
          </li>)}</ul>
        </div>)}</div> : tasks.data.items.length ? <ul className="task-list">{tasks.data.items.map(task => {
          const space = spaces.data?.items.find(item => item.id === task.spaceId)
          return <li key={task.id} className="task-row">
            {selecting && <input type="checkbox" aria-label={s.selectTasks + ' ' + task.title} checked={selected.includes(task.id)}
              onChange={event => setSelected(event.target.checked ? [...selected, task.id] : selected.filter(id => id !== task.id))} />}
            {!task.deletedAt && !task.archivedAt && <button type="button" className={`task-check ${task.completedAt ? 'checked' : ''}`}
              aria-label={t(task.completedAt ? 'reopenTask' : 'completeTask')} disabled={change.isPending}
              onClick={() => change.mutate({ task, action: 'toggle' })}>{task.completedAt ? <Check size={17} /> : <Circle size={20} />}</button>}
            <div className="task-copy"><button type="button" className={task.completedAt ? 'task-completed' : ''}
              dir="auto" onClick={() => selectFilter('item', task.id)}>{task.title}</button>
              <div className="task-meta">
                {space && <span><i style={{ background: space.color }} />{spaceName(space)}</span>}
                {(task.dueDate || task.scheduledDate) && <span>{calendarDate((task.dueDate ?? task.scheduledDate)!, i18n.language)}</span>}
                {task.priority !== 'none' && <span className="priority">{t(task.priority)}</span>}
              </div>
            </div>
            {task.deletedAt || task.archivedAt ? <button type="button" className="secondary" disabled={change.isPending}
              onClick={() => change.mutate({ task, action: task.deletedAt ? 'restore' : 'unarchive' })}>
              {t(task.deletedAt ? 'restoreTask' : 'unarchive')}
            </button> : <div className="row-actions">
              <button type="button" className="icon-button" aria-label={t('editTask')} onClick={() => setEditing(task)}><Pencil size={17} /></button>
              <button type="button" className="icon-button" aria-label={t('archive')} disabled={change.isPending}
                onClick={() => change.mutate({ task, action: 'archive' })}><Archive size={17} /></button>
              <button type="button" className="icon-button" aria-label={t('deleteTask')} disabled={change.isPending}
                onClick={() => { if (window.confirm(t('confirmDelete'))) change.mutate({ task, action: 'delete' }) }}><Trash2 size={17} /></button>
            </div>}
          </li>
        })}</ul> : <div className="empty"><Icon size={28} /><p>{t(view === 'inbox' ? 'emptyInbox' : view === 'today' ? 'emptyToday' : 'emptyTasks')}</p></div>}
        <Pagination page={tasks.data} setPage={next => { setSelected([]); setPage(next) }} />
      </>}
    </section>
    {itemId && detail.data && <TaskAdvanced key={detail.data.id} task={detail.data}
      close={() => selectFilter('item', '')} edit={() => { setEditing(detail.data); selectFilter('item', '') }} />}
    {editing && <TaskDialog task={editing === 'new' ? undefined : editing} spaceId={spaceId} projectId={projectId} goalId={goalId} close={() => setEditing(null)}
      saved={() => { setEditing(null); setCreated(true); void client.invalidateQueries({ queryKey: ['tasks'] }) }} />}
  </>
}

export function TaskDialog({ task, spaceId, projectId, goalId, close, saved }: {
  task?: Task; spaceId?: string; projectId?: string; goalId?: string; close: () => void; saved: () => void
}) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const spaceName = useSpaceName()
  const [selectedSpace, setSelectedSpace] = useState(task?.spaceId ?? spaceId ?? '')
  const [selectedParent, setSelectedParent] = useState(task?.parentTaskId ?? '')
  const [project, setProject] = useState(task?.projectId ?? projectId ?? '')
  const [goal, setGoal] = useState(task?.goalId ?? goalId ?? '')
  const client = useQueryClient()
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const parentChoices = useQuery({ queryKey: ['tasks', 'choices'], queryFn: () => api.tasks({ pageSize: 100 }), enabled: !!task })
  const projects = useQuery({ queryKey: ['productivity', 'task-projects'], queryFn: () => growth.projects() })
  const goals = useQuery({ queryKey: ['productivity', 'task-goals'], queryFn: () => growth.goals() })
  const mutation = useMutation({
    mutationFn: (input: TaskWrite) => api.saveTask(input, task?.id), onSuccess: saved,
    onError: error => {
      if (error instanceof ApiError && error.status === 409) void client.invalidateQueries({ queryKey: ['tasks'] })
    }
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const read = (key: string) => String(form.get(key) ?? '')
    mutation.mutate({
      title: read('title'), description: read('description') || null, spaceId: selectedSpace || null,
      parentTaskId: selectedParent || null,
      scheduledDate: read('scheduledDate') || null, dueDate: read('dueDate') || null,
      startAt: toInstant(read('startAt'), task?.startAt), endAt: toInstant(read('endAt'), task?.endAt),
      status: read('status') as TaskStatus, priority: read('priority') as Priority,
      estimatedDuration: read('duration') ? Number(read('duration')) : null,
      actualDuration: read('actual') ? Number(read('actual')) : null,
      projectId: project || null, goalId: goal || null,
      sortOrder: read('sortOrder') ? Number(read('sortOrder')) : undefined, version: task?.version
    })
  }

  return <Dialog title={t(task ? 'editTask' : 'quickAdd')} close={close}>
    <form className="stack" onSubmit={submit}>
      <label>{t('title')}<input autoFocus name="title" placeholder={t('titleHint')} defaultValue={task?.title} required maxLength={200} dir="auto" /></label>
      <details open={!!task || !!spaceId}><summary>{t('optional')}</summary>
        <div className="field-grid">
          <label className="wide">{t('description')}<textarea name="description" defaultValue={task?.description ?? ''} maxLength={4000} rows={3} dir="auto" /></label>
          <label>{t('space')}<select name="spaceId" value={selectedSpace} onChange={event => setSelectedSpace(event.target.value)}>
            <option value="">{t('inbox')}</option>
            {spaces.data?.items.map(space => <option key={space.id} value={space.id}>{spaceName(space)}</option>)}
            {selectedSpace && !spaces.data?.items.some(space => space.id === selectedSpace) &&
              <option key={selectedSpace} value={selectedSpace}>{t('space')}</option>}
          </select></label>
          <label>{t('priority')}<select name="priority" defaultValue={task?.priority ?? 'none'}>
            {priorities.map(priority => <option key={priority} value={priority}>{t(priority)}</option>)}</select></label>
          <label>{t('scheduledDate')}<input name="scheduledDate" type="date" defaultValue={task?.scheduledDate ?? ''} /></label>
          <label>{t('dueDate')}<input name="dueDate" type="date" defaultValue={task?.dueDate ?? ''} /></label>
          <label>{t('status')}<select name="status" defaultValue={task?.status ?? 'todo'}>
            {statuses.map(status => <option key={status} value={status}>{t(status)}</option>)}</select></label>
          <label>{t('duration')}<input name="duration" type="number" min={1} max={10080} defaultValue={task?.estimatedDuration ?? ''} /></label>
          <label>{s.actualDuration}<input name="actual" type="number" min={1} max={10080} defaultValue={task?.actualDuration ?? ''} /></label>
          <label>{s.project}<select value={project} onChange={event => setProject(event.target.value)}>
            <option value="">{t('notSet')}</option>
            {projects.data?.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
            {project && !projects.data?.some(item => item.id === project) && <option value={project}>{s.project}</option>}
          </select></label>
          <label>{s.goal}<select value={goal} onChange={event => setGoal(event.target.value)}>
            <option value="">{t('notSet')}</option>
            {goals.data?.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
            {goal && !goals.data?.some(item => item.id === goal) && <option value={goal}>{s.goal}</option>}
          </select></label>
          <label>{t('startAt')}<input name="startAt" type="datetime-local" defaultValue={localInstant(task?.startAt)} /></label>
          <label>{t('endAt')}<input name="endAt" type="datetime-local" defaultValue={localInstant(task?.endAt)} /></label>
          {task && <>
            <label>{t('parentTask')}<select name="parentTaskId" value={selectedParent}
              onChange={event => setSelectedParent(event.target.value)}>
              <option value="">{t('notSet')}</option>
              {parentChoices.data?.items.filter(candidate => candidate.id !== task.id)
                .map(candidate => <option value={candidate.id} key={candidate.id}>{candidate.title}</option>)}
              {selectedParent && !parentChoices.data?.items.some(candidate => candidate.id === selectedParent) &&
                <option key={selectedParent} value={selectedParent}>{t('parentTask')}</option>}
            </select></label>
            <label>{t('sortOrder')}<input name="sortOrder" type="number" defaultValue={task.sortOrder} /></label>
          </>}
        </div>
      </details>
      <Message error={mutation.error} />
      <div className="form-actions">
        <button type="button" className="secondary" onClick={close}>{t('cancel')}</button>
        <button type="submit" className="primary" disabled={mutation.isPending}>{t(task ? 'save' : 'addTask')}</button>
      </div>
    </form>
  </Dialog>
}

function toInstant(value: string, previous?: string | null) {
  return value === localInstant(previous) ? previous ?? null : value ? new Date(value).toISOString() : null
}
function localInstant(value?: string | null) {
  if (!value) return ''
  const instant = new Date(value)
  return new Date(instant.getTime() - instant.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

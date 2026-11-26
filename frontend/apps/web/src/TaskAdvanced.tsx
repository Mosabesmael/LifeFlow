import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { planning, emptyCheckId } from '@lifeflow/api-client/planning'
import type { TaskMeta } from '@lifeflow/api-client/planning'
import { planningText } from '@lifeflow/localization/planning'
import type { Task } from '@lifeflow/shared-types'
import { api } from './api'
import { RepeatPanel } from './CalendarPage'
import { Dialog, Loading, Message } from './ui'

const plan = planning(api)

export function TaskAdvanced({ task, close, edit }: { task: Task; close: () => void; edit: () => void }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const cache = useQueryClient()
  const details = useQuery({ queryKey: ['task-meta', task.id], queryFn: () => plan.taskMeta(task.id) })
  const copies = useMutation({ mutationFn: () => plan.duplicate(task.id), onSuccess: () => cache.invalidateQueries({ queryKey: ['tasks'] }) })
  const refresh = () => cache.invalidateQueries({ queryKey: ['tasks'] })
  return <Dialog title={task.title} close={close}>
    <div className="filter-row">
      {!task.deletedAt && <button className="secondary" type="button" onClick={edit}>{t('editTask')}</button>}
      {!task.deletedAt && <button className="secondary" type="button" onClick={() => copies.mutate()} disabled={copies.isPending}>{t('duplicateTask')}</button>}
      <Link className="secondary" to={`/library?section=resources&new=file&taskId=${task.id}`}>{s.file}</Link>
    </div>
    {task.description && <p dir="auto">{task.description}</p>}
    <Message error={copies.error || details.error}>{copies.isSuccess && t('saved')}</Message>
    {details.isPending && <Loading />}
    {details.data && <MetadataEditor key={details.data.version} task={task} data={details.data} />}
    {!task.deletedAt && <RepeatPanel kind="task" id={task.id} refresh={refresh} />}
  </Dialog>
}

function MetadataEditor({ task, data }: { task: Task; data: TaskMeta }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const cache = useQueryClient()
  const [checklist, setChecklist] = useState(data.checklist)
  const [tags, setTags] = useState(data.tags.join(', '))
  const [prerequisites, setPrerequisites] = useState(data.prerequisites)
  const tasks = useQuery({ queryKey: ['tasks', 'planning'], queryFn: () => api.tasks({ pageSize: 100 }) })
  const save = useMutation({ mutationFn: () => plan.saveTaskMeta(task.id, { version: data.version, checklist,
    tags: tags.split(/[,،]/).map(value => value.trim()).filter(Boolean), prerequisites }),
    onSuccess: async value => {
      cache.setQueryData(['task-meta', task.id], value)
      await Promise.all([cache.invalidateQueries({ queryKey: ['tasks'] }), cache.invalidateQueries({ queryKey: ['task', task.id] })])
    }
  })

  function change(index: number, update: Partial<TaskMeta['checklist'][number]>) {
    setChecklist(values => values.map((value, position) => index === position ? { ...value, ...update } : value))
  }

  return <form className="stack calendar-subsection" onSubmit={event => { event.preventDefault(); save.mutate() }}>
    <h3>{s.checklist}</h3>
    {checklist.map((item, index) => <div className="task-checklist-row" key={item.id + index}>
      <input type="checkbox" checked={item.completed} aria-label={`${t('completeTask')} ${item.title}`}
        onChange={event => change(index, { completed: event.target.checked })} />
      <input value={item.title} aria-label={s.checklist + ' ' + (index + 1)} maxLength={140} required onChange={event => change(index, { title: event.target.value })} />
      <button type="button" className="secondary" onClick={() => setChecklist(checklist.filter((_, position) => position !== index))}>{s.remove}</button>
    </div>)}
    <button type="button" className="secondary" disabled={checklist.length >= 50} onClick={() =>
      setChecklist([...checklist, { id: emptyCheckId, title: '', completed: false }])}>{s.addCheck}</button>
    <label>{s.labels}<input value={tags} placeholder={s.tagsHint} maxLength={700} onChange={event => setTags(event.target.value)} /></label>
    <details><summary>{s.dependencies}</summary>
      <div className="stack">{tasks.data?.items.filter(item => item.id !== task.id).map(item =>
        <label className="check-label" key={item.id}><input type="checkbox" checked={prerequisites.includes(item.id)}
          onChange={event => setPrerequisites(event.target.checked ? [...prerequisites, item.id] : prerequisites.filter(id => id !== item.id))} />
          {item.title}</label>)}</div>
    </details>
    {data.history.length > 0 && <details><summary>{s.history}</summary><ul>{data.history.map(row =>
      <li key={row.at + row.status}>{t(row.status)} · {new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.at))}</li>)}</ul></details>}
    <Message error={save.error || tasks.error} />
    {!task.deletedAt && <button type="submit" className="primary" disabled={save.isPending}>{s.save}</button>}
  </form>
}

import { useState } from 'react'
import { Alert, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { calendarDate } from '@lifeflow/localization'
import { ApiError } from '@lifeflow/api-client'
import { productivity } from '@lifeflow/api-client/productivity'
import { planningText } from '@lifeflow/localization/planning'
import type { Preferences, Priority, Task, TaskStatus, TaskWrite, View as TaskView } from '@lifeflow/shared-types'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Screen, Sheet, styles } from './ui'
import { TaskAdvancedSheet } from './TaskAdvancedSheet'
import { TodayExtras } from './TodayExtras'

const growth = productivity(api)

const priorities: Priority[] = ['none', 'low', 'medium', 'high', 'urgent']
const statuses: TaskStatus[] = ['todo', 'inProgress', 'completed', 'cancelled']
const filters: TaskView[] = ['all', 'today', 'upcoming', 'overdue', 'unscheduled', 'completed', 'archived', 'trash']

export function TasksScreen({ baseView, spaceId, projectId, goalId, itemId, initialSearch }: {
  baseView: TaskView; spaceId?: string; projectId?: string; goalId?: string; itemId?: string; initialSearch?: string
}) {
  const { t, i18n } = useTranslation()
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [view, setView] = useState(baseView)
  const [search, setSearch] = useState(initialSearch ?? '')
  const [inspected, setInspected] = useState('')
  const [page, setPage] = useState(1)
  const client = useQueryClient()
  const router = useRouter()
  const prefs = client.getQueryData<Preferences>(['preferences'])
  const query = { view, search, spaceId, projectId, goalId, page, pageSize: 20 }
  const tasks = useQuery({ queryKey: ['tasks', query], queryFn: () => api.tasks(query) })
  const detailId = inspected || itemId
  const detail = useQuery({ queryKey: ['task', detailId], queryFn: () => api.task(detailId!), enabled: !!detailId })
  const closeDetails = () => { setInspected(''); if (itemId) router.setParams({ item: '' }) }
  const refresh = () => client.invalidateQueries({ queryKey: ['tasks'] })
  const change = useMutation({
    mutationFn: async ({ task, action }: { task: Task; action: 'toggle' | 'delete' | 'archive' | 'unarchive' | 'restore' }) => {
      if (action === 'toggle') await api.saveTask({ ...task, status: task.completedAt ? 'todo' : 'completed' }, task.id)
      else if (action === 'delete') await api.deleteTask(task)
      else await api.changeTask(task, action)
    },
    onSettled: refresh
  })
  return <Screen>
    {baseView === 'today' && <Label kind="muted">{new Intl.DateTimeFormat(i18n.language,
      { dateStyle: 'full', timeZone: prefs?.timeZone }).format(new Date())}</Label>}
    <Label kind="title">{t(baseView)}</Label>
    {baseView === 'today' && <TodayExtras zone={prefs?.timeZone} showIslamic={prefs?.showIslamicOnDashboard} />}
    {baseView === 'today' && <Button title={t('all')} action={() => router.push('/tasks')} secondary />}
    {baseView === 'all' && <Choices label={t('filter')} value={view} choose={next => { setView(next); setPage(1) }}
      options={filters.map(value => ({ value, label: t(value) }))} />}
    <Field label={t('search')} value={search} onChangeText={text => { setSearch(text); setPage(1) }} maxLength={200} />
    <Button title={t('addTask')} action={() => setEditing('new')} />
    {tasks.isPending && <Busy />}
    <Notice error={tasks.error || change.error || detail.error} />
    {tasks.isError && <Button title={t('retry')} secondary action={() => void tasks.refetch()} />}
    {tasks.data?.items.length === 0 && <Card><Label kind="muted">
      {t(view === 'inbox' ? 'emptyInbox' : view === 'today' ? 'emptyToday' : 'emptyTasks')}
    </Label></Card>}
    {tasks.data?.items.map(task => <Card key={task.id}>
      <Button title={task.title} action={() => setInspected(task.id)} secondary />
      {task.description && <Label kind="muted">{task.description}</Label>}
      {(task.dueDate || task.scheduledDate) && <Label kind="muted">
        {calendarDate((task.dueDate ?? task.scheduledDate)!, i18n.language)}
      </Label>}
      <Label kind="muted">{t(task.status)}{task.priority !== 'none' ? ` · ${t(task.priority)}` : ''}</Label>
      <View style={styles.wrap}>
        {task.deletedAt || task.archivedAt ? <Button title={t(task.deletedAt ? 'restoreTask' : 'unarchive')} secondary
          disabled={change.isPending} action={() => change.mutate({ task, action: task.deletedAt ? 'restore' : 'unarchive' })} /> : <>
          <Button title={t(task.completedAt ? 'reopenTask' : 'completeTask')} secondary disabled={change.isPending}
            action={() => change.mutate({ task, action: 'toggle' })} />
          <Button title={t('editTask')} secondary action={() => setEditing(task)} />
          <Button title={t('archive')} secondary disabled={change.isPending} action={() => change.mutate({ task, action: 'archive' })} />
          <Button title={t('deleteTask')} secondary disabled={change.isPending}
            action={() => Alert.alert(t('deleteTask'), t('confirmDelete'), [
              { text: t('cancel'), style: 'cancel' },
              { text: t('deleteTask'), style: 'destructive', onPress: () => change.mutate({ task, action: 'delete' }) }
            ])} />
        </>}
      </View>
    </Card>)}
    {tasks.data && (page > 1 || tasks.data.total > tasks.data.pageSize) && <View style={styles.row}>
      <Button title={t('previous')} secondary disabled={page === 1} action={() => setPage(page - 1)} />
      <Label kind="muted">{t('page', { page })}</Label>
      <Button title={t('next')} secondary disabled={page * tasks.data.pageSize >= tasks.data.total} action={() => setPage(page + 1)} />
    </View>}
    {detailId && detail.data && <TaskAdvancedSheet key={detail.data.id} task={detail.data} close={closeDetails}
      edit={() => { setEditing(detail.data); closeDetails() }} />}
    {editing && <TaskSheet task={editing === 'new' ? undefined : editing} spaceId={spaceId} projectId={projectId} goalId={goalId}
      close={() => setEditing(null)} saved={() => { setEditing(null); void refresh() }} />}
  </Screen>
}

export function TaskSheet({ task, spaceId, projectId, goalId, close, saved }: {
  task?: Task; spaceId?: string; projectId?: string; goalId?: string; close: () => void; saved: () => void
}) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const [details, showDetails] = useState(!!task)
  const [draft, setDraft] = useState<TaskWrite>(task ?? { title: '', spaceId, projectId, goalId })
  const [validation, setValidation] = useState(false)
  const client = useQueryClient()
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100), enabled: details })
  const parents = useQuery({ queryKey: ['tasks', 'choices'], queryFn: () => api.tasks({ pageSize: 100 }), enabled: details && !!task })
  const projects = useQuery({ queryKey: ['productivity', 'task-projects'], queryFn: () => growth.projects(), enabled: details })
  const goals = useQuery({ queryKey: ['productivity', 'task-goals'], queryFn: () => growth.goals(), enabled: details })
  const save = useMutation({
    mutationFn: (input: TaskWrite) => api.saveTask(input, task?.id), onSuccess: saved,
    onError: error => {
      if (error instanceof ApiError && error.status === 409) void client.invalidateQueries({ queryKey: ['tasks'] })
    }
  })
  function set<K extends keyof TaskWrite>(key: K, value: TaskWrite[K]) {
    setDraft(current => ({ ...current, [key]: value }))
  }
  function submit() {
    const invalidDate = [draft.scheduledDate, draft.dueDate].some(value => value && !validDate(value))
    setValidation(invalidDate)
    if (!invalidDate) save.mutate(draft)
  }

  return <Sheet title={t(task ? 'editTask' : 'quickAdd')} close={close}>
    <Field autoFocus label={t('title')} placeholder={t('titleHint')} value={draft.title} onChangeText={text => set('title', text)} maxLength={200} />
    {!details && <Button title={t('optional')} secondary action={() => showDetails(true)} />}
    {details && <>
      <Field label={t('description')} value={draft.description ?? ''} onChangeText={text => set('description', text || null)}
        maxLength={4000} multiline />
      <Choices label={t('space')} value={draft.spaceId ?? ''} choose={value => set('spaceId', value || null)}
        options={[{ value: '', label: t('inbox') }, ...(spaces.data?.items || []).map(space => ({ value: space.id,
          label: space.isBuiltIn && space.name === 'Islamic Life' ? t('islamicLife') : space.name }))]} />
      <Choices label={t('status')} value={draft.status ?? 'todo'} choose={value => set('status', value)}
        options={statuses.map(value => ({ value, label: t(value) }))} />
      <Choices label={t('priority')} value={draft.priority ?? 'none'} choose={value => set('priority', value)}
        options={priorities.map(value => ({ value, label: t(value) }))} />
      <Field label={t('scheduledDate')} placeholder="YYYY-MM-DD" value={draft.scheduledDate ?? ''} maxLength={10}
        onChangeText={date => set('scheduledDate', date || null)} />
      <Field label={t('dueDate')} placeholder="YYYY-MM-DD" value={draft.dueDate ?? ''} maxLength={10}
        onChangeText={date => set('dueDate', date || null)} />
      <Field label={t('duration')} keyboardType="number-pad" value={draft.estimatedDuration?.toString() ?? ''}
        onChangeText={minutes => set('estimatedDuration', minutes ? Number(minutes.replace(/\D/g, '')) : null)} />
      <Field label={s.actualDuration} keyboardType="number-pad" value={draft.actualDuration?.toString() ?? ''}
        onChangeText={minutes => set('actualDuration', minutes ? Number(minutes.replace(/\D/g, '')) : null)} />
      <Choices label={s.project} value={draft.projectId ?? ''} choose={value => set('projectId', value || null)}
        options={[{ value: '', label: t('notSet') }, ...(projects.data ?? []).map(item => ({ value: item.id, label: item.title }))]} />
      <Choices label={s.goal} value={draft.goalId ?? ''} choose={value => set('goalId', value || null)}
        options={[{ value: '', label: t('notSet') }, ...(goals.data ?? []).map(item => ({ value: item.id, label: item.title }))]} />
      {task && <Choices label={t('parentTask')} value={draft.parentTaskId ?? ''} choose={value => set('parentTaskId', value || null)}
        options={[{ value: '', label: t('notSet') }, ...(parents.data?.items || []).filter(parent => parent.id !== task.id)
          .map(parent => ({ value: parent.id, label: parent.title }))]} />}
    </>}
    <Notice error={spaces.error || parents.error || save.error}>{validation && t('invalidInput')}</Notice>
    <Button title={t(task ? 'save' : 'addTask')} disabled={!draft.title.trim() || save.isPending} action={submit} />
  </Sheet>
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)
}

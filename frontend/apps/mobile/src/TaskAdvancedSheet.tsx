import { useState } from 'react'
import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { emptyCheckId, frequencies, planning } from '@lifeflow/api-client/planning'
import type { Frequency, TaskMeta } from '@lifeflow/api-client/planning'
import { planningText } from '@lifeflow/localization/planning'
import type { Task } from '@lifeflow/shared-types'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Sheet, Toggle, styles } from './ui'

const work = planning(api)

export function TaskAdvancedSheet({ task, close, edit }: { task: Task; close: () => void; edit: () => void }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const router = useRouter()
  const cache = useQueryClient()
  const meta = useQuery({ queryKey: ['task-meta', task.id], queryFn: () => work.taskMeta(task.id) })
  const duplicate = useMutation({ mutationFn: () => work.duplicate(task.id), onSuccess: () => cache.invalidateQueries({ queryKey: ['tasks'] }) })
  return <Sheet title={task.title} close={close}>
    {task.description && <Label>{task.description}</Label>}
    {!task.deletedAt && <View style={styles.wrap}>
      <Button title={t('editTask')} secondary action={edit} />
      <Button title={t('duplicateTask')} secondary disabled={duplicate.isPending} action={() => duplicate.mutate()} />
      <Button title={s.file} secondary action={() => {
        close()
        router.push({ pathname: '/library', params: { section: 'resources', new: 'file', taskId: task.id } })
      }} />
    </View>}
    <Notice error={meta.error || duplicate.error}>{duplicate.isSuccess && s.saved}</Notice>
    {meta.isPending && <Busy />}
    {meta.data && <TaskMetadata key={meta.data.version} id={task.id} data={meta.data} readOnly={!!task.deletedAt} />}
    {!task.deletedAt && <TaskRepeat id={task.id} />}
  </Sheet>
}

function TaskMetadata({ id, data, readOnly }: { id: string; data: TaskMeta; readOnly: boolean }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const cache = useQueryClient()
  const [checks, setChecks] = useState(data.checklist)
  const [tags, setTags] = useState(data.tags.join(', '))
  const [requires, setRequires] = useState(data.prerequisites)
  const [show, setShow] = useState(false)
  const tasks = useQuery({ queryKey: ['tasks', 'planning'], queryFn: () => api.tasks({ pageSize: 100 }), enabled: show })
  const save = useMutation({ mutationFn: () => work.saveTaskMeta(id, { version: data.version, checklist: checks,
    tags: tags.split(/[,،]/).map(tag => tag.trim()).filter(Boolean), prerequisites: requires }),
    onSuccess: async value => {
      cache.setQueryData(['task-meta', id], value)
      await Promise.all([cache.invalidateQueries({ queryKey: ['tasks'] }), cache.invalidateQueries({ queryKey: ['task', id] })])
    } })
  function update(index: number, change: Partial<TaskMeta['checklist'][number]>) {
    setChecks(list => list.map((item, position) => position === index ? { ...item, ...change } : item))
  }
  return <Card>
    <Label kind="heading">{s.checklist}</Label>
    {checks.map((check, index) => <View key={check.id + index} style={styles.field}>
      <Field label={`${s.checklist} ${index + 1}`} value={check.title} onChangeText={title => update(index, { title })} maxLength={140} editable={!readOnly} />
      {!readOnly && <View style={styles.wrap}>
        <Toggle label={t('completeTask')} value={check.completed} change={completed => update(index, { completed })} />
        <Button title={s.remove} secondary action={() => setChecks(value => value.filter((_, i) => i !== index))} />
      </View>}
    </View>)}
    {!readOnly && <Button title={s.addCheck} secondary disabled={checks.length >= 50}
      action={() => setChecks([...checks, { id: emptyCheckId, title: '', completed: false }])} />}
    <Field label={s.labels} value={tags} placeholder={s.tagsHint} onChangeText={setTags} editable={!readOnly} maxLength={700} />
    {!readOnly && <Button title={s.dependencies} secondary action={() => setShow(!show)} />}
    {show && tasks.data?.items.filter(task => task.id !== id).map(task => <Toggle key={task.id} label={task.title}
      value={requires.includes(task.id)} change={checked => setRequires(checked ? [...requires, task.id].slice(0, 30)
        : requires.filter(id => id !== task.id))} />)}
    {!!data.history.length && <>
      <Label kind="heading">{s.history}</Label>
      {data.history.map(entry => <Label key={entry.status + entry.at} kind="muted">{t(entry.status)} · {new Date(entry.at).toLocaleString(i18n.language)}</Label>)}
    </>}
    <Notice error={save.error || tasks.error} />
    {!readOnly && <Button title={s.save} disabled={save.isPending || checks.some(row => !row.title.trim())} action={() => save.mutate()} />}
  </Card>
}

function TaskRepeat({ id }: { id: string }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const cache = useQueryClient()
  const [open, setOpen] = useState(false)
  const [frequency, setFrequency] = useState<Frequency>('weekly')
  const [interval, setInterval] = useState('1')
  const [end, setEnd] = useState('')
  const value = useQuery({ queryKey: ['recurrence', 'task', id], queryFn: () => work.repeat('task', id).then(result => result ?? null), enabled: open })
  const refresh = async () => {
    await Promise.all([cache.invalidateQueries({ queryKey: ['recurrence', 'task', id] }),
      cache.invalidateQueries({ queryKey: ['tasks'] }), cache.invalidateQueries({ queryKey: ['calendar'] })])
  }
  const save = useMutation({ mutationFn: () => work.saveRepeat('task', id, { frequency, interval: Number(interval), endsOn: end || null }), onSuccess: refresh })
  const stop = useMutation({ mutationFn: () => work.clearRepeat('task', id), onSuccess: refresh })
  return <Card>
    <Button title={s.repeat} secondary action={() => setOpen(!open)} />
    {open && <>
      {value.data && <Label kind="muted">{s[value.data.frequency]} · {value.data.interval}{value.data.endsOn ? ' · ' + value.data.endsOn : ''}</Label>}
      <Choices label={s.repeat} value={frequency} choose={setFrequency} options={frequencies.map(value => ({ value, label: s[value] }))} />
      <Field label={s.every} value={interval} onChangeText={setInterval} keyboardType="number-pad" />
      <Field label={s.endsOn} value={end} onChangeText={setEnd} placeholder="YYYY-MM-DD" maxLength={10} />
      <Notice error={value.error || save.error || stop.error}>{(save.isSuccess || stop.isSuccess) && s.saved}</Notice>
      <Button title={s.changeFuture} disabled={save.isPending || Number(interval) < 1 || Number(interval) > 60} action={() => save.mutate()} />
      {value.data && <Button title={s.stopRepeat} secondary disabled={stop.isPending} action={() => stop.mutate()} />}
    </>}
  </Card>
}

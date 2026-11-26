import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { planningText } from '@lifeflow/localization/planning'
import { planning } from '@lifeflow/api-client/planning'
import type { DailyTemplate, TemplateBlock } from '@lifeflow/api-client/planning'
import { api } from './api'
import { Loading, Message } from './ui'

const plan = planning(api)
const blankBlock = { title: '', start: '09:00', end: '10:00' }

export function CalendarPlans({ date, refresh }: { date: string; refresh: () => void }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const client = useQueryClient()
  const day = useQuery({ queryKey: ['day-plan', date], queryFn: () => plan.day(date) })
  const week = useQuery({ queryKey: ['week-plan', date], queryFn: () => plan.week(date) })
  const tasks = useQuery({ queryKey: ['tasks', 'planning'], queryFn: () => api.tasks({ pageSize: 100 }) })
  const templates = useQuery({ queryKey: ['templates'], queryFn: plan.templates })
  const saveDay = useMutation({ mutationFn: (form: FormData) => plan.saveDay(date, {
    intent: String(form.get('intent') ?? ''), topTasks: form.getAll('task').map(String).filter(Boolean)
  }), onSuccess: (value) => { client.setQueryData(['day-plan', date], value) } })
  const saveWeek = useMutation({ mutationFn: (form: FormData) => plan.saveWeek(date, {
    goals: String(form.get('goals') ?? ''), plan: String(form.get('week') ?? '')
  }), onSuccess: () => client.invalidateQueries({ queryKey: ['week-plan'] }) })
  const apply = useMutation({ mutationFn: (id: string) => plan.applyTemplate(id, date), onSuccess: refresh })
  const remove = useMutation({ mutationFn: plan.deleteTemplate, onSuccess: () => client.invalidateQueries({ queryKey: ['templates'] }) })
  const [editor, setEditor] = useState<DailyTemplate | 'new' | null>(null)

  return <div className="planning-panels">
    <section className="panel stack">
      <h2>{s.dayPlan}</h2>
      {day.isPending && <Loading />}
      <Message error={day.error || saveDay.error} />
      {day.data && <form className="stack" onSubmit={event => { event.preventDefault(); saveDay.mutate(new FormData(event.currentTarget)) }}>
        <label>{s.intent}<textarea name="intent" maxLength={1000} defaultValue={day.data.intent} /></label>
        <fieldset className="stack"><legend>{s.topTasks}</legend>
          {[0,1,2].map(index => <select key={index} name="task" aria-label={`${s.topTasks} ${index + 1}`} defaultValue={day.data?.topTasks[index] ?? ''}>
            <option value="">—</option>{tasks.data?.items.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
            {!!day.data?.topTasks[index] && !tasks.data?.items.some(task => task.id === day.data?.topTasks[index]) &&
              <option key={day.data.topTasks[index]} value={day.data.topTasks[index]}>{s.task}</option>}
          </select>)}
        </fieldset>
        <button className="primary" disabled={saveDay.isPending}>{s.save}</button>
        {saveDay.isSuccess && <Message>{s.saved}</Message>}
      </form>}
    </section>
    <section className="panel stack">
      <h2>{s.weekPlan}</h2>
      {week.isPending && <Loading />}
      <Message error={week.error || saveWeek.error} />
      {week.data && <form className="stack" onSubmit={event => { event.preventDefault(); saveWeek.mutate(new FormData(event.currentTarget)) }}>
        <label>{s.goals}<textarea name="goals" maxLength={3000} defaultValue={week.data.goals} /></label>
        <label>{s.weekNotes}<textarea name="week" maxLength={3000} defaultValue={week.data.plan} /></label>
        <button className="primary" disabled={saveWeek.isPending}>{s.save}</button>
        {saveWeek.isSuccess && <Message>{s.saved}</Message>}
      </form>}
    </section>
    <section className="panel stack">
      <div className="panel-heading"><h2>{s.templates}</h2>
        <button className="secondary" type="button" onClick={() => setEditor('new')}>{s.templateName}</button></div>
      <Message error={templates.error || apply.error || remove.error}>{apply.isSuccess && s.saved}</Message>
      {templates.data?.map(template => <div className="filter-row" key={template.id}>
        <button className="text-button" type="button" onClick={() => setEditor(template)}>{template.name}</button>
        <button className="secondary" type="button" onClick={() => apply.mutate(template.id)} disabled={apply.isPending}>{s.apply}</button>
        <button className="secondary" type="button" onClick={() => remove.mutate(template.id)} disabled={remove.isPending}>{s.remove}</button>
      </div>)}
      {editor && <TemplateEditor key={editor === 'new' ? 'new' : editor.id} template={editor === 'new' ? undefined : editor}
        close={() => setEditor(null)} saved={() => { setEditor(null); void client.invalidateQueries({ queryKey: ['templates'] }) }} />}
    </section>
  </div>
}

function TemplateEditor({ template, close, saved }: { template?: DailyTemplate; close: () => void; saved: () => void }) {
  const { i18n } = useTranslation()
  const s = planningText(i18n.language)
  const [name, setName] = useState(template?.name ?? '')
  const [blocks, setBlocks] = useState(template?.blocks ?? [blankBlock])
  const save = useMutation({ mutationFn: (input: Omit<DailyTemplate, 'id'>) => plan.saveTemplate(input, template?.id), onSuccess: saved })
  function setBlock(index: number, changes: Partial<TemplateBlock>) {
    setBlocks(values => values.map((block, position) => position === index ? { ...block, ...changes } : block))
  }

  return <form className="stack" onSubmit={event => {
    event.preventDefault()
    save.mutate({ name, blocks: blocks.map(block => ({ ...block, start: block.start.slice(0, 5) + ':00', end: block.end.slice(0, 5) + ':00' })) })
  }}>
    <label>{s.templateName}<input value={name} onChange={event => setName(event.target.value)} maxLength={100} required /></label>
    {blocks.map((block, index) => <div className="field-grid" key={index}>
      <label>{s.eventTitle}<input value={block.title} onChange={event => setBlock(index, { title: event.target.value })} required /></label>
      <label>{s.starts}<input type="time" value={block.start.slice(0, 5)} onChange={event => setBlock(index, { start: event.target.value })} required /></label>
      <label>{s.ends}<input type="time" value={block.end.slice(0, 5)} onChange={event => setBlock(index, { end: event.target.value })} required /></label>
      <button type="button" className="secondary" disabled={blocks.length <= 1} onClick={() => setBlocks(values => values.filter((_, i) => i !== index))}>{s.remove}</button>
    </div>)}
    <Message error={save.error} />
    <div className="filter-row">
      <button type="button" className="secondary" disabled={blocks.length >= 20} onClick={() => setBlocks([...blocks, blankBlock])}>{s.addBlock}</button>
      <button type="button" className="secondary" onClick={close}>{s.cancel}</button>
      <button className="primary" disabled={save.isPending}>{s.save}</button>
    </div>
  </form>
}

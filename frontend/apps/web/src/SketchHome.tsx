import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Check, Plus } from 'lucide-react'
import { dateInZone } from '@lifeflow/api-client/planning'
import { productivity } from '@lifeflow/api-client/productivity'
import type { Task, TaskWrite } from '@lifeflow/shared-types'
import { api } from './api'
import { Dialog, Loading, Message, Pagination, useSpaceName } from './ui'

export function useSketchText() {
  const { i18n } = useTranslation()
  const ar = i18n.language.startsWith('ar')
  return ar ? {
    sections: 'أقسامي', week: 'أسبوع', month: 'شهر', journal: 'مذكراتي', progress: 'التقدّم',
    newTask: 'مهمة جديدة', taskName: 'اسم المهمة', date: 'التاريخ', section: 'القسم', noSection: 'من غير قسم',
    monthlyReport: 'إحصائيات الشهر', completed: 'المهام المكتملة', focus: 'وقت التركيز', minutes: 'دقيقة',
    focusBySection: 'توزيع وقت التركيز على الأقسام', noFocus: 'مفيش وقت تركيز مسجّل للشهر ده.',
    withoutSection: 'من غير قسم', monthInput: 'اختار شهر', dailyActivity: 'المهام المكتملة حسب اليوم',
    journalTitle: 'العنوان', journalText: 'التفاصيل', journalType: 'النوع', journalHint: 'اكتب كلمة مرور حسابك لفتح المذكرات.',
    unlock: 'فتح المذكرات', lock: 'قفل', badPassword: 'كلمة المرور غير صحيحة، أو الحساب مقفول مؤقتًا.',
    positives: 'إيجابيات', negatives: 'سلبيات', notes: 'مذكرات', newEntry: 'مذكرة جديدة', emptyJournal: 'لسه مفيش مذكرات هنا.'
  } : {
    sections: 'My sections', week: 'Week', month: 'Month', journal: 'My journal', progress: 'Progress',
    newTask: 'New task', taskName: 'Task name', date: 'Date', section: 'Section', noSection: 'No section',
    monthlyReport: 'Monthly statistics', completed: 'Completed tasks', focus: 'Focus time', minutes: 'minutes',
    focusBySection: 'Focus time by section', noFocus: 'No focus time recorded for this month.',
    withoutSection: 'No section', monthInput: 'Select a month', dailyActivity: 'Completed tasks by day',
    journalTitle: 'Title', journalText: 'Details', journalType: 'Category', journalHint: 'Enter your account password to open your journal.',
    unlock: 'Unlock journal', lock: 'Lock', badPassword: 'The password is incorrect, or the account is temporarily locked.',
    positives: 'Positives', negatives: 'Negatives', notes: 'Notes', newEntry: 'New entry', emptyJournal: 'No journal entries yet.'
  }
}

export function SketchHome({ zone }: { zone?: string }) {
  const { t, i18n } = useTranslation()
  const name = useSpaceName()
  const [page, setPage] = useState(1)
  const cache = useQueryClient()
  const tasks = useQuery({ queryKey: ['tasks', 'home', page], queryFn: () => api.tasks({ view: 'today', page }) })
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const change = useMutation({ mutationFn: (task: Task) => api.saveTask({
    ...task, status: task.status === 'completed' ? 'todo' : 'completed'
  }, task.id), onSuccess: () => Promise.all([
    cache.invalidateQueries({ queryKey: ['tasks'] }),
    cache.invalidateQueries({ queryKey: ['calendar'] }),
    cache.invalidateQueries({ queryKey: ['productivity', 'analytics'] })
  ]) })
  return <section className="sketch-today">
    <header><p className="sketch-date">{new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full', timeZone: zone }).format(new Date())}</p>
      <h1>{t('today')}</h1></header>
    <Message error={tasks.error || change.error || spaces.error} />
    {tasks.isPending && <Loading />}
    {tasks.data?.items.length === 0 && <p className="panel sketch-empty">{t('emptyToday')}</p>}
    {!!tasks.data?.items.length && <ul className="panel sketch-list">
      {tasks.data.items.map(task => {
        const space = spaces.data?.items.find(space => space.id === task.spaceId)
        const done = task.status === 'completed'
        return <li key={task.id}>
          <button className={done ? 'sketch-check sketch-checked' : 'sketch-check'} type="button" aria-pressed={done}
            aria-label={`${t(done ? 'reopenTask' : 'completeTask')}: ${task.title}`}
            disabled={task.status === 'cancelled' || change.isPending} onClick={() => change.mutate(task)}>
            {done && <Check size={15} />}
          </button>
          <Link className={done ? 'task-completed' : ''} dir="auto" to={`/tasks?item=${task.id}`}>{task.title}</Link>
          {space && <Link className="sketch-tag" to={`/tasks?space=${space.id}`}>{name(space)}</Link>}
        </li>
      })}
    </ul>}
    {tasks.data && <Pagination page={tasks.data} setPage={setPage} />}
  </section>
}

export function SketchQuickAdd({ zone, defaultSpace, close }: { zone?: string; defaultSpace?: string; close: () => void }) {
  const { t } = useTranslation()
  const copy = useSketchText()
  const name = useSpaceName()
  const cache = useQueryClient()
  const [date, setDate] = useState(() => dateInZone(new Date(), zone))
  const [space, setSpace] = useState(defaultSpace ?? '')
  const [title, setTitle] = useState('')
  const options = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const save = useMutation({ mutationFn: (input: TaskWrite) => api.saveTask(input), onSuccess: async () => {
    close()
    await Promise.all([cache.invalidateQueries({ queryKey: ['tasks'] }), cache.invalidateQueries({ queryKey: ['calendar'] })])
  } })
  return <Dialog title={copy.newTask} close={close} className="sketch-sheet">
    <form className="stack sketch-quick-form" onSubmit={event => {
      event.preventDefault()
      if (title.trim()) save.mutate({ title: title.trim(), scheduledDate: date || null, spaceId: space || null })
    }}>
      <label>{copy.taskName}<input autoFocus required value={title} onChange={event => setTitle(event.target.value)} maxLength={200} dir="auto" /></label>
      <div className="field-grid">
        <label>{copy.date}<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        <label>{copy.section}<select value={space} onChange={event => setSpace(event.target.value)}>
          <option value="">{copy.noSection}</option>
          {space && !options.data?.items.some(item => item.id === space) && <option value={space}>{copy.section}</option>}
          {options.data?.items.map(item => <option value={item.id} key={item.id}>{name(item)}</option>)}
        </select></label>
      </div>
      <Message error={save.error || options.error} />
      <button type="submit" className="primary" disabled={!title.trim() || save.isPending}><Plus size={19} />{t('save')}</button>
    </form>
  </Dialog>
}

const analytics = productivity(api)
const chartColors = ['#5267d5', '#8b72d2', '#3c91ba', '#4c9a94', '#a65d98', '#bd7c56']

export function SketchMonth({ zone }: { zone?: string }) {
  const { i18n } = useTranslation()
  const copy = useSketchText()
  const today = dateInZone(new Date(), zone)
  const [month, setMonth] = useState('')
  const selected = month || today.slice(0, 7)
  const from = selected + '-01'
  const end = new Date(from + 'T00:00:00Z')
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  const to = [end.toISOString().slice(0, 10), today].sort()[0]
  const query = useQuery({ queryKey: ['productivity', 'analytics', from, to], queryFn: () => analytics.analytics(from, to) })
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 })
  const duration = (ms: number) => number.format(ms / 60000) + ' ' + copy.minutes
  const spaces = query.data?.spaces.filter(space => space.focusMilliseconds > 0) ?? []
  const total = spaces.reduce((sum, space) => sum + space.focusMilliseconds, 0)
  let offset = 0
  const slices = spaces.map((space, index) => {
    const start = offset
    offset += space.focusMilliseconds / total * 100
    return `${chartColors[index % chartColors.length]} ${start}% ${offset}%`
  })
  const max = Math.max(1, ...(query.data?.activity.map(day => day.completedTasks) ?? []))

  return <section className="stack">
    <header className="section-intro"><h1>{copy.monthlyReport}</h1>
      <label>{copy.monthInput}<input type="month" value={selected} max={today.slice(0, 7)}
        onChange={event => { if (event.target.value <= today.slice(0, 7)) setMonth(event.target.value) }} /></label>
    </header>
    {query.isPending && <Loading />}
    <Message error={query.error} />
    {query.data && <>
      <div className="sketch-month-metrics">
        <section className="panel"><p>{copy.completed}</p><strong>{number.format(query.data.completedTasks)}</strong></section>
        <section className="panel"><p>{copy.focus}</p><strong>{duration(query.data.focusMilliseconds)}</strong></section>
      </div>
      <section className="panel stack"><h2>{copy.focusBySection}</h2>
        {total === 0 ? <p>{copy.noFocus}</p> : <div className="sketch-chart">
          <div aria-hidden="true" className="sketch-donut" style={{ background: `conic-gradient(${slices.join(', ')})` }} />
          <ul>{spaces.map((space, index) => <li key={space.spaceId ?? 'none'}>
            <span className="sketch-dot" aria-hidden="true" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
            {space.spaceName ?? copy.withoutSection} · {number.format(space.focusMilliseconds / total * 100)}% · {duration(space.focusMilliseconds)}
          </li>)}</ul>
        </div>}
      </section>
      <section className="panel stack"><h2>{copy.dailyActivity}</h2>
        <ul className="sketch-bars">{query.data.activity.map(day => <li key={day.date}>
          <div style={{ height: Math.max(2, day.completedTasks / max * 100) + '%' }} aria-hidden="true" />
          <time dateTime={day.date} title={day.date + ' · ' + number.format(day.completedTasks)}><span className="sr-only">{day.date + ': ' + number.format(day.completedTasks)}</span>{Number(day.date.slice(-2))}</time>
        </li>)}</ul>
      </section>
    </>}
  </section>
}

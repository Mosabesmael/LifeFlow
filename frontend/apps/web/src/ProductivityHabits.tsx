import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { dateLabel, dayLabel, productivity, shiftDate, weekdays } from '@lifeflow/api-client/productivity'
import type { Habit, HabitDay, HabitWrite, ProductivityText } from '@lifeflow/api-client/productivity'
import { api } from './api'
import { Dialog, Loading, Message, useSpaceName } from './ui'
import { useProductivityAction } from './ProductivityPage'

const client = productivity(api)
const initial: HabitWrite = { title: '', isReligious: false, frequency: 'daily', weekdays: [], measure: 'yesNo', target: 1 }
export type ProductivityProps = { language: string; label: ProductivityText; openNew?: boolean }

export function ProductivityHabits({ language, label, openNew }: ProductivityProps) {
  const [archived, setArchived] = useState(false)
  const [editor, edit] = useState<Habit | 'new' | undefined>(openNew ? 'new' : undefined)
  const [history, inspect] = useState<Habit>()
  const query = useQuery({ queryKey: ['productivity', 'habits', archived], queryFn: () => client.habits(archived) })
  const action = useProductivityAction()

  return <section className="stack">
    <div className="panel-heading">
      <h2>{label('habits')}</h2>
      <div className="productivity-actions">
        <button className="secondary" type="button" aria-pressed={archived} onClick={() => setArchived(!archived)}>
          {label(archived ? 'current' : 'archived')}
        </button>
        <button className="primary" type="button" onClick={() => edit('new')}>{label('newHabit')}</button>
      </div>
    </div>
    {query.isPending && <Loading />}
    <Message error={query.error || action.error} />
    {query.data?.items.length === 0 && <p className="panel">{label('noItems')}</p>}
    <div className="productivity-grid">{query.data?.items.map(habit => <article className="panel stack" key={habit.id}>
      <h3>{habit.title}</h3>
      <p className="productivity-status">{[label(habit.frequency), label(habit.measure), habit.isReligious && label('worship'),
        habit.isPaused && label('paused'), habit.isArchived && label('archived')].filter(Boolean).join(' · ')}</p>
      <div className="productivity-actions">
        <button className="primary" type="button" onClick={() => inspect(habit)}>{label('habitHistory')}</button>
        <button className="secondary" type="button" onClick={() => edit(habit)}>{label('edit')}</button>
        {!habit.isArchived && <button className="secondary" type="button" disabled={action.isPending} onClick={() =>
          action.mutate(() => client.habitState(habit, !habit.isPaused, false))}>{label(habit.isPaused ? 'resume' : 'pause')}</button>}
        <button className="secondary" type="button" disabled={action.isPending} onClick={() =>
          action.mutate(() => client.habitState(habit, habit.isPaused, !habit.isArchived))}>{label(habit.isArchived ? 'restore' : 'archive')}</button>
      </div>
    </article>)}</div>
    {editor && <HabitEditor language={language} label={label} source={editor === 'new' ? undefined : editor} close={() => edit(undefined)} />}
    {history && query.data && <History language={language} label={label} habit={history} today={query.data.today} close={() => inspect(undefined)} />}
  </section>
}

function HabitEditor({ source, close, label, language }: ProductivityProps & { source?: Habit; close: () => void }) {
  const [draft, change] = useState<HabitWrite>(source ?? initial)
  const spaces = useQuery({ queryKey: ['spaces', 'productivity'], queryFn: () => api.spaces(false, 1, 100) })
  const spaceName = useSpaceName()
  const action = useProductivityAction(close)
  const set = <K extends keyof HabitWrite>(key: K, value: HabitWrite[K]) => change(current => ({ ...current, [key]: value }))
  return <Dialog title={label(source ? 'edit' : 'newHabit')} close={close}>
    <form className="stack" onSubmit={event => {
      event.preventDefault()
      action.mutate(() => client.saveHabit({ ...draft, reminderTime: draft.reminderTime ? draft.reminderTime.slice(0, 5) + ':00' : null }, source?.id))
    }}>
      <label>{label('title')}<input autoFocus required value={draft.title} maxLength={150} onChange={event => set('title', event.target.value)} /></label>
      <label>{label('space')}<select value={draft.spaceId ?? ''} onChange={event => set('spaceId', event.target.value || null)}>
        <option value="">{label('none')}</option>
        {spaces.data?.items.map(space => <option key={space.id} value={space.id}>{spaceName(space)}</option>)}
      </select></label>
      <div className="productivity-inline">
        <label>{label('frequency')}<select value={draft.frequency} onChange={event => {
          const frequency = event.target.value as HabitWrite['frequency']
          change(previous => ({ ...previous, frequency, weekdays: frequency === 'weekly' ? previous.weekdays.slice(0, 1) : previous.weekdays }))
        }}>
          {(['daily', 'weekly', 'custom'] as const).map(value => <option key={value} value={value}>{label(value)}</option>)}
        </select></label>
        <label>{label('measure')}<select value={draft.measure} onChange={event => {
          const measure = event.target.value as HabitWrite['measure']
          change(previous => ({ ...previous, measure, target: measure === 'yesNo' ? 1 : previous.target }))
        }}>
          {(['yesNo', 'count', 'duration'] as const).map(value => <option key={value} value={value}>{label(value)}</option>)}
        </select></label>
      </div>
      {draft.frequency !== 'daily' && <fieldset><legend>{label('weekdays')}</legend>
        <div className="productivity-actions">{weekdays.map((day, index) =>
          <button key={day} type="button" className={draft.weekdays.includes(day) ? 'primary' : 'secondary'}
            aria-pressed={draft.weekdays.includes(day)} onClick={() => set('weekdays', draft.frequency === 'weekly' ? [day] :
              draft.weekdays.includes(day) ? draft.weekdays.filter(value => value !== day) : [...draft.weekdays, day])}>
            {dayLabel(index, language)}
          </button>)}</div>
      </fieldset>}
      {draft.measure !== 'yesNo' && <label>{label('target')}<input type="number" min="1" max={draft.measure === 'duration' ? 1440 : 100000}
        required value={draft.target || ''} onChange={event => set('target', Number(event.target.value))} /></label>}
      <label>{label('reminder')}<input type="time" value={draft.reminderTime?.slice(0, 5) ?? ''} onChange={event => set('reminderTime', event.target.value)} /></label>
      <label className="productivity-actions"><input type="checkbox" checked={draft.isReligious} onChange={event => set('isReligious', event.target.checked)} />
        {label('worship')}</label>
      <Message error={spaces.error || action.error} />
      <button className="primary" type="submit" disabled={action.isPending || (draft.frequency !== 'daily' && draft.weekdays.length === 0)}>{label('save')}</button>
    </form>
  </Dialog>
}

function History({ habit, label, language, today, close }: ProductivityProps & { habit: Habit; today: string; close: () => void }) {
  const [end, setEnd] = useState(today)
  const [selected, select] = useState(today)
  const history = useQuery({ queryKey: ['productivity', 'history', habit.id, end],
    queryFn: () => client.history(habit.id, shiftDate(end, -27), end) })
  const start = history.data?.from ?? shiftDate(end, -27)
  const day = history.data?.days.find(value => value.date === selected)
  function page(delta: number) {
    const candidate = shiftDate(end, delta)
    const endDate = candidate > today ? today : candidate
    setEnd(endDate)
    select(endDate)
  }
  return <Dialog title={habit.title + ' · ' + label('habitHistory')} close={close}>
    <div className="stack">
      <div className="productivity-actions">
        <button className="secondary" type="button" disabled={start <= habit.createdOn} onClick={() => page(-28)}>{label('previous')}</button>
        <span>{dateLabel(start, language)} – {dateLabel(end, language)}</span>
        <button className="secondary" type="button" disabled={end >= today} onClick={() => page(28)}>{label('next')}</button>
      </div>
      {history.isPending && <Loading />}
      <Message error={history.error} />
      {history.data && <><p>{label('completed')} {history.data.completed} / {history.data.expected} · {label('rest')} {history.data.restDays}</p>
        <div className="productivity-heatmap">{history.data.days.map(item => {
          const state = item.isRest ? 'rest' : item.completed ? 'completed' : item.isScheduled ? 'missed' : 'noOccurrence'
          return <button type="button" key={item.date} data-state={state} aria-pressed={item.date === selected}
            disabled={!item.isScheduled && !item.isRest && item.value === null}
            title={dateLabel(item.date, language) + ' · ' + label(state)} onClick={() => select(item.date)}>
            {Number(item.date.slice(-2))}
          </button>
        })}</div>
      </>}
      {day && (day.isScheduled || day.isRest || day.value !== null) && <LogForm key={day.date + ':' + day.value + ':' + day.isRest}
        day={day} id={habit.id} label={label} language={language} />}
    </div>
  </Dialog>
}

function LogForm({ day, id, label, language }: ProductivityProps & { day: HabitDay; id: string }) {
  const [value, amount] = useState(String(day.value ?? day.target ?? 1))
  const action = useProductivityAction()
  return <form className="stack" onSubmit={event => {
    event.preventDefault()
    action.mutate(() => client.logHabit(id, day.date, Number(value), false))
  }}>
    <h3>{dateLabel(day.date, language)}</h3>
    {day.measure === 'yesNo' ?
      <label>{label('status')}<select value={value} onChange={event => amount(event.target.value)}>
        <option value="1">{label('completed')}</option><option value="0">{label('missed')}</option>
      </select></label> :
      <label>{label(day.measure === 'duration' ? 'duration' : 'amount')}<input required type="number" min="0"
        max={day.measure === 'duration' ? 1440 : 100000} value={value} onChange={event => amount(event.target.value)} /></label>}
    <Message error={action.error} />
    <div className="productivity-actions">
      <button type="submit" className="primary" disabled={action.isPending}>{label('save')}</button>
      <button type="button" className="secondary" disabled={action.isPending} onClick={() =>
        action.mutate(() => client.logHabit(id, day.date, null, true))}>{label('rest')}</button>
      {(day.isRest || day.value !== null) && <button type="button" className="secondary" disabled={action.isPending}
        onClick={() => action.mutate(() => client.clearLog(id, day.date))}>{label('clear')}</button>}
    </div>
  </form>
}

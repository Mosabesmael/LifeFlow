import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { focusKinds, initialFocusMinutes, productivity, timerSeconds, timerText } from '@lifeflow/api-client/productivity'
import type { FocusKind } from '@lifeflow/api-client/productivity'
import type { ProductivityProps } from './ProductivityHabits'
import { api } from './api'
import { Loading, Message } from './ui'
import { useProductivityAction } from './ProductivityPage'

const client = productivity(api)

export function ProductivityFocus({ label, language }: ProductivityProps) {
  const [kind, setKind] = useState<FocusKind>('focus')
  const [minutes, setMinutes] = useState(initialFocusMinutes)
  const [threshold, setThreshold] = useState('4')
  const [taskId, setTask] = useState('')
  const [now, setNow] = useState(Date.now)
  const board = useQuery({ queryKey: ['productivity', 'focus'], queryFn: client.focus, refetchOnWindowFocus: 'always' })
  const focus = board.data?.active
  const refetch = board.refetch
  const tasks = useQuery({ queryKey: ['tasks', 'productivity'], queryFn: () => api.tasks({ view: 'all', pageSize: 100 }) })
  const action = useProductivityAction()
  const seconds = focus && board.data ? timerSeconds(focus, board.data.receivedAt, now) : 0
  const expired = focus?.status === 'running' && focus.durationSeconds !== null && seconds === 0

  useEffect(() => {
    if (focus?.status !== 'running') return
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [focus?.id, focus?.status])
  useEffect(() => { if (expired) void refetch() }, [expired, refetch])

  const suggested = (board.data?.completedSinceLongBreak ?? 0) >= (Number(threshold) || 4) ? 'longBreak' : 'shortBreak'
  const displayDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  return <section className="stack">
    {board.isPending && <Loading />}
    <Message error={board.error || tasks.error || action.error} />
    <article className="panel stack">
      <div className="panel-heading"><h2>{label('timer')}</h2>{focus && <span>{label(focus.status)}</span>}</div>
      {focus ? <>
        <p dir="ltr" role="timer" className="productivity-timer">{timerText(seconds)}</p>
        <div className="productivity-actions">
          <button type="button" className="primary" disabled={expired || action.isPending} onClick={() =>
            action.mutate(() => client.changeFocus(focus, focus.status === 'paused' ? 'resume' : 'pause'))}>
            {label(focus.status === 'paused' ? 'resume' : 'pause')}
          </button>
          <button type="button" className="secondary" disabled={expired || action.isPending} onClick={() =>
            action.mutate(() => client.changeFocus(focus, 'stop'))}>{label('stop')}</button>
        </div>
      </> : <form className="stack" onSubmit={event => {
        event.preventDefault()
        action.mutate(() => client.startFocus(kind, kind === 'stopwatch' ? null : Math.round(Number(minutes[kind]) * 60),
          taskId && (kind === 'focus' || kind === 'stopwatch') ? taskId : undefined))
      }}>
        <p dir="ltr" className="productivity-timer">{timerText(Math.max(0, Math.round((Number(minutes[kind]) || 0) * 60)))}</p>
        <div className="productivity-inline">
          <label>{label('timer')}<select value={kind} onChange={event => setKind(event.target.value as FocusKind)}>
            {focusKinds.map(value => <option key={value} value={value}>{label(value)}</option>)}
          </select></label>
          {kind !== 'stopwatch' && <label>{label('minutes')}<input required type="number" min=".1" max="480" step="any"
            value={minutes[kind]} onChange={event => setMinutes({ ...minutes, [kind]: event.target.value })} /></label>}
          {(kind === 'focus' || kind === 'stopwatch') && <label>{label('linkedTask')}<select value={taskId}
            onChange={event => setTask(event.target.value)}>
            <option value="">{label('none')}</option>
            {tasks.data?.items.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}
          </select></label>}
          <label>{label('longAfter')}<input type="number" min="1" max="20" required value={threshold}
            onChange={event => setThreshold(event.target.value)} /></label>
        </div>
        <div className="productivity-actions">
          <button className="primary" type="submit" disabled={action.isPending || board.isPending}>{label('start')}</button>
          <button className="secondary" type="button" onClick={() => setKind(suggested)}>{label('nextBreak')} · {label(suggested)}</button>
        </div>
      </form>}
    </article>
    <article className="panel stack">
      <h2>{label('focusHistory')}</h2>
      {board.data?.history.length === 0 && <p>{label('noItems')}</p>}
      <ul className="productivity-history">{board.data?.history.map(session =>
        <li key={session.id}><span>{displayDate.format(new Date(session.startedAt))} · {label(session.kind)} · {label(session.status)}</span>
          <span dir="ltr">{timerText(Math.floor(session.elapsedMilliseconds / 1000))}</span></li>)}</ul>
    </article>
  </section>
}

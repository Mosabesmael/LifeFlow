import { useEffect, useState } from 'react'
import { AppState, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { dateLabel, dayLabel, focusKinds, initialFocusMinutes, isTime, shiftDate, timerSeconds, timerText, weekdays } from '@lifeflow/api-client/productivity'
import type { FocusKind, Habit, HabitDay, HabitWrite } from '@lifeflow/api-client/productivity'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Sheet, Toggle, styles } from './ui'
import { client, useProductivityAction } from './ProductivityShared'
import type { ProductivityProps } from './ProductivityShared'

const initial: HabitWrite = { title: '', isReligious: false, frequency: 'daily', weekdays: [], measure: 'yesNo', target: 1 }

export function ProductivityHabits({ label, language, openNew }: ProductivityProps) {
  const [archived, archive] = useState(false)
  const [editing, edit] = useState<Habit | 'new' | undefined>(openNew ? 'new' : undefined)
  const [history, inspect] = useState<Habit>()
  const query = useQuery({ queryKey: ['productivity', 'habits', archived], queryFn: () => client.habits(archived) })
  const action = useProductivityAction()
  return <>
    <View style={styles.wrap}>
      <Button title={label('newHabit')} action={() => edit('new')} />
      <Button title={label(archived ? 'current' : 'archived')} secondary action={() => archive(!archived)} />
    </View>
    {query.isPending && <Busy />}
    <Notice error={query.error || action.error} />
    {query.data?.items.length === 0 && <Label kind="muted">{label('noItems')}</Label>}
    {query.data?.items.map(habit => <Card key={habit.id}>
      <Label kind="heading">{habit.title}</Label>
      <Label kind="muted">{[label(habit.frequency), label(habit.measure), habit.isReligious && label('worship'),
        habit.isPaused && label('paused')].filter(Boolean).join(' · ')}</Label>
      <View style={styles.wrap}>
        <Button title={label('habitHistory')} action={() => inspect(habit)} />
        <Button title={label('edit')} secondary action={() => edit(habit)} />
        {!archived && <Button title={label(habit.isPaused ? 'resume' : 'pause')} secondary disabled={action.isPending}
          action={() => action.mutate(() => client.habitState(habit, !habit.isPaused, false))} />}
        <Button title={label(archived ? 'restore' : 'archive')} secondary disabled={action.isPending}
          action={() => action.mutate(() => client.habitState(habit, habit.isPaused, !archived))} />
      </View>
    </Card>)}
    {editing && <HabitEditor label={label} language={language} source={editing === 'new' ? undefined : editing} close={() => edit(undefined)} />}
    {history && query.data && <HabitHistory label={label} language={language} habit={history} today={query.data.today} close={() => inspect(undefined)} />}
  </>
}

function HabitEditor({ label, language, source, close }: ProductivityProps & { source?: Habit; close: () => void }) {
  const [draft, setDraft] = useState<HabitWrite>(source ?? initial)
  const [target, setTarget] = useState(String(draft.target))
  const [time, setTime] = useState(draft.reminderTime?.slice(0, 5) ?? '')
  const spaces = useQuery({ queryKey: ['spaces', 'productivity'], queryFn: () => api.spaces(false, 1, 100) })
  const action = useProductivityAction(close)
  const supportedTarget = draft.measure === 'yesNo' || /^\d+$/.test(target) && Number(target) >= 1 &&
    Number(target) <= (draft.measure === 'duration' ? 1440 : 100000)
  return <Sheet title={label(source ? 'edit' : 'newHabit')} close={close}>
    <Field label={label('title')} value={draft.title} onChangeText={title => setDraft({ ...draft, title })} maxLength={150} />
    <Choices label={label('space')} value={draft.spaceId ?? ''} choose={value => setDraft({ ...draft, spaceId: value || null })}
      options={[{ value: '', label: label('none') }, ...(spaces.data?.items.map(space => ({ value: space.id, label: space.name })) ?? [])]} />
    <Choices label={label('frequency')} value={draft.frequency} choose={frequency => setDraft({
      ...draft, frequency, weekdays: frequency === 'weekly' ? draft.weekdays.slice(0, 1) : draft.weekdays
    })} options={(['daily', 'weekly', 'custom'] as const).map(value => ({ value, label: label(value) }))} />
    {draft.frequency !== 'daily' && <><Label>{label('weekdays')}</Label><View style={styles.wrap}>
      {weekdays.map((day, index) => <Button key={day} title={dayLabel(index, language, 'long')} secondary={!draft.weekdays.includes(day)}
        action={() => setDraft({ ...draft, weekdays: draft.frequency === 'weekly' ? [day] :
          draft.weekdays.includes(day) ? draft.weekdays.filter(value => value !== day) : [...draft.weekdays, day] })} />)}
    </View></>}
    <Choices label={label('measure')} value={draft.measure} choose={measure => setDraft({ ...draft, measure })}
      options={(['yesNo', 'count', 'duration'] as const).map(value => ({ value, label: label(value) }))} />
    {draft.measure !== 'yesNo' && <Field label={label('target')} value={target} onChangeText={setTarget} keyboardType="number-pad" />}
    <Field label={label('reminder') + ' (HH:MM)'} value={time} onChangeText={setTime} maxLength={5} />
    {time && !isTime(time) && <Label kind="muted">{label('invalidTime')}</Label>}
    <Toggle label={label('worship')} value={draft.isReligious} change={isReligious => setDraft({ ...draft, isReligious })} />
    <Notice error={action.error || spaces.error} />
    <Button title={label('save')} disabled={action.isPending || !draft.title.trim() || !supportedTarget ||
      !!time && !isTime(time) || draft.frequency !== 'daily' && draft.weekdays.length === 0}
      action={() => action.mutate(() => client.saveHabit({
        ...draft, target: draft.measure === 'yesNo' ? 1 : Number(target), reminderTime: time ? time + ':00' : null
      }, source?.id))} />
  </Sheet>
}

function HabitHistory({ habit, today, label, language, close }: ProductivityProps & { habit: Habit; today: string; close: () => void }) {
  const [end, setEnd] = useState(today)
  const [selected, select] = useState(today)
  const start = shiftDate(end, -27)
  const query = useQuery({ queryKey: ['productivity', 'history', habit.id, end], queryFn: () => client.history(habit.id, start, end) })
  const day = query.data?.days.find(item => item.date === selected)
  function page(delta: number) {
    const date = shiftDate(end, delta)
    const next = date > today ? today : date
    setEnd(next)
    select(next)
  }
  return <Sheet title={habit.title + ' · ' + label('habitHistory')} close={close}>
    <View style={styles.wrap}>
      <Button title={label('previous')} secondary disabled={start <= habit.createdOn} action={() => page(-28)} />
      <Button title={label('next')} secondary disabled={end >= today} action={() => page(28)} />
    </View>
    <Label>{dateLabel(start, language)} – {dateLabel(end, language)}</Label>
    {query.isPending && <Busy />}
    <Notice error={query.error} />
    {query.data && <>
      <Label>{label('completed')} {query.data.completed} / {query.data.expected} · {label('rest')} {query.data.restDays}</Label>
      <View style={styles.wrap}>{query.data.days.map(item => {
        const status = item.isRest ? 'rest' : item.completed ? 'completed' : item.isScheduled ? 'missed' : 'noOccurrence'
        return <Button key={item.date} title={dateLabel(item.date, language, 'short') + ' · ' + label(status)}
          secondary={item.date !== selected} disabled={!item.isScheduled && !item.isRest && item.value === null}
          action={() => select(item.date)} />
      })}</View>
    </>}
    {day && (day.isScheduled || day.isRest || day.value !== null) && <HabitLog key={day.date + ':' + day.value + ':' + day.isRest}
      day={day} id={habit.id} label={label} language={language} />}
  </Sheet>
}

function HabitLog({ day, id, label, language }: ProductivityProps & { day: HabitDay; id: string }) {
  const [value, setValue] = useState(String(day.value ?? day.target ?? 1))
  const action = useProductivityAction()
  return <Card>
    <Label kind="heading">{dateLabel(day.date, language)}</Label>
    {day.measure === 'yesNo' ? <Choices label={label('status')} value={value} choose={setValue}
      options={[{ value: '1', label: label('completed') }, { value: '0', label: label('missed') }]} /> :
      <Field label={label(day.measure === 'duration' ? 'duration' : 'amount')} value={value} onChangeText={setValue} keyboardType="number-pad" />}
    <Notice error={action.error} />
    <View style={styles.wrap}>
      <Button title={label('save')} disabled={action.isPending || !/^\d+$/.test(value) || Number(value) > (day.measure === 'duration' ? 1440 : 100000)}
        action={() => action.mutate(() => client.logHabit(id, day.date, Number(value), false))} />
      <Button title={label('rest')} secondary disabled={action.isPending} action={() => action.mutate(() => client.logHabit(id, day.date, null, true))} />
      {(day.isRest || day.value !== null) && <Button title={label('clear')} secondary disabled={action.isPending}
        action={() => action.mutate(() => client.clearLog(id, day.date))} />}
    </View>
  </Card>
}

export function ProductivityFocus({ label, language }: ProductivityProps) {
  const [kind, select] = useState<FocusKind>('focus')
  const [durations, setDurations] = useState(initialFocusMinutes)
  const [threshold, setThreshold] = useState('4')
  const [taskId, setTask] = useState('')
  const [assign, setAssign] = useState(false)
  const [now, setNow] = useState(Date.now)
  const query = useQuery({ queryKey: ['productivity', 'focus'], queryFn: client.focus, refetchOnMount: 'always' })
  const tasks = useQuery({ queryKey: ['tasks', 'productivity'], queryFn: () => api.tasks({ view: 'all', pageSize: 100 }), enabled: assign })
  const action = useProductivityAction()
  const focus = query.data?.active
  const refetch = query.refetch
  const seconds = focus && query.data ? timerSeconds(focus, query.data.receivedAt, now) : 0
  const expired = focus?.status === 'running' && focus.durationSeconds !== null && seconds === 0
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') return
      setNow(Date.now())
      void refetch()
    })
    return () => subscription.remove()
  }, [refetch])
  useEffect(() => {
    if (focus?.status !== 'running') return
    const tick = () => setNow(Date.now())
    tick()
    const interval = setInterval(tick, 250)
    return () => clearInterval(interval)
  }, [focus?.id, focus?.status])
  useEffect(() => { if (expired) void refetch() }, [expired, refetch])

  const duration = Number(durations[kind])
  const suggested = (query.data?.completedSinceLongBreak ?? 0) >= (Number(threshold) || 4) ? 'longBreak' : 'shortBreak'
  const displayDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' })
  return <>
    {query.isPending && <Busy />}
    <Notice error={query.error || tasks.error || action.error} />
    <Card>
      <Label kind="heading">{label('timer')}</Label>
      {focus ? <>
        <Label kind="title">{timerText(seconds)}</Label>
        <Label>{label(focus.status)}</Label>
        <View style={styles.wrap}>
          <Button title={label(focus.status === 'paused' ? 'resume' : 'pause')} disabled={expired || action.isPending}
            action={() => action.mutate(() => client.changeFocus(focus, focus.status === 'paused' ? 'resume' : 'pause'))} />
          <Button title={label('stop')} secondary disabled={expired || action.isPending}
            action={() => action.mutate(() => client.changeFocus(focus, 'stop'))} />
        </View>
      </> : <>
        <Label kind="title">{timerText(Math.max(0, Math.round((duration || 0) * 60)))}</Label>
        <Choices label={label('timer')} value={kind} choose={select} options={focusKinds.map(value => ({ value, label: label(value) }))} />
        {kind !== 'stopwatch' && <Field label={label('minutes')} value={durations[kind]} keyboardType="decimal-pad"
          onChangeText={value => setDurations({ ...durations, [kind]: value })} />}
        {(kind === 'focus' || kind === 'stopwatch') && (assign ?
          <Choices label={label('linkedTask')} value={taskId} choose={setTask} options={[
            { value: '', label: label('none') }, ...(tasks.data?.items.map(task => ({ value: task.id, label: task.title })) ?? [])
          ]} /> :
          <Button title={label('linkedTask')} secondary action={() => setAssign(true)} />)}
        <Field label={label('longAfter')} value={threshold} keyboardType="number-pad" onChangeText={setThreshold} />
        <Button title={label('start')} disabled={query.isPending || action.isPending ||
          kind !== 'stopwatch' && !(duration >= .1 && duration <= 480)}
          action={() => action.mutate(() => client.startFocus(kind, kind === 'stopwatch' ? null : Math.round(duration * 60),
            taskId && (kind === 'focus' || kind === 'stopwatch') ? taskId : undefined))} />
        <Button title={label('nextBreak') + ' · ' + label(suggested)} secondary action={() => select(suggested)} />
      </>}
    </Card>
    <Card><Label kind="heading">{label('focusHistory')}</Label>
      {query.data?.history.length === 0 && <Label kind="muted">{label('noItems')}</Label>}
      {query.data?.history.map(item => <View key={item.id} style={styles.row}>
        <View style={{ flex: 1 }}><Label>{label(item.kind)} · {label(item.status)}</Label>
          <Label kind="muted">{displayDate.format(new Date(item.startedAt))}</Label></View>
        <Label>{timerText(Math.floor(item.elapsedMilliseconds / 1000))}</Label>
      </View>)}
    </Card>
  </>
}

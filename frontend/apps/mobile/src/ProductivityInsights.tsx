import { useState } from 'react'
import { View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { dateLabel, isDate, localDateString, shiftDate } from '@lifeflow/api-client/productivity'
import type { Review, ReviewPeriod, ReviewWrite } from '@lifeflow/api-client/productivity'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, styles } from './ui'
import { client, useProductivityAction } from './ProductivityShared'
import type { ProductivityProps } from './ProductivityShared'

const fields = ['accomplishments', 'learned', 'improvements', 'priorities'] as const
const weeklyFields = ['weeklyAccomplishments', 'weeklyLearned', 'weeklyImprovements', 'weeklyPriorities'] as const

export function ProductivityAnalytics({ label, language }: ProductivityProps) {
  const [range, setRange] = useState<'7' | '30'>('7')
  const [selected, select] = useState('')
  const preferences = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const today = localDateString(preferences.data?.timeZone)
  const candidate = selected || today
  const valid = isDate(candidate) && candidate <= today && candidate >= '1900-01-31'
  const from = shiftDate(valid ? candidate : today, 1 - Number(range))
  const analytics = useQuery({ queryKey: ['productivity', 'analytics', from, candidate],
    queryFn: () => client.analytics(from, candidate), enabled: valid })
  const data = analytics.data
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
  const minutes = (ms: number) => number.format(ms / 60000) + ' ' + label('minutes')
  return <>
    <Choices label={label('activity')} value={range} choose={setRange}
      options={[{ value: '7', label: label('weeklyActivity') }, { value: '30', label: label('monthlyActivity') }]} />
    <Field label={label('to') + ' (YYYY-MM-DD)'} placeholder={today} value={selected} onChangeText={select} maxLength={10} />
    {!valid && <Label kind="muted">{label('invalidDate')}</Label>}
    <Label kind="muted">{label('insightsHelp')}</Label>
    {valid && analytics.isPending && <Busy />}
    <Notice error={analytics.error} />
    {data && <>
      <Card>
        <Label kind="heading">{dateLabel(data.from, language)} – {dateLabel(data.to, language)}</Label>
        {([
          [label('completed'), number.format(data.completedTasks)], [label('pending'), number.format(data.pendingTasks)],
          [label('overdue'), number.format(data.overdueTasks)], [label('rate'), data.completionRate + '%'],
          [label('focusTime'), minutes(data.focusMilliseconds)]
        ]).map(([key, value]) => <View key={key} style={styles.row}><Label>{key}</Label><Label>{value}</Label></View>)}
      </Card>
      <Card><Label kind="heading">{label('focusBySpace')}</Label>
        {data.spaces.length === 0 && <Label kind="muted">{label('noItems')}</Label>}
        {data.spaces.map(space => <View key={space.spaceId ?? 'unassigned'} style={styles.row}>
          <Label>{space.spaceName ?? label('noSpace')}</Label><Label>{minutes(space.focusMilliseconds)}</Label>
        </View>)}
      </Card>
      <Card><Label kind="heading">{label('goals')}</Label>
        {data.goals.length === 0 && <Label kind="muted">{label('noItems')}</Label>}
        {data.goals.map(goal => <View key={goal.id} style={styles.row}><Label>{goal.title}</Label><Label>{goal.progress}%</Label></View>)}
      </Card>
      <Card><Label kind="heading">{label('activity')}</Label>
        {data.activity.map(day => <View key={day.date}>
          <Label>{dateLabel(day.date, language)}</Label>
          <Label kind="muted">{number.format(day.completedTasks)} {label('tasks')} · {number.format(day.completedHabits)} {label('habits')}
            {' · '}{minutes(day.focusMilliseconds)}</Label>
        </View>)}
      </Card>
    </>}
  </>
}

export function ProductivityReviews({ label, language }: ProductivityProps) {
  const [period, setPeriod] = useState<ReviewPeriod>('daily')
  const [selected, select] = useState('')
  const preferences = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const today = localDateString(preferences.data?.timeZone)
  const valid = !selected || isDate(selected) && selected <= today
  const review = useQuery({ queryKey: ['productivity', 'review', period, selected],
    queryFn: () => client.review(period, selected || undefined), enabled: valid })
  return <>
    <Choices label={label('reviews')} value={period} choose={setPeriod}
      options={(['daily', 'weekly'] as const).map(value => ({ value, label: label(value) }))} />
    <Field label={label('day') + ' (YYYY-MM-DD)'} placeholder={today} value={selected} onChangeText={select} maxLength={10} />
    {!valid && <Label kind="muted">{label('invalidDate')}</Label>}
    {valid && review.isPending && <Busy />}
    <Notice error={review.error} />
    {review.data && <ReviewForm key={period + review.data.from + ':' + review.data.version}
      review={review.data} language={language} label={label} />}
  </>
}

function ReviewForm({ review, label, language }: ProductivityProps & { review: Review }) {
  const [draft, edit] = useState<ReviewWrite>(review)
  const action = useProductivityAction()
  const minutes = new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(review.focusMilliseconds / 60000)
  return <Card>
    <Label kind="heading">{dateLabel(review.from, language)}{review.from !== review.to && ' – ' + dateLabel(review.to, language)}</Label>
    <Label kind="muted">{label('completedGoals')} {review.completedGoals} · {label('unfinishedTasks')} {review.unfinishedTasks} ·
      {' '}{label('focusTime')} {minutes} {label('minutes')}</Label>
    {fields.map((field, index) => <Field key={field} multiline maxLength={4000}
      label={label(review.period === 'weekly' ? weeklyFields[index] : field)} value={draft[field] ?? ''}
      onChangeText={value => edit({ ...draft, [field]: value })} />)}
    <Notice error={action.error} />
    <Button title={label('save')} disabled={action.isPending} action={() => action.mutate(() => client.saveReview(review.period, review.from, draft))} />
  </Card>
}

export function ProductivityMotivation({ label, language }: ProductivityProps) {
  const query = useQuery({ queryKey: ['productivity', 'motivation'], queryFn: client.motivation })
  const action = useProductivityAction()
  const data = query.data
  const text = (message: { ar: string; en: string }) => language.startsWith('ar') ? message.ar : message.en
  return <>
    {query.isPending && <Busy />}
    <Notice error={query.error || action.error} />
    {data && <>
      <Card>
        <Label kind="heading">{label('motivation')}</Label>
        <Label>{text(data.today)}</Label>
        <Button title={label(data.today.favorite ? 'removeFavorite' : 'addFavorite')} secondary disabled={action.isPending}
          action={() => action.mutate(() => client.favorite(data.today.id, !data.today.favorite))} />
      </Card>
      <Card>
        <Label kind="heading">{label('favorites')}</Label>
        {data.favorites.length === 0 && <Label kind="muted">{label('noItems')}</Label>}
        {data.favorites.map(message => <View key={message.id} style={{ gap: 6 }}>
          <Label>{text(message)}</Label>
          <Button title={label('removeFavorite')} secondary disabled={action.isPending} action={() => action.mutate(() => client.favorite(message.id, false))} />
        </View>)}
      </Card>
    </>}
  </>
}

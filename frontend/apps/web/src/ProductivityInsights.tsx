import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { dateLabel, localDateString, productivity, shiftDate } from '@lifeflow/api-client/productivity'
import type { Review, ReviewPeriod, ReviewWrite } from '@lifeflow/api-client/productivity'
import type { ProductivityProps } from './ProductivityHabits'
import { api } from './api'
import { Loading, Message } from './ui'
import { useProductivityAction } from './ProductivityPage'

const client = productivity(api)
const fields = ['accomplishments', 'learned', 'improvements', 'priorities'] as const
const weeklyFields = ['weeklyAccomplishments', 'weeklyLearned', 'weeklyImprovements', 'weeklyPriorities'] as const

export function ProductivityAnalytics({ label, language }: ProductivityProps) {
  const [range, setRange] = useState(7)
  const preferences = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const today = localDateString(preferences.data?.timeZone)
  const [selected, select] = useState('')
  const to = selected || today
  const from = shiftDate(to, 1 - range)
  const query = useQuery({ queryKey: ['productivity', 'analytics', from, to], queryFn: () => client.analytics(from, to) })
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
  const minutes = (milliseconds: number) => number.format(milliseconds / 60000) + ' ' + label('minutes')
  const data = query.data
  return <section className="stack">
    <div className="panel-heading"><h2>{label('analytics')}</h2>
      <div className="productivity-actions">
        <button className={range === 7 ? 'primary' : 'secondary'} type="button" aria-pressed={range === 7}
          onClick={() => setRange(7)}>{label('weeklyActivity')}</button>
        <button className={range === 30 ? 'primary' : 'secondary'} type="button" aria-pressed={range === 30}
          onClick={() => setRange(30)}>{label('monthlyActivity')}</button>
      </div>
    </div>
    <div className="productivity-actions">
      <p>{dateLabel(from, language)} – {dateLabel(to, language)}</p>
      <label>{label('to')}<input type="date" max={today} value={to} onChange={event => select(event.target.value)} /></label>
    </div>
    <p className="productivity-status">{label('insightsHelp')}</p>
    {query.isPending && <Loading />}
    <Message error={query.error} />
    {data && <>
      <div className="productivity-grid">{([
        [label('completed'), number.format(data.completedTasks)], [label('pending'), number.format(data.pendingTasks)],
        [label('overdue'), number.format(data.overdueTasks)], [label('rate'), data.completionRate + '%'],
        [label('focusTime'), minutes(data.focusMilliseconds)]
      ]).map(([title, value]) => <article className="panel stack" key={title}><h3>{title}</h3><strong className="productivity-amount">{value}</strong></article>)}</div>
      <div className="productivity-grid">
        <article className="panel stack"><h3>{label('focusBySpace')}</h3>
          {data.spaces.length === 0 && <p>{label('noItems')}</p>}
          <ul className="productivity-history">{data.spaces.map(space =>
            <li key={space.spaceId ?? 'unassigned'}><span>{space.spaceName ?? label('noSpace')}</span><span>{minutes(space.focusMilliseconds)}</span></li>)}</ul>
        </article>
        <article className="panel stack"><h3>{label('goals')}</h3>
          {data.goals.length === 0 && <p>{label('noItems')}</p>}
          <ul className="productivity-history">{data.goals.map(goal => <li key={goal.id}><span>{goal.title}</span><span>{goal.progress}%</span></li>)}</ul>
        </article>
      </div>
      <article className="panel stack"><h3>{label('activity')}</h3><ul className="productivity-history">
        {data.activity.map(day => <li key={day.date}><time dateTime={day.date}>{dateLabel(day.date, language)}</time>
          <span>{number.format(day.completedTasks)} {label('tasks')} · {number.format(day.completedHabits)} {label('habits')} · {minutes(day.focusMilliseconds)}</span></li>)}
      </ul></article>
    </>}
  </section>
}

export function ProductivityReviews({ label, language }: ProductivityProps) {
  const [period, setPeriod] = useState<ReviewPeriod>('daily')
  const [selected, select] = useState('')
  const preferences = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const today = localDateString(preferences.data?.timeZone)
  const review = useQuery({ queryKey: ['productivity', 'review', period, selected], queryFn: () => client.review(period, selected || undefined) })
  return <section className="stack">
    <div className="panel-heading"><h2>{label('reviews')}</h2>
      <div className="productivity-actions">{(['daily', 'weekly'] as const).map(value =>
        <button type="button" key={value} className={period === value ? 'primary' : 'secondary'} aria-pressed={period === value}
          onClick={() => setPeriod(value)}>{label(value)}</button>)}</div>
    </div>
    <label>{label('day')}<input type="date" max={today} value={selected || today} onChange={event => select(event.target.value)} /></label>
    {review.isPending && <Loading />}
    <Message error={review.error} />
    {review.data && <ReviewForm key={period + review.data.from + ':' + review.data.version} review={review.data} label={label} language={language} />}
  </section>
}

function ReviewForm({ review, label, language }: ProductivityProps & { review: Review }) {
  const [draft, edit] = useState<ReviewWrite>(review)
  const action = useProductivityAction()
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 1 })
  return <form className="panel stack" onSubmit={event => {
    event.preventDefault()
    action.mutate(() => client.saveReview(review.period, review.from, draft))
  }}>
    <h3>{dateLabel(review.from, language)}{review.from !== review.to && ' – ' + dateLabel(review.to, language)}</h3>
    <p>{label('completedGoals')} {review.completedGoals} · {label('unfinishedTasks')} {review.unfinishedTasks} ·
      {' '}{label('focusTime')} {number.format(review.focusMilliseconds / 60000)} {label('minutes')}</p>
    {fields.map((field, index) => <label key={field}>{label(review.period === 'weekly' ? weeklyFields[index] : field)}
      <textarea value={draft[field] ?? ''} maxLength={4000} onChange={event => edit({ ...draft, [field]: event.target.value })} />
    </label>)}
    <Message error={action.error} />
    <button type="submit" className="primary" disabled={action.isPending}>{label('save')}</button>
  </form>
}

export function ProductivityMotivation({ label, language }: ProductivityProps) {
  const query = useQuery({ queryKey: ['productivity', 'motivation'], queryFn: client.motivation })
  const action = useProductivityAction()
  const data = query.data
  const text = (message: { ar: string; en: string }) => language.startsWith('ar') ? message.ar : message.en
  return <section className="stack">
    <h2>{label('motivation')}</h2>
    {query.isPending && <Loading />}
    <Message error={query.error || action.error} />
    {data && <>
      <article className="panel stack">
        <p>{text(data.today)}</p>
        <button type="button" className="secondary" disabled={action.isPending} aria-pressed={data.today.favorite} onClick={() =>
          action.mutate(() => client.favorite(data.today.id, !data.today.favorite))}>
          {label(data.today.favorite ? 'removeFavorite' : 'addFavorite')}
        </button>
      </article>
      <article className="panel stack"><h3>{label('favorites')}</h3>
        {data.favorites.length === 0 && <p>{label('noItems')}</p>}
        <ul className="productivity-history">{data.favorites.map(message => <li key={message.id}>
          <p>{text(message)}</p><button type="button" className="secondary" disabled={action.isPending} onClick={() =>
            action.mutate(() => client.favorite(message.id, false))}>{label('removeFavorite')}</button>
        </li>)}</ul>
      </article>
    </>}
  </section>
}

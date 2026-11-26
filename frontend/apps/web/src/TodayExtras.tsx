import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CalendarDays, CircleCheck, Clock3, FolderOpen, Heart, ListChecks, Moon } from 'lucide-react'
import { planning, dateInZone, shiftDay, timeInZone } from '@lifeflow/api-client/planning'
import { productivity } from '@lifeflow/api-client/productivity'
import { planningText } from '@lifeflow/localization/planning'
import { api } from './api'
import { Message, useSpaceName } from './ui'

const work = planning(api)
const growth = productivity(api)

export function TodayExtras({ timeZone, showIslamic }: { timeZone?: string; showIslamic?: boolean }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const spaceName = useSpaceName()
  const spaces = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100) })
  const totals = useQuery({ queryKey: ['tasks', 'today-totals'], queryFn: async () => {
    const [all, completed, cancelled] = await Promise.all([
      api.tasks({ view: 'today', pageSize: 1 }),
      api.tasks({ view: 'today', status: 'completed', pageSize: 1 }),
      api.tasks({ view: 'today', status: 'cancelled', pageSize: 1 })
    ])
    return [all.total, completed.total, Math.max(0, all.total - completed.total - cancelled.total)]
  } })
  const date = dateInZone(new Date(), timeZone)
  const cache = useQueryClient()
  const daily = useQuery({ queryKey: ['day-plan', date], queryFn: () => work.day(date) })
  const tasks = useQuery({ queryKey: ['tasks', 'planning'], queryFn: () => api.tasks({ pageSize: 100 }),
    enabled: !!daily.data?.topTasks.length })
  const motivation = useQuery({ queryKey: ['motivation'], queryFn: growth.motivation })
  const schedule = useQuery({ queryKey: ['calendar', 'today-dashboard', date, showIslamic],
    queryFn: () => work.calendar(date, shiftDay(date, 7), !!showIslamic) })
  const events = schedule.data?.entries.filter(entry => entry.kind === 'event').slice(0, 3) ?? []
  const prayers = schedule.data?.prayers.filter(item => dateInZone(item.startsAt, timeZone) === date) ?? []
  const favorite = useMutation({ mutationFn: () => growth.favorite(motivation.data!.today.id, !motivation.data!.today.favorite),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['motivation'] }) })

  return <div className="today-overview">
    {motivation.data && <section className="panel stack today-message"><div className="panel-heading">
      <h2>{s.motivation}</h2>
      <button className="icon-button" type="button" aria-label={i18n.language.startsWith('ar') ? 'المفضلة' : 'Favorite'}
        aria-pressed={motivation.data.today.favorite} onClick={() => favorite.mutate()} disabled={favorite.isPending}>
        <Heart fill={motivation.data.today.favorite ? 'currentColor' : 'none'} size={18} /></button>
    </div><p>{i18n.language.startsWith('ar') ? motivation.data.today.ar : motivation.data.today.en}</p>
      <Message error={favorite.error} />
    </section>}
    {totals.data && <div className="today-metrics">
      {[ListChecks, CircleCheck, Clock3].map((Icon, index) => <section key={index} className="panel today-metric">
        <Icon size={20} aria-hidden="true" />
        <strong>{new Intl.NumberFormat(i18n.language).format(totals.data[index])}</strong>
        <span>{t((['today', 'completed', 'todo'] as const)[index])}</span>
      </section>)}
    </div>}
    {prayers.length > 0 && <section className="panel stack today-prayers">
      <h2><Moon size={19} /><Link to="/islamic">{s.prayerOverlay}</Link></h2>
      <ul>{prayers.map(prayer => <li key={prayer.name}><span>{s[prayer.name as keyof typeof s] ?? prayer.name}</span><small>{timeInZone(prayer.startsAt, timeZone)}</small></li>)}</ul>
    </section>}
    {!!spaces.data?.items.length && <section className="stack">
      <div className="panel-heading"><h2>{t('spaces')}</h2><Link to="/spaces">{t('addSpace')}</Link></div>
      <div className="today-spaces">{spaces.data.items.slice(0, 6).map(space => <Link className="panel today-space"
        key={space.id} to={`/tasks?space=${space.id}`}>
        {space.isBuiltIn ? <Moon size={23} /> : <FolderOpen size={23} />}
        <strong dir="auto">{spaceName(space)}</strong>
      </Link>)}</div>
    </section>}
    {daily.data?.topTasks.length ? <section className="panel stack"><h2><ListChecks size={19} />{s.topTasks}</h2>
      {!!daily.data.intent && <p>{daily.data.intent}</p>}
      <ul>{daily.data.topTasks.map(id => {
        const task = tasks.data?.items.find(task => task.id === id)
        return task ? <li key={id}><Link to={`/tasks?item=${id}`}>{task.title}</Link></li> : null
      })}</ul>
    </section> : null}
    {events.length > 0 && <section className="panel stack"><h2><CalendarDays size={19} />{t('upcoming')}</h2>
      <ul>{events.map(event => <li key={event.id}><Link to={`/calendar?date=${event.date}`}>{event.title}</Link>
        {event.startsAt && <small> · {timeInZone(event.startsAt, timeZone)}</small>}</li>)}</ul>
    </section>}
  </div>
}

import { useRouter } from 'expo-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { planning, dateInZone, shiftDay, timeInZone } from '@lifeflow/api-client/planning'
import { productivity } from '@lifeflow/api-client/productivity'
import { planningText } from '@lifeflow/localization/planning'
import { api } from './api'
import { Button, Card, Label, Notice } from './ui'

const work = planning(api)
const growth = productivity(api)

export function TodayExtras({ zone, showIslamic }: { zone?: string; showIslamic?: boolean }) {
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const arabic = i18n.language.startsWith('ar')
  const router = useRouter()
  const cache = useQueryClient()
  const date = dateInZone(new Date(), zone)
  const daily = useQuery({ queryKey: ['day-plan', date], queryFn: () => work.day(date) })
  const tasks = useQuery({ queryKey: ['tasks', 'planning'], queryFn: () => api.tasks({ pageSize: 100 }), enabled: !!daily.data?.topTasks.length })
  const motivation = useQuery({ queryKey: ['motivation'], queryFn: growth.motivation })
  const schedule = useQuery({ queryKey: ['calendar', 'today-dashboard', date, showIslamic],
    queryFn: () => work.calendar(date, shiftDay(date, 7), !!showIslamic) })
  const events = schedule.data?.entries.filter(entry => entry.kind === 'event').slice(0, 3) ?? []
  const prayers = schedule.data?.prayers.filter(item => dateInZone(item.startsAt, zone) === date) ?? []
  const favorite = useMutation({ mutationFn: () => growth.favorite(motivation.data!.today.id, !motivation.data!.today.favorite),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['motivation'] }) })
  return <>
    {motivation.data && <Card><Label kind="heading">{s.motivation}</Label>
      <Label>{arabic ? motivation.data.today.ar : motivation.data.today.en}</Label>
      <Button title={motivation.data.today.favorite ? (arabic ? 'إزالة من المفضلة' : 'Remove favorite') : (arabic ? 'أضف للمفضلة' : 'Favorite')}
        secondary disabled={favorite.isPending} action={() => favorite.mutate()} />
      <Notice error={favorite.error} />
    </Card>}
    {daily.data?.topTasks.length ? <Card><Label kind="heading">{s.topTasks}</Label>
      {!!daily.data.intent && <Label>{daily.data.intent}</Label>}
      {daily.data.topTasks.map(id => {
        const task = tasks.data?.items.find(item => item.id === id)
        return task && <Button key={id} title={task.title} secondary action={() => router.push({ pathname: '/tasks', params: { item: id } })} />
      })}
    </Card> : null}
    {events.length > 0 && <Card><Label kind="heading">{t('upcoming')}</Label>
      {events.map(event => <Button key={event.id} title={event.title} secondary action={() => router.push('/calendar')} />)}
    </Card>}
    {prayers.length > 0 && <Card><Label kind="heading">{s.prayerOverlay}</Label>
      {prayers.map(prayer => <Label key={prayer.name}>{s[prayer.name as keyof typeof s] ?? prayer.name} · {timeInZone(prayer.startsAt, zone)}</Label>)}
      <Button title={s.islamic} secondary action={() => router.push('/islamic')} />
    </Card>}
  </>
}

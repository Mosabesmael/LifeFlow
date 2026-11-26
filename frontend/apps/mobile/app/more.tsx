import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { planningText } from '@lifeflow/localization/planning'
import { Button, Card, Label, Screen } from '../src/ui'

export default function More() {
  const router = useRouter()
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  return <Screen>
    <Label kind="title">{s.more}</Label>
    <Card>
      <Button title={s.islamic} secondary action={() => router.push('/islamic')} />
      <Button title={s.library} secondary action={() => router.push('/library')} />
      <Button title={t('globalSearch')} secondary action={() => router.push({ pathname: '/library', params: { section: 'search' } })} />
      <Button title={s.productivity} secondary action={() => router.push('/productivity')} />
      <Button title={s.notifications} secondary action={() => router.push('/notifications')} />
      <Button title={t('settings')} secondary action={() => router.push('/settings')} />
    </Card>
  </Screen>
}

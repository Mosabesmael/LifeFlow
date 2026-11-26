import { useLocalSearchParams, useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { productivityText } from '@lifeflow/api-client/productivity'
import { Button, Label, Screen, styles } from '../src/ui'
import { ProductivityFocus, ProductivityHabits } from '../src/ProductivityHabitsFocus'
import { ProductivityGoals, ProductivityProjects } from '../src/ProductivityGrowth'
import { ProductivityAnalytics, ProductivityMotivation, ProductivityReviews } from '../src/ProductivityInsights'

const sections = {
  habits: ProductivityHabits, focus: ProductivityFocus, projects: ProductivityProjects, goals: ProductivityGoals,
  analytics: ProductivityAnalytics, reviews: ProductivityReviews, motivation: ProductivityMotivation
}

export default function ProductivityScreen() {
  const { i18n } = useTranslation()
  const router = useRouter()
  const params = useLocalSearchParams<{ section?: string; new?: string }>()
  const fromUrl = params.section as keyof typeof sections | undefined
  const active = fromUrl && Object.hasOwn(sections, fromUrl) ? fromUrl : 'habits'
  const label = productivityText(i18n.language)
  const Section = sections[active]
  return <Screen>
    <Label kind="title">{label('productivity')}</Label>
    <View style={styles.wrap}>
      {(Object.keys(sections) as (keyof typeof sections)[]).map(value =>
        <Button key={value} title={label(value)} secondary={active !== value} action={() => router.setParams({ section: value, new: '' })} />)}
    </View>
    <Section key={active + (params.new ?? '')} label={label} language={i18n.language} openNew={!!params.new} />
  </Screen>
}

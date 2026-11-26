import { useLocation, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { productivityText } from '@lifeflow/api-client/productivity'
import { ProductivityHabits } from './ProductivityHabits'
import { ProductivityFocus } from './ProductivityFocus'
import { ProductivityGoals, ProductivityProjects } from './ProductivityGrowth'
import { ProductivityAnalytics, ProductivityMotivation, ProductivityReviews } from './ProductivityInsights'
import './ProductivityPage.css'

const pages = {
  habits: ProductivityHabits,
  focus: ProductivityFocus,
  projects: ProductivityProjects,
  goals: ProductivityGoals,
  analytics: ProductivityAnalytics,
  reviews: ProductivityReviews,
  motivation: ProductivityMotivation
}

export function ProductivityPage() {
  const { i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const fromUrl = params.get('section') as keyof typeof pages | null
  const section = fromUrl && Object.hasOwn(pages, fromUrl) ? fromUrl : 'habits'
  const Page = pages[section]
  const label = productivityText(i18n.language)
  return <div className="productivity-page">
    <header className="section-intro"><h1>{label('productivity')}</h1></header>
    <nav className="productivity-tabs" aria-label={label('productivity')}>
      {(Object.keys(pages) as (keyof typeof pages)[]).map(value =>
        <button type="button" key={value} className={section === value ? 'primary' : 'secondary'} aria-pressed={section === value}
          onClick={() => setParams({ section: value })}>{label(value)}</button>)}
    </nav>
    <Page key={location.key} language={i18n.language} label={label} openNew={params.has('new')} />
  </div>
}

export function useProductivityAction(onSuccess?: () => void) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (action: () => Promise<unknown>) => { await action() },
    onSettled: () => cache.invalidateQueries({ queryKey: ['productivity'] }),
    onSuccess
  })
}

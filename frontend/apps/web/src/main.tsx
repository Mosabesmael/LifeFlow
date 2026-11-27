import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ApiError } from '@lifeflow/api-client'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-sans-arabic/400.css'
import '@fontsource/ibm-plex-sans-arabic/500.css'
import '@fontsource/ibm-plex-sans-arabic/600.css'
import '@fontsource/ibm-plex-sans-arabic/700.css'
import './i18n'
import './styles.css'
import { App } from './App'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always', retry: (attempt, error) => attempt === 0 && (!(error instanceof ApiError) || error.status >= 500) },
    mutations: { networkMode: 'always' }
  }
})
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <BrowserRouter><App /></BrowserRouter>
  </QueryClientProvider>
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/lifeflow-sw.js').catch(() => undefined)
}

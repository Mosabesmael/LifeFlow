import { ApiClient, lockBrowserSession } from '@lifeflow/api-client'
import { browserOfflineWorkspace } from '@lifeflow/api-client/indexed-db'
import { browserResumeKey, browserResumeStore } from '@lifeflow/api-client/resume-store'

declare const __LIFEFLOW_API_ORIGIN__: string
export const offline = browserOfflineWorkspace()

export const api = new ApiClient({
  origin: __LIFEFLOW_API_ORIGIN__,
  client: 'web',
  lockSession: lockBrowserSession,
  offline,
  resumeStore: browserResumeStore()
})

window.addEventListener('storage', event => {
  if (event.key === browserResumeKey || event.key === null) void api.observeSharedSession()
})

import { ApiClient, lockBrowserSession } from '@lifeflow/api-client'

declare const __LIFEFLOW_API_ORIGIN__: string

export const api = new ApiClient({
  origin: __LIFEFLOW_API_ORIGIN__,
  client: 'web',
  lockSession: lockBrowserSession
})

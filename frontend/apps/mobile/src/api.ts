import { ApiClient, lockBrowserSession } from '@lifeflow/api-client'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import { offline } from './offline'
import { browserResumeKey, browserResumeStore, offlineResumeStore } from '@lifeflow/api-client/resume-store'

const key = 'lifeflow.refresh'
const origin = process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:5080' : 'http://localhost:5080')
const web = Platform.OS === 'web'

export const api = new ApiClient({
  origin,
  client: web ? 'web' : 'mobile',
  offline,
  resumeStore: web ? browserResumeStore() : offlineResumeStore({
    get: () => SecureStore.getItemAsync('lifeflow.offline'),
    set: value => SecureStore.setItemAsync('lifeflow.offline', value),
    clear: () => SecureStore.deleteItemAsync('lifeflow.offline')
  }),
  lockSession: web ? lockBrowserSession : undefined,
  refreshStore: web ? undefined : {
    get: () => SecureStore.getItemAsync(key),
    set: token => SecureStore.setItemAsync(key, token),
    clear: () => SecureStore.deleteItemAsync(key)
  }
})

if (web && typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === browserResumeKey || event.key === null) void api.observeSharedSession()
})

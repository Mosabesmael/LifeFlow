import { ApiClient, lockBrowserSession } from '@lifeflow/api-client'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

const key = 'lifeflow.refresh'
const origin = process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:5080' : 'http://localhost:5080')
const web = Platform.OS === 'web'

export const api = new ApiClient({
  origin,
  client: web ? 'web' : 'mobile',
  lockSession: web ? lockBrowserSession : undefined,
  refreshStore: web ? undefined : {
    get: () => SecureStore.getItemAsync(key),
    set: token => SecureStore.setItemAsync(key, token),
    clear: () => SecureStore.deleteItemAsync(key)
  }
})

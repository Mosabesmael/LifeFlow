import { getRandomBytesAsync, randomUUID } from 'expo-crypto'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import { openDatabaseAsync } from 'expo-sqlite'
import { OfflineWorkspace, type OfflineState } from '@lifeflow/api-client/offline'

let connection: ReturnType<typeof openDatabaseAsync> | undefined
const keyName = 'lifeflow.offline.database'
const secureOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }

function open() {
  connection ??= (async () => {
    let key = await SecureStore.getItemAsync(keyName, secureOptions)
    if (!key) {
      key = Array.from(await getRandomBytesAsync(32), byte => byte.toString(16).padStart(2, '0')).join('')
      await SecureStore.setItemAsync(keyName, key, secureOptions)
    }
    if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('The local database key is invalid.')
    const db = await openDatabaseAsync('lifeflow-offline.db')
    try {
      if (!await db.getFirstAsync('PRAGMA cipher_version')) throw new Error('The local database requires SQLCipher.')
      await db.execAsync(`PRAGMA key = "x'${key}'"; PRAGMA secure_delete = ON;
        CREATE TABLE IF NOT EXISTS accounts (owner TEXT PRIMARY KEY NOT NULL, workspace TEXT NOT NULL)`)
      return db
    } catch (error) {
      await db.closeAsync()
      throw error
    }
  })().catch(error => { connection = undefined; throw error })
  return connection
}

export const offline = Constants.executionEnvironment === 'storeClient' ? undefined : new OfflineWorkspace({
  async read(owner) {
    const row = await (await open()).getFirstAsync<{ workspace: string }>('SELECT workspace FROM accounts WHERE owner = ?', owner)
    return row ? JSON.parse(row.workspace) as OfflineState : undefined
  },
  async write(owner, state) {
    await (await open()).runAsync('INSERT INTO accounts (owner, workspace) VALUES (?, ?) ON CONFLICT(owner) DO UPDATE SET workspace = excluded.workspace',
      owner, JSON.stringify(state))
  },
  async remove(owner) { await (await open()).runAsync('DELETE FROM accounts WHERE owner = ?', owner) }
}, randomUUID)

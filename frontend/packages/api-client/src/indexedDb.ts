import { OfflineWorkspace, type OfflineState } from './offline'
import { browserResumeKey, browserResumeStore } from './resumeStore'

export function browserOfflineWorkspace() {
  if (!globalThis.indexedDB || !globalThis.navigator?.locks || !globalThis.crypto?.randomUUID) return undefined
  try { localStorage.getItem(browserResumeKey) } catch { return undefined }
  const ticket = browserResumeStore()
  let connection: Promise<IDBDatabase> | undefined
  function open() {
    if (!connection) {
      connection = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('lifeflow-workspace', 1)
        request.onupgradeneeded = () => { request.result.createObjectStore('accounts') }
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          db.onversionchange = () => { db.close(); connection = undefined }
          resolve(db)
        }
      }).catch(error => { connection = undefined; throw error })
    }
    return connection
  }
  async function access<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction('accounts', mode)
      const request = action(tx.objectStore('accounts'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error || request.error)
    })
  }
  return new OfflineWorkspace({
    lock: (owner, action) => navigator.locks.request(`lifeflow-workspace-${owner}`, action),
    authorize: async owner => (await ticket.get())?.owner === owner,
    read: owner => access<OfflineState | undefined>('readonly', store => store.get(owner)),
    async write(owner, state) { await access('readwrite', store => store.put(state, owner)) },
    async remove(owner) { await access('readwrite', store => store.delete(owner)) }
  }, () => crypto.randomUUID())
}

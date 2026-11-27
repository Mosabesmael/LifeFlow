import type { Device, Page, Preferences, Profile, Registration, Session, Space, SpaceWrite, Task, TaskQuery, TaskWrite } from '@lifeflow/shared-types'
import { ApiError } from './ApiError'
import { isConnectionFailure, type OfflineWorkspace, type SyncChanges, type SyncOperation, type SyncResult } from './offline'
import type { OfflineResumeStore } from './resumeStore'

export { ApiError } from './ApiError'

export interface RefreshStore {
  get(): Promise<string | null>
  set(value: string): Promise<void>
  clear(): Promise<void>
}

type ApiOptions = {
  origin: string
  client: 'web' | 'mobile'
  refreshStore?: RefreshStore
  lockSession?: <T>(action: () => Promise<T>) => Promise<T>
  fetcher?: typeof fetch
  offline?: OfflineWorkspace
  resumeStore?: OfflineResumeStore
}

export class ApiClient {
  private token?: string
  private sessionId?: string
  private expired = false
  private offlineOnly = false
  private refreshPending?: Promise<Session>
  private readonly sessionListeners = new Set<() => void>()
  private readonly fetcher: typeof fetch

  constructor(private readonly options: ApiOptions) {
    this.fetcher = options.fetcher ?? ((input, init) => globalThis.fetch(input, init))
  }

  register = (input: Registration) => this.send<void>('/auth/register', { method: 'POST', body: input }, false)
  confirmEmail = (email: string, code: string) => this.send<void>('/auth/confirm-email', { method: 'POST', body: { email, code } }, false)
  resendVerification = (email: string) => this.send<void>('/auth/resend-verification', { method: 'POST', body: { email } }, false)
  forgotPassword = (email: string) => this.send<void>('/auth/forgot-password', { method: 'POST', body: { email } }, false)
  resetPassword = (email: string, code: string, newPassword: string) =>
    this.send<void>('/auth/reset-password', { method: 'POST', body: { email, code, newPassword } }, false)
  changePassword = (currentPassword: string, newPassword: string) =>
    this.send<void>('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } })

  async login(email: string, password: string, deviceName: string) {
    await this.refreshPending?.catch(() => undefined)
    return this.withLock(async () => {
      const session = await this.send<Session>('/auth/login', {
        method: 'POST', body: { email, password, deviceName, client: this.options.client }
      }, false)
      return this.accept(session)
    })
  }

  refresh(): Promise<Session> {
    if (this.refreshPending) return this.refreshPending
    this.refreshPending = this.withLock(async () => {
      if (this.expired) throw new ApiError(401)
      const expectedSessionId = this.sessionId
      const refreshToken = await this.options.refreshStore?.get()
      try {
        if (this.options.client === 'mobile' && !refreshToken) throw new ApiError(401)
        const session = await this.send<Session>('/auth/refresh', {
          method: 'POST', body: { client: this.options.client, refreshToken, expectedSessionId }
        }, false)
        if (expectedSessionId && session.sessionId !== expectedSessionId) throw new ApiError(401)
        return await this.accept(session)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) await this.expireSession()
        throw error
      }
    })
      .finally(() => { this.refreshPending = undefined })
    return this.refreshPending
  }

  async logout() {
    await this.refreshPending?.catch(() => undefined)
    let close: Promise<void> | undefined
    await this.withLock(async () => {
      const refreshToken = await this.options.refreshStore?.get()
      await this.send<void>('/auth/logout', {
        method: 'POST', body: { client: this.options.client, refreshToken, expectedSessionId: this.sessionId }
      }, true, false)
      close = this.clearSession()
    })
    await close
  }

  async clearSession(eraseOffline = false) {
    const sessionId = this.sessionId
    this.token = undefined
    this.sessionId = undefined
    this.expired = false
    this.offlineOnly = false
    const close = this.options.offline?.close(eraseOffline)
    await this.options.refreshStore?.clear()
    await this.options.resumeStore?.clear(sessionId).catch(() => undefined)
    await close
  }

  async resumeOffline() {
    const store = this.options.offline
    const ticket = await this.options.resumeStore?.get()
    if (!store || !ticket || Date.now() >= ticket.until) return false
    this.sessionId = ticket.sessionId
    this.offlineOnly = true
    this.expired = false
    store.activate(ticket.owner)
    try { await store.resume() }
    catch {
      store.activate()
      this.sessionId = undefined
      this.offlineOnly = false
      return false
    }
    return true
  }

  async observeSharedSession() {
    if (!this.sessionId || !this.options.offline?.active) return
    const current = await this.options.resumeStore?.get()
    if (current?.sessionId === this.sessionId) return
    this.token = undefined
    this.sessionId = undefined
    this.expired = true
    this.offlineOnly = false
    this.options.offline.activate()
    this.sessionListeners.forEach(listener => listener())
  }

  onSessionExpired(listener: () => void) {
    this.sessionListeners.add(listener)
    return () => { this.sessionListeners.delete(listener) }
  }

  private withLock<T>(action: () => Promise<T>) {
    return this.options.lockSession ? this.options.lockSession(action) : action()
  }

  private async expireSession() {
    this.token = undefined
    const sessionId = this.sessionId
    this.offlineOnly = false
    void this.options.offline?.close().catch(() => undefined)
    if (this.sessionId && !this.expired) {
      this.expired = true
      this.sessionListeners.forEach(listener => listener())
    }
    await this.options.refreshStore?.clear()
    await this.options.resumeStore?.clear(sessionId).catch(() => undefined)
  }

  profile = () => this.send<Profile>('/profile')
  saveProfile = (displayName: string) => this.send<Profile>('/profile', { method: 'PUT', body: { displayName } })
  preferences = async () => {
    const store = this.options.offline
    if (this.offlineOnly && store?.active) {
      const cached = await store.preferences()
      if (cached) return cached
    }
    try { return await this.saveCachedPreferences(this.send<Preferences>('/settings')) }
    catch (error) {
      if (store?.active && isConnectionFailure(error)) {
        const cached = await store.preferences()
        if (cached) return cached
      }
      throw error
    }
  }
  savePreferences = (input: Preferences) =>
    this.saveCachedPreferences(this.send<Preferences>('/settings', { method: 'PUT', body: input }))
  devices = () => this.send<Device[]>('/devices')
  revoke = (id?: string) => this.send<void>(id ? `/devices/${id}` : '/devices', { method: 'DELETE' })
  exportAccount = (password: string) =>
    this.send<ArrayBuffer>('/account/export', { method: 'POST', body: { password }, binary: true })
  eraseAccount = (password: string) =>
    this.send<void>('/account/delete', { method: 'POST', body: { password, confirmation: 'delete' } })

  tasks = (query: TaskQuery = {}) => this.workspaceRead(store => store.tasks(query),
    withQuery(query.view === 'inbox' ? '/inbox' : '/tasks', query), page => ({ tasks: page.items }))
  task = (id: string) => this.workspaceRead(store => store.task(id), `/tasks/${id}`, task => ({ tasks: [task] }))
  saveTask = (input: TaskWrite, id?: string) =>
    this.options.offline?.active ? this.options.offline.mutateTask(input, id, this.pushWorkspace) :
      this.send<Task>(id ? `/tasks/${id}` : '/tasks', { method: id ? 'PUT' : 'POST', body: input })
  deleteTask = async (task: Task) => {
    if (this.options.offline?.active) await this.options.offline.changeTask(task, 'deleteTask', this.pushWorkspace)
    else await this.send<void>(`/tasks/${task.id}?version=${task.version}`, { method: 'DELETE' })
  }
  changeTask = (task: Task, action: 'restore' | 'archive' | 'unarchive') =>
    this.options.offline?.active ? this.options.offline.changeTask(task, `${action}Task`, this.pushWorkspace) :
      this.send<Task>(`/tasks/${task.id}/${action}`, { method: 'POST', body: { version: task.version } })

  spaces = (archived = false, page = 1, pageSize = 30) =>
    this.workspaceRead(store => store.spaces(archived, page, pageSize), withQuery('/spaces', { archived, page, pageSize }),
      result => ({ spaces: result.items }))
  space = (id: string) => this.workspaceRead(store => store.space(id), `/spaces/${id}`, space => ({ spaces: [space] }))
  saveSpace = (input: SpaceWrite, id?: string) =>
    this.options.offline?.active ? this.options.offline.mutateSpace(input, id, this.pushWorkspace) :
      this.send<Space>(id ? `/spaces/${id}` : '/spaces', { method: id ? 'PUT' : 'POST', body: input })
  changeSpace = (space: Space, action: 'archive' | 'restore') =>
    this.options.offline?.active ? this.options.offline.changeSpace(space, `${action}Space`, this.pushWorkspace) :
      this.send<Space>(`/spaces/${space.id}/${action}`, { method: 'POST', body: { version: space.version } })

  syncWorkspace = async () => {
    if (!this.options.offline?.active) return false
    const resumed = this.offlineOnly
    if (resumed) await this.refresh()
    return await this.options.offline.sync(this.pushWorkspace, cursor => this.send<SyncChanges>(withQuery('/sync', { cursor }))) || resumed
  }

  private pushWorkspace = (operation: SyncOperation) =>
    this.send<SyncResult>('/sync/operations', { method: 'POST', body: operation })

  private async saveCachedPreferences(request: Promise<Preferences>) {
    const sessionId = this.sessionId
    const preferences = await request
    if (sessionId === this.sessionId && this.options.offline?.active)
      await this.options.offline.remember({ preferences }).catch(() => undefined)
    return preferences
  }

  private async workspaceRead<T>(cached: (store: OfflineWorkspace) => Promise<T>, path: string,
    records: (result: T) => { tasks?: Task[]; spaces?: Space[] }) {
    const store = this.options.offline
    const sessionId = this.sessionId
    if (store?.active && (store.status.pending || store.status.disconnected)) return cached(store)
    try {
      const result = await this.send<T>(path)
      if (store?.active && sessionId === this.sessionId) await store.remember(records(result)).catch(() => undefined)
      return result
    }
    catch (error) {
      if (!store?.active || sessionId !== this.sessionId || !isConnectionFailure(error)) throw error
      return cached(store)
    }
  }

  request<T>(path: `/${string}`, input: { method?: string; body?: unknown; journalToken?: string } = {}) {
    return this.send<T>(path, input)
  }

  absoluteUrl(path: string) {
    return `${this.options.origin.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
  }

  private async accept(session: Session) {
    if (this.options.refreshStore) {
      if (!session.refreshToken) throw new ApiError(500)
      await this.options.refreshStore.set(session.refreshToken)
    }
    this.token = session.accessToken
    this.sessionId = session.sessionId
    this.expired = false
    this.offlineOnly = false
    this.options.offline?.activate(session.userId)
    if (this.options.offline?.active && session.userId && session.sessionExpiresAt) {
      const until = Math.min(Date.parse(session.sessionExpiresAt), Date.now() + 24 * 60 * 60 * 1000)
      if (until > Date.now()) await this.options.resumeStore?.set({ owner: session.userId, sessionId: session.sessionId, until })
        .catch(() => undefined)
    }
    return session
  }

  private async send<T>(
    path: string, input: { method?: string; body?: unknown; journalToken?: string; binary?: boolean } = {}, auth = true, retry = true
  ): Promise<T> {
    const token = auth ? this.token : undefined
    const sessionId = this.sessionId
    const headers = new Headers({ Accept: 'application/json', 'X-LifeFlow-Client': this.options.client })
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (input.journalToken) headers.set('X-LifeFlow-Journal', input.journalToken)
    const multipart = typeof FormData !== 'undefined' && input.body instanceof FormData
    if (input.body !== undefined && !multipart) headers.set('Content-Type', 'application/json')

    const controller = new AbortController()
    const deadline = setTimeout(() => controller.abort(), input.binary ? 120_000 : 20_000)
    try {
      const response = await this.fetcher(`${this.options.origin.replace(/\/$/, '')}/api/v1${path}`, {
        method: input.method ?? 'GET', headers, signal: controller.signal,
        credentials: this.options.client === 'web' ? 'include' : 'omit',
        body: input.body === undefined ? undefined : multipart ? input.body as FormData : JSON.stringify(input.body)
      })
      if (auth && sessionId !== this.sessionId) throw new ApiError(401)
      if (response.status === 401 && auth && retry) {
        if (!this.token || this.token === token) await this.refresh()
        if (sessionId && sessionId !== this.sessionId) throw new ApiError(401)
        return this.send<T>(path, input, true, false)
      }
      if (response.status === 401 && auth) await this.expireSession()
      if (!response.ok) {
        const problem = await response.json().catch(() => null) as ({
          code?: string; detail?: string; title?: string; errors?: Record<string, string[]>
        } & SyncResult) | null
        const validation = Object.values(problem?.errors ?? {}).flat().join(' ')
        throw new ApiError(response.status, problem?.code || (problem?.conflict ? 'conflict' : undefined),
          problem?.detail || validation || problem?.title, problem?.conflict ? problem : undefined)
      }
      if (response.status === 204 || response.status === 202) return undefined as T
      const data = await (input.binary ? response.arrayBuffer() : response.json()) as T
      if (auth && sessionId !== this.sessionId) throw new ApiError(401)
      return data
    } finally { clearTimeout(deadline) }
  }
}

export function lockBrowserSession<T>(action: () => Promise<T>): Promise<T> {
  return globalThis.navigator?.locks ? navigator.locks.request('lifeflow-session', action) : action()
}

export function downloadArchive(bytes: ArrayBuffer) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'LifeFlow-data.zip'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function withQuery(path: string, entries: object) {
  const values = new URLSearchParams()
  for (const [key, value] of Object.entries(entries)) {
    if (value !== undefined && value !== null && value !== '') values.set(key, String(value))
  }
  return values.size ? `${path}?${values}` : path
}

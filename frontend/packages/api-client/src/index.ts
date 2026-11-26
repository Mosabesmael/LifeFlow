import type { Device, Page, Preferences, Profile, Registration, Session, Space, SpaceWrite, Task, TaskQuery, TaskWrite } from '@lifeflow/shared-types'

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code?: string, details?: string) {
    super(details || `Request failed (${status})`)
    this.name = 'ApiError'
  }
}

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
}

export class ApiClient {
  private token?: string
  private sessionId?: string
  private expired = false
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
    await this.withLock(async () => {
      const refreshToken = await this.options.refreshStore?.get()
      await this.send<void>('/auth/logout', {
        method: 'POST', body: { client: this.options.client, refreshToken, expectedSessionId: this.sessionId }
      }, true, false)
      await this.clearSession()
    })
  }

  async clearSession() {
    this.token = undefined
    this.sessionId = undefined
    this.expired = false
    await this.options.refreshStore?.clear()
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
    if (this.sessionId && !this.expired) {
      this.expired = true
      this.sessionListeners.forEach(listener => listener())
    }
    await this.options.refreshStore?.clear()
  }

  profile = () => this.send<Profile>('/profile')
  saveProfile = (displayName: string) => this.send<Profile>('/profile', { method: 'PUT', body: { displayName } })
  preferences = () => this.send<Preferences>('/settings')
  savePreferences = (input: Preferences) => this.send<Preferences>('/settings', { method: 'PUT', body: input })
  devices = () => this.send<Device[]>('/devices')
  revoke = (id?: string) => this.send<void>(id ? `/devices/${id}` : '/devices', { method: 'DELETE' })

  tasks = (query: TaskQuery = {}) => this.send<Page<Task>>(withQuery(query.view === 'inbox' ? '/inbox' : '/tasks', query))
  task = (id: string) => this.send<Task>(`/tasks/${id}`)
  saveTask = (input: TaskWrite, id?: string) =>
    this.send<Task>(id ? `/tasks/${id}` : '/tasks', { method: id ? 'PUT' : 'POST', body: input })
  deleteTask = (task: Task) => this.send<void>(`/tasks/${task.id}?version=${task.version}`, { method: 'DELETE' })
  changeTask = (task: Task, action: 'restore' | 'archive' | 'unarchive') =>
    this.send<Task>(`/tasks/${task.id}/${action}`, { method: 'POST', body: { version: task.version } })

  spaces = (archived = false, page = 1, pageSize = 30) =>
    this.send<Page<Space>>(withQuery('/spaces', { archived, page, pageSize }))
  space = (id: string) => this.send<Space>(`/spaces/${id}`)
  saveSpace = (input: SpaceWrite, id?: string) =>
    this.send<Space>(id ? `/spaces/${id}` : '/spaces', { method: id ? 'PUT' : 'POST', body: input })
  changeSpace = (space: Space, action: 'archive' | 'restore') =>
    this.send<Space>(`/spaces/${space.id}/${action}`, { method: 'POST', body: { version: space.version } })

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
    return session
  }

  private async send<T>(
    path: string, input: { method?: string; body?: unknown; journalToken?: string } = {}, auth = true, retry = true
  ): Promise<T> {
    const token = auth ? this.token : undefined
    const headers = new Headers({ Accept: 'application/json', 'X-LifeFlow-Client': this.options.client })
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (input.journalToken) headers.set('X-LifeFlow-Journal', input.journalToken)
    const multipart = typeof FormData !== 'undefined' && input.body instanceof FormData
    if (input.body !== undefined && !multipart) headers.set('Content-Type', 'application/json')

    const response = await this.fetcher(`${this.options.origin.replace(/\/$/, '')}/api/v1${path}`, {
      method: input.method ?? 'GET',
      headers,
      credentials: this.options.client === 'web' ? 'include' : 'omit',
      body: input.body === undefined ? undefined : multipart ? input.body as FormData : JSON.stringify(input.body)
    })
    if (response.status === 401 && auth && retry) {
      if (!this.token || this.token === token) await this.refresh()
      return this.send<T>(path, input, true, false)
    }
    if (response.status === 401 && auth) await this.expireSession()
    if (!response.ok) {
      const problem = await response.json().catch(() => null) as {
        code?: string; detail?: string; title?: string; errors?: Record<string, string[]>
      } | null
      const validation = Object.values(problem?.errors ?? {}).flat().join(' ')
      throw new ApiError(response.status, problem?.code, problem?.detail || validation || problem?.title)
    }
    if (response.status === 204 || response.status === 202) return undefined as T
    return await response.json() as T
  }
}

export function lockBrowserSession<T>(action: () => Promise<T>): Promise<T> {
  return globalThis.navigator?.locks ? navigator.locks.request('lifeflow-session', action) : action()
}

function withQuery(path: string, entries: object) {
  const values = new URLSearchParams()
  for (const [key, value] of Object.entries(entries)) {
    if (value !== undefined && value !== null && value !== '') values.set(key, String(value))
  }
  return values.size ? `${path}?${values}` : path
}

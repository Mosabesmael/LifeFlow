export interface OfflineTicket { owner: string; sessionId: string; until: number }
export interface OfflineResumeStore {
  get(): Promise<OfflineTicket | undefined>
  set(ticket: OfflineTicket): Promise<void>
  clear(sessionId?: string): Promise<void>
}
export const browserResumeKey = 'lifeflow-offline-session'

export function offlineResumeStore(storage: {
  get(): string | null | Promise<string | null>
  set(value: string): void | Promise<void>
  clear(): void | Promise<void>
}): OfflineResumeStore {
  const get = async () => {
    try {
      const ticket: unknown = JSON.parse(await storage.get() ?? 'null')
      if (ticket && typeof ticket === 'object' && 'owner' in ticket && 'sessionId' in ticket && 'until' in ticket &&
          typeof ticket.owner === 'string' && typeof ticket.sessionId === 'string' && Number.isFinite(ticket.until))
        return ticket as OfflineTicket
    } catch { /* Storage is optional for session authentication. */ }
  }
  return {
    get,
    async set(ticket) { await storage.set(JSON.stringify(ticket)) },
    async clear(sessionId) {
      if (!sessionId || (await get())?.sessionId === sessionId) await storage.clear()
    }
  }
}

export function browserResumeStore() {
  return offlineResumeStore({
    get: () => localStorage.getItem(browserResumeKey),
    set: value => localStorage.setItem(browserResumeKey, value),
    clear: () => localStorage.removeItem(browserResumeKey)
  })
}

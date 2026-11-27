import type { SyncResult } from './offline'

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code?: string, details?: string, public readonly result?: SyncResult) {
    super(details || `Request failed (${status})`)
    this.name = 'ApiError'
  }
}

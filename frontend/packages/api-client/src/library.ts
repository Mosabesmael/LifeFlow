import type { Page } from '@lifeflow/shared-types'
import type { ApiClient } from './index'

export type LibraryKind = 'note' | 'brainDump' | 'link' | 'file'
export type LibraryFormat = 'text' | 'markdown'
export type LibrarySection = 'notes' | 'brainDump' | 'resources'
export type LibraryState = 'active' | 'archived' | 'trash'
export type LibraryAction = 'pin' | 'unpin' | 'archive' | 'unarchive' | 'trash' | 'restore' | 'favorite' | 'unfavorite'
export type LibraryResourceType = 'pdf' | 'document' | 'image' | 'file' | 'website' | 'youTube' | 'gitHub' |
  'article' | 'book' | 'course' | 'customLink'
export type LibraryProgress = 'notStarted' | 'inProgress' | 'completed' | 'toReview'
export type LibraryTarget = 'inbox' | 'note'
export type LibrarySearchKind = 'task' | 'space' | 'project' | 'goal' | 'note' | 'brainDump' | 'resource'

export interface LibraryInput {
  kind: LibraryKind
  title?: string
  body?: string
  format?: LibraryFormat
  url?: string
  tags?: string
  spaceId?: string
  taskId?: string
  projectId?: string
  resourceType?: LibraryResourceType
  progress?: LibraryProgress
  version?: number
}

export interface LibraryEntry {
  id: string
  kind: LibraryKind
  title: string
  body: string | null
  format: LibraryFormat
  url: string | null
  tags: string | null
  spaceId: string | null
  taskId: string | null
  projectId: string | null
  resourceType: LibraryResourceType | null
  progress: LibraryProgress
  isPinned: boolean
  isFavorite: boolean
  fileName: string | null
  contentType: string | null
  fileSize: number | null
  archivedAt: string | null
  deletedAt: string | null
  createdAt: string
  updatedAt: string
  version: number
}

export interface LibraryFilters {
  section?: LibrarySection
  state?: LibraryState
  q?: string
  spaceId?: string
  projectId?: string
  resourceType?: LibraryResourceType
  progress?: LibraryProgress
  favorite?: boolean
  page?: number
  pageSize?: number
}

export interface LibrarySearchResult {
  id: string
  kind: LibrarySearchKind
  title: string
  updatedAt: string
}

type Conversion = { id: string; target: LibraryTarget }
type StorageUsage = { usedBytes: number; quotaBytes: number; maxUploadBytes: number }

export const linkTypes = ['website', 'youTube', 'gitHub', 'article', 'book', 'course', 'customLink'] as const
export const resourceTypes = ['pdf', 'document', 'image', 'file', ...linkTypes] as const
export const progressStates = ['notStarted', 'inProgress', 'completed', 'toReview'] as const
export const searchKinds = ['task', 'space', 'project', 'goal', 'note', 'brainDump', 'resource'] as const

export function conversionRequestId() {
  return globalThis.crypto?.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const value = Math.floor(Math.random() * 16)
    return (character === 'x' ? value : (value & 3) | 8).toString(16)
  })
}

export function toLibraryInput(entry: LibraryEntry): LibraryInput {
  return {
    kind: entry.kind,
    title: entry.title,
    body: entry.body ?? undefined,
    format: entry.format,
    url: entry.url ?? undefined,
    tags: entry.tags ?? undefined,
    spaceId: entry.spaceId ?? undefined,
    taskId: entry.taskId ?? undefined,
    projectId: entry.projectId ?? undefined,
    resourceType: entry.resourceType ?? undefined,
    progress: entry.progress,
    version: entry.version
  }
}

function query(path: `/${string}`, values: object): `/${string}` {
  const pairs = Object.entries(values).filter(([, value]) => value !== undefined && value !== '')
  if (!pairs.length) return path
  return `${path}?${pairs.map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`).join('&')}`
}

export function library(api: ApiClient) {
  return {
    list: (filter: LibraryFilters) => api.request<Page<LibraryEntry>>(query('/library', filter)),
    entry: (id: string) => api.request<LibraryEntry>(`/library/${id}`),
    save: (input: LibraryInput, id?: string) => api.request<LibraryEntry>(id ? `/library/${id}` : '/library', {
      method: id ? 'PUT' : 'POST', body: input
    }),
    state: ({ id, version }: LibraryEntry, action: LibraryAction) => api.request<LibraryEntry>(`/library/${id}/state`, {
      method: 'POST', body: { version, action }
    }),
    convert: ({ id, version }: LibraryEntry, target: LibraryTarget, requestId: string, selectedText?: string) =>
      api.request<Conversion>(`/library/${id}/convert`, { method: 'POST', body: { version, target, requestId, selectedText } }),
    upload: (form: FormData) => api.request<LibraryEntry>('/library/upload', { method: 'POST', body: form }),
    download: async (id: string, preview = false) => {
      const ticket = await api.request<{ path: string }>(query(`/library/${id}/download-ticket`, { preview }), { method: 'POST' })
      return api.absoluteUrl(ticket.path)
    },
    storage: () => api.request<StorageUsage>('/library/storage'),
    search: (q: string, kind?: LibrarySearchKind, page = 1) =>
      api.request<Page<LibrarySearchResult>>(query('/search', { q, kind, page }))
  }
}

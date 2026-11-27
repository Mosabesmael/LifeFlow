import type { Preferences, Space, SpaceWrite, Task, TaskQuery, TaskWrite } from '@lifeflow/shared-types'
import { ApiError } from './ApiError'
import { offlineTaskPage, paginate } from './offlineQueries'

export interface SyncOperation {
  operationId: string
  entityId: string
  kind: 'saveTask' | 'deleteTask' | 'restoreTask' | 'archiveTask' | 'unarchiveTask' |
    'saveSpace' | 'archiveSpace' | 'restoreSpace'
  task?: TaskWrite
  space?: SpaceWrite
  version?: number
  epoch?: string
}
export interface SyncResult { task?: Task | null; space?: Space | null; conflict?: boolean; epoch?: string }
export interface SyncChanges { cursor: string; reset: boolean; tasks: Task[]; spaces: Space[] }
type Push = (operation: SyncOperation) => Promise<SyncResult>
type Pull = (cursor?: string) => Promise<SyncChanges>
interface Draft {
  operation: SyncOperation
  preview: SyncResult
  problem?: { server?: SyncResult; status: number }
}
export interface OfflineState {
  cursor?: string
  epoch?: string
  preferences?: Preferences
  tasks: Task[]
  spaces: Space[]
  queue: Draft[]
}
export interface OfflineStore {
  read(owner: string): Promise<OfflineState | undefined>
  write(owner: string, state: OfflineState): Promise<void>
  remove(owner: string): Promise<void>
  lock?<T>(owner: string, action: () => Promise<T>): Promise<T>
  authorize?(owner: string): Promise<boolean>
}
interface SyncStatus {
  pending: number
  disconnected: boolean
  issue?: { draft: string; server?: string; canRetry: boolean }
}

export function isConnectionFailure(error: unknown) {
  return error instanceof TypeError || error instanceof Error && error.name === 'AbortError' ||
    error instanceof ApiError && (error.status >= 500 || error.status === 429)
}

export class OfflineWorkspace {
  private owner?: string
  private generation = 0
  private serial: Promise<unknown> = Promise.resolve()
  private readonly listeners = new Set<() => void>()
  status: SyncStatus = { pending: 0, disconnected: false }
  timeZone?: string

  constructor(private readonly local: OfflineStore, private readonly newId: () => string) {}

  activate(owner?: string) {
    if (owner === this.owner) return
    this.owner = owner
    this.generation++
    this.timeZone = undefined
    this.update()
  }

  get active() { return this.owner !== undefined }
  getStatus = () => this.status
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  close(erase = false) {
    const owner = this.owner
    this.activate()
    return this.ordered(async () => {
      if (!owner) return
      await this.withLock(owner, async () => {
        const state = erase ? undefined : await this.local.read(owner)
        if (state?.queue.length) await this.local.write(owner, { tasks: [], spaces: [], queue: state.queue, epoch: state.epoch })
        else await this.local.remove(owner)
      })
    })
  }

  resume() {
    return this.run(async state => {
      this.timeZone = state.preferences?.timeZone
      this.update(state, true)
    })
  }

  preferences = () => this.run(async state => state.preferences)

  remember(data: { tasks?: Task[]; spaces?: Space[]; preferences?: Preferences }) {
    return this.run(async (state, save) => {
      let changed = false
      for (const task of data.tasks ?? []) changed = replace(state.tasks, task) || changed
      for (const space of data.spaces ?? []) changed = replace(state.spaces, space) || changed
      if (data.preferences) {
        this.timeZone = data.preferences.timeZone
        if (JSON.stringify(state.preferences) !== JSON.stringify(data.preferences)) {
          state.preferences = data.preferences
          changed = true
        }
      }
      if (changed) await save(this.status.disconnected)
    })
  }

  tasks(query: TaskQuery) {
    return this.run(async state => offlineTaskPage(this.records(state, 'tasks'), query, this.timeZone))
  }
  task(id: string) { return this.run(async state => find(this.records(state, 'tasks'), id)) }

  spaces(archived: boolean, page: number, size: number) {
    return this.run(async state => paginate(this.records(state, 'spaces')
      .filter(space => Boolean(space.archivedAt) === archived)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)), page, size))
  }
  space(id: string) { return this.run(async state => find(this.records(state, 'spaces'), id)) }

  mutateTask(input: TaskWrite, id: string | undefined, push: Push): Promise<Task> {
    return this.queue('saveTask', id, push, (state, entityId) => {
      if (id && !(input.version && input.version > 0)) throw new ApiError(400, 'invalidInput')
      const previous = id ? this.records(state, 'tasks').find(item => item.id === id) : undefined
      const now = new Date().toISOString()
      const task: Task = {
        id: entityId, title: input.title.trim(), description: input.description?.trim() || null,
        spaceId: input.spaceId ?? null, parentTaskId: input.parentTaskId ?? null,
        projectId: input.projectId ?? null, goalId: input.goalId ?? null,
        status: input.status ?? 'todo', priority: input.priority ?? 'none',
        scheduledDate: input.scheduledDate ?? null, startAt: input.startAt ?? null, endAt: input.endAt ?? null,
        dueDate: input.dueDate ?? null, estimatedDuration: input.estimatedDuration ?? null,
        actualDuration: input.actualDuration ?? null, sortOrder: input.sortOrder ?? 0,
        version: (input.version ?? 0) + 1, createdAt: previous?.createdAt ?? now, updatedAt: now,
        archivedAt: previous?.archivedAt ?? null, deletedAt: previous?.deletedAt ?? null,
        completedAt: input.status === 'completed' ? previous?.completedAt ?? now : null
      }
      if (!task.title || task.title.length > 200) throw new ApiError(400, 'invalidInput')
      return [{ task }, { task: { ...input, version: id ? input.version : undefined } }]
    }).then(result => result.task!)
  }

  mutateSpace(input: SpaceWrite, id: string | undefined, push: Push): Promise<Space> {
    return this.queue('saveSpace', id, push, (state, entityId) => {
      if (id && !(input.version && input.version > 0)) throw new ApiError(400, 'invalidInput')
      const previous = id ? this.records(state, 'spaces').find(item => item.id === id) : undefined
      const space: Space = {
        id: entityId, name: input.name.trim(), icon: input.icon ?? 'folder', color: (input.color ?? '#174C43').toUpperCase(),
        parentId: input.parentId ?? null, sortOrder: input.sortOrder ?? 0, version: (input.version ?? 0) + 1,
        isBuiltIn: previous?.isBuiltIn ?? false, archivedAt: previous?.archivedAt ?? null
      }
      if (!space.name || space.name.length > 80) throw new ApiError(400, 'invalidInput')
      return [{ space }, { space: { ...input, version: id ? input.version : undefined } }]
    }).then(result => result.space!)
  }

  changeTask(task: Task, kind: 'deleteTask' | 'restoreTask' | 'archiveTask' | 'unarchiveTask', push: Push) {
    const property = kind === 'deleteTask' || kind === 'restoreTask' ? 'deletedAt' : 'archivedAt'
    const on = kind === 'deleteTask' || kind === 'archiveTask'
    return this.queue(kind, task.id, push, () => {
      const now = new Date().toISOString()
      const preview = Boolean(task[property]) === on ? task :
        { ...task, [property]: on ? now : null, version: task.version + 1, updatedAt: now }
      return [{ task: preview }, { version: task.version }]
    }).then(result => result.task!)
  }

  changeSpace(space: Space, kind: 'archiveSpace' | 'restoreSpace', push: Push) {
    const on = kind === 'archiveSpace'
    return this.queue(kind, space.id, push, () => {
      const preview = Boolean(space.archivedAt) === on ? space :
        { ...space, archivedAt: on ? new Date().toISOString() : null, version: space.version + 1 }
      return [{ space: preview }, { version: space.version }]
    }).then(result => result.space!)
  }

  sync(push: Push, pull: Pull) {
    return this.run(async (state, save, ensureCurrent) => {
      await this.flush(state, push, save, ensureCurrent)
      try {
        ensureCurrent()
        const changes = await pull(state.cursor)
        if (changes.reset) {
          state.tasks = []
          state.spaces = []
        }
        state.cursor = changes.cursor
        state.epoch = changes.cursor.split(':')[0].length === 32 ? toGuid(changes.cursor.split(':')[0]) : undefined
        for (const task of changes.tasks) replace(state.tasks, task)
        for (const space of changes.spaces) replace(state.spaces, space)
        await save(false)
        return changes.reset || changes.tasks.length > 0 || changes.spaces.length > 0
      } catch (error) {
        if (!isConnectionFailure(error)) throw error
        await save(true)
        return false
      }
    })
  }

  resolve(keepDraft: boolean) {
    return this.run(async (state, save) => {
      const draft = state.queue[0]
      if (!draft?.problem) return
      const current = this.latestCopy(state, draft)
      if (!keepDraft) state.queue.shift()
      else {
        const base = current?.task ?? current?.space
        if (!base) return
        const operation = draft.operation
        draft.operation = { ...operation, operationId: this.newId(), epoch: draft.problem.server?.epoch ?? state.epoch,
          ...(operation.task ? { task: { ...operation.task, version: base.version } } :
            operation.space ? { space: { ...operation.space, version: base.version } } : { version: base.version }) }
        const preview = draft.preview.task ?? draft.preview.space
        if (preview) preview.version = base.version + 1
        delete draft.problem
      }
      for (const next of state.queue.slice(keepDraft ? 1 : 0)) {
        if (next.operation.entityId === draft.operation.entityId)
          next.problem = { status: 409 }
      }
      await save(this.status.disconnected)
    })
  }

  private queue(kind: SyncOperation['kind'], id: string | undefined, push: Push,
    create: (state: OfflineState, id: string) => [SyncResult, Partial<SyncOperation>]) {
    return this.run(async (state, save, ensureCurrent) => {
      const entityId = id ?? this.newId()
      const [preview, input] = create(state, entityId)
      const operation = { ...input, kind, entityId, operationId: this.newId(), epoch: state.epoch }
      state.queue.push({ operation, preview })
      await save(this.status.disconnected)
      const result = await this.flush(state, push, save, ensureCurrent, operation.operationId)
      return result ?? preview
    })
  }

  private async flush(state: OfflineState, push: Push, save: Save, ensureCurrent: () => void, target?: string) {
    let accepted: SyncResult | undefined
    while (state.queue.length) {
      const draft = state.queue[0]
      if (draft.problem) break
      ensureCurrent()
      let result: SyncResult
      try { result = await push(draft.operation) }
      catch (error) {
        if (isConnectionFailure(error) || error instanceof ApiError && error.status === 409 && !error.result?.conflict) {
          await save(true)
          break
        }
        if (!(error instanceof ApiError) || ![400, 404, 409, 422].includes(error.status)) throw error
        draft.problem = { status: error.status, server: error.result?.conflict ? error.result : undefined }
        this.apply(state, draft.problem.server)
        await save(false)
        if (draft.operation.operationId === target) throw error
        break
      }
      this.apply(state, result)
      state.queue.shift()
      await save(false)
      if (draft.operation.operationId === target) accepted = result
    }
    return accepted
  }

  private apply(state: OfflineState, result?: SyncResult) {
    if (result?.task) replace(state.tasks, result.task)
    if (result?.space) replace(state.spaces, result.space)
  }

  private records(state: OfflineState, kind: 'tasks'): Task[]
  private records(state: OfflineState, kind: 'spaces'): Space[]
  private records(state: OfflineState, kind: 'tasks' | 'spaces') {
    const drafts = state.queue.map(item => item.preview)
    if (kind === 'tasks') {
      const result = [...state.tasks]
      for (const { task } of drafts) if (task) replace(result, task, true)
      return result
    }
    const result = [...state.spaces]
    for (const { space } of drafts) if (space) replace(result, space, true)
    return result
  }

  private update(state?: OfflineState, disconnected = false) {
    const draft = state?.queue[0]
    const conflict = draft && state ? this.latestCopy(state, draft) : undefined
    const issue = draft?.problem ? {
      draft: draft.preview.task?.title ?? draft.preview.space?.name ?? '',
      server: conflict?.task?.title ?? conflict?.space?.name,
      canRetry: Boolean(conflict?.task || conflict?.space)
    } : undefined
    this.status = { pending: state?.queue.length ?? 0, disconnected, issue }
    this.listeners.forEach(listener => listener())
  }

  private latestCopy(state: OfflineState, draft: Draft): SyncResult | undefined {
    if (draft.problem?.status !== 409) return undefined
    const returned = draft.problem.server
    if (returned?.epoch && returned.epoch !== state.epoch) return returned
    const id = draft.operation.entityId
    const task = draft.preview.task && state.tasks.find(item => item.id === id)
    const space = draft.preview.space && state.spaces.find(item => item.id === id)
    return { task, space }
  }

  private run<T>(action: (state: OfflineState, save: Save, ensureCurrent: () => void) => Promise<T>): Promise<T> {
    const owner = this.owner
    const generation = this.generation
    const ensureCurrent = () => {
      if (!owner || generation !== this.generation) throw new ApiError(401)
    }
    return this.ordered(async () => {
      ensureCurrent()
      return this.withLock(owner!, async () => {
        ensureCurrent()
        if (this.local.authorize && !await this.local.authorize(owner!)) throw new ApiError(401)
        const state = await this.local.read(owner!) ?? { tasks: [], spaces: [], queue: [] }
        ensureCurrent()
        const result = await action(state, async disconnected => {
          ensureCurrent()
          await this.local.write(owner!, state)
          ensureCurrent()
          this.update(state, disconnected)
        }, ensureCurrent)
        ensureCurrent()
        return result
      })
    })
  }

  private withLock<T>(owner: string, action: () => Promise<T>) {
    return this.local.lock ? this.local.lock(owner, action) : action()
  }

  private ordered<T>(action: () => Promise<T>) {
    const work = this.serial.then(action)
    this.serial = work.catch(() => undefined)
    return work
  }
}

function toGuid(value: string) {
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`
}

type Save = (disconnected: boolean) => Promise<void>

function replace<T extends { id: string; version: number }>(records: T[], value: T, optimistic = false) {
  const index = records.findIndex(item => item.id === value.id)
  if (index === -1) records.push(value)
  else if (optimistic || records[index].version < value.version) records[index] = value
  else return false
  return true
}

function find<T extends { id: string }>(records: T[], id: string) {
  const record = records.find(item => item.id === id)
  if (!record) throw new ApiError(404, 'notFound')
  return record
}


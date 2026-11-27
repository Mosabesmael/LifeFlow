import { describe, expect, it } from 'vitest'
import { ApiClient, ApiError } from '@lifeflow/api-client'
import { OfflineWorkspace, type OfflineState, type SyncOperation } from '@lifeflow/api-client/offline'
import { offlineResumeStore } from '@lifeflow/api-client/resume-store'

function device() {
  const states = new Map<string, OfflineState>()
  let sequence = 0
  const workspace = () => new OfflineWorkspace({
    async read(owner) { return structuredClone(states.get(owner)) },
    async write(owner, state) { states.set(owner, structuredClone(state)) },
    async remove(owner) { states.delete(owner) }
  }, () => String(++sequence))
  return { workspace }
}

describe('offline workspace', () => {
  it('keeps records read online available for offline edits before the first sync', async () => {
    const { workspace } = device()
    const online = workspace()
    online.activate('owner')
    const stored = await online.mutateTask({ title: 'Existing task' }, undefined, async () => {
      throw new TypeError('Offline')
    })
    const otherDevice = device().workspace()
    otherDevice.activate('owner')
    await otherDevice.remember({ tasks: [stored] })
    const changed = await otherDevice.mutateTask({ title: 'Edited offline', version: 1 }, stored.id, async () => {
      throw new TypeError('Offline')
    })
    expect(changed.createdAt).toBe(stored.createdAt)
    expect((await otherDevice.task(stored.id)).title).toBe('Edited offline')
  })

  it('persists an optimistic task and retries the same operation after restarting', async () => {
    const local = device()
    const offline = local.workspace()
    offline.activate('owner')
    const unavailable = async () => { throw new TypeError('Offline') }
    const task = await offline.mutateTask({ title: 'From the train', scheduledDate: '2026-11-26' }, undefined, unavailable)
    expect((await offline.tasks({ view: 'inbox' })).items.map(item => item.title)).toEqual(['From the train'])
    const restarted = local.workspace()
    restarted.activate('owner')
    const sent: SyncOperation[] = []
    await restarted.sync(async operation => {
      sent.push(operation)
      return { task: { ...task, title: 'Saved on server' } }
    }, async () => ({ cursor: '2', tasks: [], spaces: [], reset: false }))
    expect(sent.map(item => [item.operationId, item.entityId])).toEqual([['2', '1']])
    expect((await restarted.tasks({ view: 'inbox' })).items[0]?.title).toBe('Saved on server')
    expect(restarted.status.pending).toBe(0)
    restarted.activate('someone else')
    expect((await restarted.tasks({ view: 'inbox' })).total).toBe(0)
  })

  it('keeps a stale draft until the user accepts the server copy', async () => {
    const { workspace } = device()
    const offline = workspace()
    offline.activate('owner')
    const seed = await offline.mutateTask({ title: 'First' }, undefined, async () => {
      throw new TypeError('Offline')
    })
    await offline.sync(async () => ({ task: seed }), async () => ({
      cursor: '1', reset: false, tasks: [], spaces: []
    }))
    const current = { ...seed, version: 2, title: 'On another device' }
    await expect(offline.mutateTask({ title: 'Draft', version: 1 }, seed.id, async () => {
      throw new ApiError(409, 'conflict', undefined, { conflict: true, task: current })
    })).rejects.toThrow()
    expect(offline.status.issue?.draft).toBe('Draft')
    expect(offline.status.issue?.server).toBe('On another device')
    await offline.resolve(false)
    expect((await offline.tasks({})).items[0]?.title).toBe('On another device')
  })

  it('requires review of later edits based on a discarded optimistic version', async () => {
    const { workspace } = device()
    const offline = workspace()
    offline.activate('owner')
    const unavailable = async () => { throw new TypeError('Offline') }
    const seed = await offline.mutateTask({ title: 'First' }, undefined, unavailable)
    await offline.sync(async () => ({ task: seed }), async () => ({ cursor: '1', reset: false, tasks: [], spaces: [] }))
    const first = await offline.mutateTask({ title: 'First draft', version: 1 }, seed.id, unavailable)
    await offline.mutateTask({ title: 'Later draft', description: first.title, version: 2 }, seed.id, unavailable)
    const remote = { ...seed, title: 'Server edit', version: 2 }
    const pull = async () => ({ cursor: '2', reset: false, tasks: [remote], spaces: [] })
    await offline.sync(async () => { throw new ApiError(409, 'conflict', undefined, { task: remote, conflict: true }) }, pull)
    await offline.resolve(false)
    let pushed = 0
    await offline.sync(async () => { pushed++; return { task: remote } }, pull)
    expect(pushed).toBe(0)
    expect(offline.status.issue?.draft).toBe('Later draft')
    expect(offline.status.issue?.server).toBe('Server edit')
  })

  it('restores offline after restarting and parks queued work when the session ends', async () => {
    const { workspace } = device()
    let ticket: string | null = null
    const resumeStore = offlineResumeStore({
      get: () => ticket,
      set: value => { ticket = value },
      clear: () => { ticket = null }
    })
    const offline = workspace()
    const client = new ApiClient({
      origin: 'https://example.com', client: 'web', offline, resumeStore,
      fetcher: async () => Response.json({
        sessionId: 'device', userId: 'owner', accessToken: 'token', sessionExpiresAt: new Date(Date.now() + 60_000).toISOString()
      })
    })
    await client.login('a@example.com', 'password', 'test')
    await offline.mutateTask({ title: 'Saved locally' }, undefined, async () => { throw new TypeError('Offline') })

    const next = new ApiClient({ origin: 'https://example.com', client: 'web', offline: workspace(), resumeStore })
    expect(await next.resumeOffline()).toBe(true)
    expect((await next.tasks()).items.map(task => task.title)).toEqual(['Saved locally'])
    await next.clearSession()
    expect(await next.resumeOffline()).toBe(false)
    offline.activate('owner')
    expect((await offline.tasks({})).items.map(task => task.title)).toEqual(['Saved locally'])
  })
})

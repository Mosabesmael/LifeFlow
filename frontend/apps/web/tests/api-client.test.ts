import { describe, expect, it } from 'vitest'
import { ApiClient } from '@lifeflow/api-client'

describe('shared API client', () => {
  it('keeps browser refresh credentials in cookies and shares a pending rotation', async () => {
    const requests: Request[] = []
    const transport: typeof fetch = async (info, init) => {
      const request = new Request(info, init)
      requests.push(request)
      return Response.json({ accessToken: 'web-access', sessionId: 'browser', accessExpiresAt: '2026-11-26' })
    }
    const client = new ApiClient({ origin: 'http://localhost:5080', client: 'web', fetcher: transport })
    await Promise.all([client.refresh(), client.refresh()])

    expect(requests).toHaveLength(1)
    expect(requests[0].credentials).toBe('include')
    expect(requests[0].headers.get('X-LifeFlow-Client')).toBe('web')
    expect(await requests[0].json()).toEqual({ client: 'web' })
  })

  it('rotates the native credential via the secure storage boundary after access expires', async () => {
    let refresh = 'native-old'
    const tokenHeaders: (string | null)[] = []
    const transport: typeof fetch = async (info, init) => {
      const request = new Request(info, init)
      if (request.url.endsWith('/refresh')) {
        expect(request.credentials).toBe('omit')
        expect(await request.json()).toEqual({ client: 'mobile', refreshToken: 'native-old' })
        return Response.json({ accessToken: 'native-access', refreshToken: 'native-new', sessionId: 'device' })
      }
      tokenHeaders.push(request.headers.get('Authorization'))
      return tokenHeaders.length === 1
        ? new Response(null, { status: 401 }) : Response.json({ displayName: 'LifeFlow user' })
    }
    const client = new ApiClient({
      origin: 'http://localhost:5080', client: 'mobile', fetcher: transport,
      refreshStore: { get: async () => refresh, set: async token => { refresh = token }, clear: async () => { refresh = '' } }
    })
    expect(await client.profile()).toEqual({ displayName: 'LifeFlow user' })
    expect(refresh).toBe('native-new')
    expect(tokenHeaders).toEqual([null, 'Bearer native-access'])
  })

  it('ends a stale tab session when another account supplies its browser cookie', async () => {
    let refreshBody: unknown
    let writeCount = 0
    let expired = false
    const transport: typeof fetch = async (info, init) => {
      const request = new Request(info, init)
      if (request.url.endsWith('/login')) {
        return Response.json({ accessToken: 'first-token', sessionId: 'first-session' })
      }
      if (request.url.endsWith('/refresh')) {
        refreshBody = await request.json()
        return Response.json({ accessToken: 'other-token', sessionId: 'other-session' })
      }
      writeCount++
      return new Response(null, { status: writeCount === 1 ? 401 : 201 })
    }
    const client = new ApiClient({ origin: 'http://localhost:5080', client: 'web', fetcher: transport })
    client.onSessionExpired(() => { expired = true })
    await client.login('first@example.com', 'Example password', 'Browser')
    await expect(client.saveTask({ title: 'Account A task' })).rejects.toMatchObject({ status: 401 })

    expect(refreshBody).toEqual({ client: 'web', expectedSessionId: 'first-session' })
    expect(writeCount).toBe(1)
    expect(expired).toBe(true)
  })
})

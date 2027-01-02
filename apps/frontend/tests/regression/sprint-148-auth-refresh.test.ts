/** Keep axios/client/interceptors real; replace only the HTTP transport. */
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { waitFor } from '@testing-library/react'
import * as client from '../../src/lib/api'
import * as session from '../../src/lib/session'
type Call = { config: InternalAxiosRequestConfig; resolve: (value: any) => void; reject: (reason: any) => void }
const calls: Call[] = []
const adapter = axios.defaults.adapter
const clientAdapters: Array<{ value: any; original: any }> = []
const A = { id: 'account-a', name: 'Account A', email: 'a@example.com', communities: [] }
const B = { ...A, id: 'account-b', email: 'b@example.com' }
const jwt = (id: string, communities: any[] = [], sessionMode?: string) => `e30.${btoa(JSON.stringify({ userId: id, communities, sessionMode }))}.sig`
const refresh = (options?: { afterPending: boolean }) => {
  const fn = (client as any).refreshAuthSession
  expect(typeof fn).toBe('function') // Behavioral entry-point red, never an unresolved import.
  return fn(options) as Promise<any>
}
function reply(call: Call, status: number, data: any) {
  const response = { status, statusText: String(status), data, headers: {}, config: call.config }
  if (status < 400) call.resolve(response)
  else call.reject(new AxiosError('HTTP failure', 'ERR_BAD_RESPONSE', call.config, undefined, response))
}
beforeAll(() => {
  const transport = (config: InternalAxiosRequestConfig) => new Promise<any>((resolve, reject) => { calls.push({ config, resolve, reject }) })
  axios.defaults.adapter = transport
  for (const value of Object.values(client) as any[]) {
    if (value?.defaults && value?.interceptors) {
      clientAdapters.push({ value, original: value.defaults.adapter }); value.defaults.adapter = transport
    }
  }
})
beforeEach(() => { calls.length = 0; history.replaceState({}, '', '/'); localStorage.clear(); session.setAuthSession({ token: jwt(A.id), refreshToken: 'refresh-a', user: A }) })
afterAll(() => { axios.defaults.adapter = adapter; for (const { value, original } of clientAdapters) value.defaults.adapter = original })

it('rotates both tokens and derives community display state without a user object in the response', async () => {
  const pending = refresh()
  await waitFor(() => expect(calls).toHaveLength(1))
  expect(calls[0].config.url).toMatch(/\/auth\/refresh$/)
  expect(JSON.parse(String(calls[0].config.data))).toEqual({ refreshToken: 'refresh-a' })
  const communities = [{ id: 'community-1', name: 'Neighbours', role: 'member' }]
  reply(calls[0], 200, { success: true, data: { token: jwt(A.id, communities), refreshToken: 'refresh-rotated' } })
  await pending
  expect(localStorage.getItem('refreshToken')).toBe('refresh-rotated')
  expect(JSON.parse(localStorage.getItem('user')!)).toEqual({ ...A, communities })
})
it('coalesces concurrent explicit refresh into one rotation', async () => {
  const first = refresh(); const second = refresh()
  await waitFor(() => expect(calls).toHaveLength(1))
  reply(calls[0], 200, { success: true, data: { token: jwt(A.id), refreshToken: 'r2' } })
  await Promise.all([first, second]); expect(calls).toHaveLength(1)
})
it('shares a pending rotation between explicit and automatic 401 recovery', async () => {
  const original = client.api.get('/ordinary-request')
  await waitFor(() => expect(calls).toHaveLength(1))
  const explicit = refresh()
  await waitFor(() => expect(calls).toHaveLength(2))
  reply(calls[0], 401, { success: false, error: 'UNAUTHORIZED' })
  await Promise.resolve(); expect(calls).toHaveLength(2)
  reply(calls[1], 200, { success: true, data: { token: jwt(A.id), refreshToken: 'r2' } })
  await explicit
  await waitFor(() => expect(calls).toHaveLength(3))
  reply(calls[2], 200, { success: true, data: { marker: 'unwrapped' } })
  expect((await original).data).toEqual({ marker: 'unwrapped' })
})
it('settles every explicit waiter on failure without recursively refreshing', async () => {
  const first = refresh().catch(error => error); const second = refresh().catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1))
  reply(calls[0], 401, { success: false, error: 'UNAUTHORIZED' })
  const errors = await Promise.all([first, second])
  expect(errors.every(error => error instanceof Error)).toBe(true); expect(calls).toHaveLength(1)
})
it('rejects a mismatched returned principal before any token/user mutation', async () => {
  const before = { ...localStorage }; const pending = refresh().catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1))
  reply(calls[0], 200, { success: true, data: { token: jwt(B.id), refreshToken: 'wrong-account' } })
  expect(await pending).toBeInstanceOf(Error); expect({ ...localStorage }).toEqual(before)
})
it('discards a refresh response after the selected account changes', async () => {
  const pending = refresh().catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1))
  session.setAuthSession({ token: jwt(B.id), refreshToken: 'refresh-b', user: B })
  reply(calls[0], 200, { success: true, data: { token: jwt(A.id), refreshToken: 'stale-a' } })
  expect(await pending).toBeInstanceOf(Error)
  expect(localStorage.getItem('token')).toBe(jwt(B.id)); expect(localStorage.getItem('refreshToken')).toBe('refresh-b')
})
it('rejects A delayed 401 after switching to B, without B refresh/replay/logout', async () => {
  const original = client.api.post('/ordinary-action', { action: 'belongs-to-A' }).catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1))
  session.setAuthSession({ token: jwt(B.id), refreshToken: 'refresh-b', user: B })
  reply(calls[0], 401, { success: false, error: 'UNAUTHORIZED' })
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
  expect(calls).toHaveLength(1)
  expect(await original).toBeInstanceOf(Error)
  expect(localStorage.getItem('refreshToken')).toBe('refresh-b')
})
it('changes login generation on account selection, preserves it on membership refresh, clears on logout', () => {
  const get = (session as any).getAuthSessionGeneration
  expect(typeof get).toBe('function')
  const first = get(); expect(typeof first).toBe('string')
  session.persistMembershipToken(jwt(A.id, [{ id: 'community-1' }]))
  expect(get()).toBe(first)
  session.setAuthSession({ token: jwt(B.id), refreshToken: 'refresh-b', user: B }); expect(get()).not.toBe(first)
  session.clearAuthSession(); expect(get()).toBeNull()
})
it('does not strand a demo visitor by refreshing or redirecting an expired demo read', async () => {
  history.replaceState({}, '', '/invite/KARMYQ-S148-2026-Z9QX')
  const demoToken = jwt(A.id, [], 'demo_read_only')
  session.setAuthSession({ token: demoToken, user: A })
  const original = client.api.get('/ordinary-demo-read').catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1))
  reply(calls[0], 401, { success: false, error: 'UNAUTHORIZED' })
  expect(await original).toBeInstanceOf(Error)
  expect(calls).toHaveLength(1); expect(localStorage.getItem('token')).toBe(demoToken)
})
it.each(['/demo', '/dashboard'])('clears an expired demo session on an ordinary 401 at %s without refreshing', async pathname => {
  history.replaceState({}, '', pathname)
  const demoToken = `e30.${btoa(JSON.stringify({ userId: A.id, communities: [], sessionMode: 'demo_read_only', exp: 1 }))}.sig`
  session.setAuthSession({ token: demoToken, user: A }); localStorage.setItem('demoContext', '{"demo":true}')
  const diagnostic = jest.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const original = client.api.get('/ordinary-demo-read').catch(error => error)
    await waitFor(() => expect(calls).toHaveLength(1))
    reply(calls[0], 401, { error: 'UNAUTHORIZED' }); expect(await original).toBeInstanceOf(Error)
    expect(calls).toHaveLength(1)
    expect(localStorage.getItem('token')).toBeNull(); expect(localStorage.getItem('user')).toBeNull()
    expect(localStorage.getItem('demoContext')).toBeNull(); expect(session.getAuthSessionGeneration()).toBeNull()
  } finally { diagnostic.mockRestore() }
})
it('does not clear a new real account when an old demo request returns 401', async () => {
  session.setAuthSession({ token: jwt(A.id, [], 'demo_read_only'), user: A })
  const original = client.api.get('/ordinary-demo-read').catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1))
  session.setAuthSession({ token: jwt(B.id), refreshToken: 'refresh-b', user: B })
  reply(calls[0], 401, { error: 'UNAUTHORIZED' }); expect(await original).toBeInstanceOf(Error)
  expect(calls).toHaveLength(1); expect(localStorage.getItem('token')).toBe(jwt(B.id))
  expect(localStorage.getItem('refreshToken')).toBe('refresh-b')
})
it('keeps the refreshed session when replay fails with an ordinary server error', async () => {
  const original = client.api.get('/ordinary-request').catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1)); reply(calls[0], 401, { error: 'UNAUTHORIZED' })
  await waitFor(() => expect(calls).toHaveLength(2))
  reply(calls[1], 200, { token: jwt(A.id), refreshToken: 'rotated' })
  await waitFor(() => expect(calls).toHaveLength(3)); reply(calls[2], 500, { error: 'INTERNAL_ERROR' })
  expect((await original).response.status).toBe(500)
  expect(localStorage.getItem('refreshToken')).toBe('rotated')
})
it('does not clear B when A automatic refresh fails after account switch', async () => {
  const original = client.api.get('/ordinary-request').catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1)); reply(calls[0], 401, { error: 'UNAUTHORIZED' })
  await waitFor(() => expect(calls).toHaveLength(2))
  session.setAuthSession({ token: jwt(B.id), refreshToken: 'refresh-b', user: B })
  reply(calls[1], 401, { error: 'UNAUTHORIZED' }); expect(await original).toBeInstanceOf(Error)
  expect(localStorage.getItem('refreshToken')).toBe('refresh-b'); expect(calls).toHaveLength(2)
})
it('rejects the old generation even when the same account signs in again', async () => {
  const original = client.api.post('/ordinary-action').catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1))
  session.setAuthSession({ token: jwt(A.id), refreshToken: 'new-login', user: A })
  reply(calls[0], 401, { error: 'UNAUTHORIZED' }); expect(await original).toBeInstanceOf(Error)
  expect(calls).toHaveLength(1); expect(localStorage.getItem('refreshToken')).toBe('new-login')
})
it.each([{}, { token: 'invalid', refreshToken: 'r2' }, { token: jwt(A.id), refreshToken: '' }])(
  'rejects malformed refresh payload before mutation: %j', async data => {
    const before = { ...localStorage }; const pending = refresh().catch(error => error)
    await waitFor(() => expect(calls).toHaveLength(1)); reply(calls[0], 200, data)
    expect(await pending).toBeInstanceOf(Error); expect({ ...localStorage }).toEqual(before)
  })
it.each([
  ['provider', client.api, '/providers/me'],
  ['membership read', client.communityApi, '/communities/my/communities'],
])('preserves invitation recovery when a %s 401 shares a failed explicit refresh', async (_name, http, url) => {
  history.replaceState({}, '', '/invite/KARMYQ-S148-2026-Z9QX')
  const original = (http as typeof client.api).get(url as string).catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(1))
  const explicit = refresh().catch(error => error)
  await waitFor(() => expect(calls).toHaveLength(2))
  reply(calls[0], 401, { error: 'UNAUTHORIZED' })
  await Promise.resolve(); reply(calls[1], 401, { error: 'UNAUTHORIZED' })
  expect(await explicit).toBeInstanceOf(Error); expect(await original).toBeInstanceOf(Error)
  expect(calls).toHaveLength(2)
  expect(localStorage.getItem('refreshToken')).toBe('refresh-a')
  expect(window.location.pathname).toBe('/invite/KARMYQ-S148-2026-Z9QX')
})
it('retains default logout after an automatic refresh failure outside invitation routes', async () => {
  const diagnostic = jest.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const original = client.api.get('/ordinary-request').catch(error => error)
    await waitFor(() => expect(calls).toHaveLength(1)); reply(calls[0], 401, { error: 'UNAUTHORIZED' })
    await waitFor(() => expect(calls).toHaveLength(2)); reply(calls[1], 401, { error: 'UNAUTHORIZED' })
    expect(await original).toBeInstanceOf(Error)
    expect(localStorage.getItem('token')).toBeNull(); expect(localStorage.getItem('refreshToken')).toBeNull()
    expect(calls).toHaveLength(2)
  } finally { diagnostic.mockRestore() }
})
it('starts a post-admission rotation after an older shared refresh finishes', async () => {
  const older = refresh()
  await waitFor(() => expect(calls).toHaveLength(1))
  let finished = false
  const afterAdmission = refresh({ afterPending: true }).then(value => { finished = true; return value })
  reply(calls[0], 200, { token: jwt(A.id), refreshToken: 'rotated-before-admission' })
  await older
  await waitFor(() => expect(calls).toHaveLength(2))
  expect(finished).toBe(false)
  expect(JSON.parse(String(calls[1].config.data))).toEqual({ refreshToken: 'rotated-before-admission' })
  const communities = [{ id: 'new-community', name: 'New community', role: 'member' }]
  reply(calls[1], 200, { token: jwt(A.id, communities), refreshToken: 'rotated-after-admission' })
  expect((await afterAdmission).communities).toEqual(communities)
})

// Sprint 164: the server lets a refresh token be used once, so two tabs that wake up together must not both send it.
it('takes turns with the other tabs, and uses the token that the tab before it stored', async () => {
  let letGo: () => void = () => undefined
  const request = jest.fn((_name: string, work: () => Promise<unknown>) => new Promise<void>((resolve) => { letGo = resolve }).then(work))
  Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true })
  try {
    const pending = refresh()
    expect(request).toHaveBeenCalledWith('karmyq_refresh', expect.any(Function))
    await Promise.resolve()
    expect(calls).toHaveLength(0)
    localStorage.setItem('refreshToken', 'from-the-other-tab')
    localStorage.setItem('token', jwt(A.id))
    letGo()
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(JSON.parse(String(calls[0].config.data))).toEqual({ refreshToken: 'from-the-other-tab' })
    reply(calls[0], 200, { success: true, data: { token: jwt(A.id), refreshToken: 'r3' } })
    await pending
    expect(localStorage.getItem('refreshToken')).toBe('r3')
  } finally {
    delete (navigator as any).locks
  }
})

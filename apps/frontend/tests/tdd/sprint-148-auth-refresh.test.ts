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
const jwt = (id: string, communities: any[] = []) => `e30.${btoa(JSON.stringify({ userId: id, communities }))}.sig`
const refresh = () => {
  const fn = (client as any).refreshAuthSession
  expect(typeof fn).toBe('function') // Behavioral entry-point red, never an unresolved import.
  return fn() as Promise<any>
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
beforeEach(() => { calls.length = 0; localStorage.clear(); session.setAuthSession({ token: jwt(A.id), refreshToken: 'refresh-a', user: A }) })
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

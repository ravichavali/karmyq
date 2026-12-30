/**
 * Sprint 162 (Codex round 1, finding 2): a membership token lists every community its account was in when it was
 * made, so the token that is kept must be the newest one and must belong to the sign-in that asked for it.
 *
 * Before: a join of A and a join of B in flight together could answer in the other order, and the list without B was
 * written over the list with it. A token was also kept after signing out and in again as the same person.
 */
import fs from 'fs'
import path from 'path'
import axios from 'axios'
import { changeMembership, clearAuthSession, setAuthSession } from '@/lib/session'
import { refreshAuthSession } from '@/lib/api'

const token = (...communities: string[]) => {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'none' })}.${part({ userId: 'ada', communities: communities.map((id) => ({ id, name: id, role: 'member' })) })}.x`
}
const signIn = (id = 'ada') => setAuthSession({ token: token('home'), refreshToken: 'refresh-1', user: { id, communities: [] } })
const stored = () => localStorage.getItem('token')
const storedCommunities = () => JSON.parse(localStorage.getItem('user')!).communities.map((c: { id: string }) => c.id)
function deferred<T = any>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const settle = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve() }

beforeEach(() => { localStorage.clear(); signIn() })
afterEach(() => { jest.restoreAllMocks(); delete (navigator as any).locks })

it('sends one membership change at a time, so the newest list is the one kept', async () => {
  const first = deferred()
  const join = jest.fn((id: string) => (id === 'a' ? first.promise : Promise.resolve({ data: { token: token('a', 'b', 'home') } })))
  const a = changeMembership('ada', () => join('a'))
  const b = changeMembership('ada', () => join('b'))
  await settle()
  expect(join.mock.calls).toEqual([['a']]) // b waits for a's answer
  first.resolve({ data: { token: token('a', 'home') } })
  await Promise.all([a, b])
  expect(stored()).toBe(token('a', 'b', 'home'))
  expect(storedCommunities()).toEqual(['a', 'b', 'home'])
})

it('sends the next change after one that failed, and passes the failure on', async () => {
  const failing = changeMembership('ada', () => Promise.reject(new Error('Community is full')))
  const next = changeMembership('ada', () => Promise.resolve({ data: { token: token('b') } }))
  await expect(failing).rejects.toThrow('Community is full')
  await next
  expect(stored()).toBe(token('b'))
})

it('takes turns with the other tabs where the browser has locks', async () => {
  const request = jest.fn((_name: string, work: () => Promise<unknown>) => work())
  Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true })
  await changeMembership('ada', () => Promise.resolve({ data: { token: token('b') } }))
  expect(request).toHaveBeenCalledWith('karmyq_membership', expect.any(Function))
  expect(stored()).toBe(token('b'))
})

it.each([
  ['signing out', () => clearAuthSession(), null],
  ['signing out and in again as the same person', () => { clearAuthSession(); signIn() }, token('home')],
  ['signing in as someone else', () => signIn('ben'), token('home')],
])('keeps no token, and sends no waiting change, after %s', async (_what, change, expected) => {
  const first = deferred()
  const waiting = jest.fn(() => Promise.resolve({ data: { token: token('b') } }))
  const a = changeMembership('ada', () => first.promise)
  const b = changeMembership('ada', waiting)
  await settle()
  change()
  first.resolve({ data: { token: token('a') } })
  await expect(a).resolves.toEqual({ current: false }) // made, but not for this sign-in
  await expect(b).resolves.toEqual({ current: false, failure: expect.objectContaining({ message: expect.stringMatching(/sign-in changed/) }) })
  expect(waiting).not.toHaveBeenCalled()
  expect(stored()).toBe(expected)
})

it('keeps no token when the guided demo opened over the sign-in', async () => {
  const first = deferred()
  const a = changeMembership('ada', () => first.promise)
  await settle()
  localStorage.setItem('token', 'demo-token')
  localStorage.setItem('demoContext', '{}')
  first.resolve({ data: { token: token('a') } })
  await a
  expect(stored()).toBe('demo-token')
})

it('keeps no token for a change that did not ask to', async () => {
  await changeMembership('ada', () => Promise.resolve({ data: { token: token('b') } }), { keepToken: false })
  expect(stored()).toBe(token('home'))
})

it('does not put an older list back when a session refresh was on its way during a join', async () => {
  const refresh = deferred()
  const post = jest.spyOn(axios, 'post')
    .mockReturnValueOnce(refresh.promise)
    .mockResolvedValueOnce({ data: { token: token('b', 'home'), refreshToken: 'refresh-3' } })
  const refreshed = refreshAuthSession()
  await changeMembership('ada', () => Promise.resolve({ data: { token: token('b') } }))
  refresh.resolve({ data: { token: token('home'), refreshToken: 'refresh-2' } })
  await expect(refreshed).resolves.toMatchObject({ token: token('b', 'home') })
  expect(post.mock.calls.map(([, body]) => body)).toEqual([{ refreshToken: 'refresh-1' }, { refreshToken: 'refresh-2' }])
  expect([stored(), localStorage.getItem('refreshToken')]).toEqual([token('b', 'home'), 'refresh-3'])
})

it('says that a failure came to another sign-in, instead of rejecting there', async () => {
  const first = deferred()
  const a = changeMembership('ada', () => first.promise)
  await settle()
  signIn()
  const failure = new Error('Community is full')
  first.reject(failure)
  await expect(a).resolves.toEqual({ current: false, failure })
})

it('is not sent for an account that is no longer the one signed in', async () => {
  signIn('ben')
  const send = jest.fn()
  await expect(changeMembership('ada', send)).resolves.toMatchObject({ current: false, failure: expect.any(Error) })
  expect(send).not.toHaveBeenCalled()
})

// Read in Node, not with grep, whose quoting and path separators differ on Windows (Codex round 2, finding 1).
describe('the one way a page keeps a membership token', () => {
  const TOKEN_WRITE = /persistMembershipToken\s*\(|\bsetItem\s*\(\s*(['"`])token\1|\blocalStorage\s*(?:\.\s*token|\[\s*(['"`])token\2\s*\])\s*=(?!=)/

  it.each([
    "localStorage.setItem('token', t)", 'localStorage.setItem("token", t)', 'window.localStorage.setItem(`token`, t)',
    "localStorage.setItem(\n  'token',\n  t)", 'localStorage.token = t', "localStorage['token'] = t", 'persistMembershipToken(t)',
  ])('recognises the write %j', (source) => expect(source).toMatch(TOKEN_WRITE))
  it.each([
    "localStorage.setItem('user', u)", "localStorage.setItem('token_seen', t)", "localStorage.getItem('token')", "localStorage.removeItem('token')",
    "localStorage.token === t",
  ])('does not take %j for one', (source) => expect(source).not.toMatch(TOKEN_WRITE))

  it('is lib/session, beside the refresh and the guided demo', () => {
    const src = path.join(__dirname, '../../src')
    const files = fs.readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((file) => /\.[cm]?[jt]sx?$/.test(file))
    expect(files.length).toBeGreaterThan(200)
    const writers = files.filter((file) => TOKEN_WRITE.test(fs.readFileSync(path.join(src, file), 'utf8')))
    expect(writers.map((file) => file.split(path.sep).join('/')).sort()).toEqual(['lib/api.ts', 'lib/session.ts', 'pages/demo.tsx'])
  })
})

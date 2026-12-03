import { render, screen, fireEvent, waitFor } from '@testing-library/react'
const mockRouter = { query: {} as Record<string, unknown>, push: jest.fn(), replace: jest.fn() }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
jest.mock('@/lib/api', () => ({ api: { post: jest.fn() } }))
import * as login from '../../src/pages/login'
const { api } = require('@/lib/api')
const CODE = 'KARMYQ-S148-2026-Z9QX'
const USER = { id: 'account-a', name: 'Ines', email: 'ines@example.com' }
const target = (value: unknown) => {
  const get = (login as any).getLoginReturnPath
  expect(typeof get).toBe('function') // Real exported validator, not a shadow implementation.
  return get(value)
}
beforeEach(() => { jest.resetAllMocks(); localStorage.clear(); mockRouter.query = {} })
afterEach(() => jest.restoreAllMocks())
it('preserves exactly a local invitation target', () => {
  expect(target(`/invite/${CODE}`)).toBe(`/invite/${CODE}`)
})
it.each([undefined, null, [], '//evil.example/x', 'https://evil.example/invite/x', '/dashboard',
  '/invite/a/b', '/invite/x?next=evil', '/invite/x#fragment', '/invite/%2F%2Fevil.example',
  '/invite/%5Cevil', '/invite/%0aevil', '\\evil.example', '/invite/..', '/invite/%2e%2e',
])('rejects unsafe or absent return target %j', value => { expect(target(value)).toBe('/dashboard') })
it('does not expose login password or returned credentials in diagnostic output', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {})
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  api.post.mockResolvedValue({ data: { token: 'secret-access-token', refreshToken: 'secret-refresh-token', user: USER },
    config: { data: { password: 'secret-password' } } })
  const { container } = render(<login.default />)
  fireEvent.change(container.querySelector('input[type=email]')!, { target: { value: USER.email } })
  fireEvent.change(container.querySelector('input[type=password]')!, { target: { value: 'secret-password' } })
  fireEvent.click(screen.getByRole('button', { name: /^login$/i }))
  await waitFor(() => expect(localStorage.getItem('token')).toBe('secret-access-token'))
  expect(api.post).toHaveBeenCalledWith('/auth/login', { email: USER.email, password: 'secret-password' })
  const diagnostics = JSON.stringify([...log.mock.calls, ...error.mock.calls])
  expect(diagnostics).not.toMatch(/secret-access-token|secret-refresh-token|secret-password/)
})

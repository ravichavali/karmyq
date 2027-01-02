/**
 * Sprint 164: the pages about email. Opening a link never uses it, whoever is signed in here is left alone, and every
 * page says plainly when Karmyq can't send email.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import fs from 'node:fs'
import path from 'node:path'

jest.mock('@/lib/api', () => ({
  accountService: {
    capabilities: jest.fn(), requestReset: jest.fn(), completeReset: jest.fn(), confirmEmail: jest.fn(),
    getEmail: jest.fn(), resendConfirmation: jest.fn(), changeEmail: jest.fn(),
  },
  notificationService: { turnEmailOff: jest.fn(), getPreferences: jest.fn(), updatePreferences: jest.fn() },
  api: { post: jest.fn() },
}))
jest.mock('next/router', () => {
  const router = { pathname: '/dashboard', replace: jest.fn(), push: jest.fn(), query: {} }
  return { useRouter: () => router }
})
jest.mock('@/components/Layout', () => ({ __esModule: true, default: ({ children, title }: any) => <main><h1>{title}</h1>{children}</main> }))

import { useRouter } from 'next/router'
import { accountService, notificationService } from '@/lib/api'
import ConfirmEmailLine from '@/components/ConfirmEmailLine'
import { forgetEmailStatus } from '@/lib/emailStatus'
import { setAuthSession } from '@/lib/session'
import ConfirmEmail from '@/pages/confirm-email'
import EmailOff from '@/pages/email-off'
import ForgotPassword from '@/pages/forgot-password'
import Login from '@/pages/login'
import ResetPassword from '@/pages/reset-password'
import AccountSettings from '@/pages/settings/account'

const mockAccount = accountService as unknown as Record<keyof typeof accountService, jest.Mock>
const mockNotices = notificationService as unknown as Record<'turnEmailOff' | 'getPreferences' | 'updatePreferences', jest.Mock>
const mockRouter = useRouter() as unknown as { pathname: string; replace: jest.Mock }

const TOKEN = 'ab'.repeat(32)
const KEY = '11111111-2222-4333-8444-555555555555'
const refused = (error: string, message = 'No') => Promise.reject({ response: { status: 400, data: { success: false, error, message } } })
const open = (address: string) => { window.history.replaceState({}, '', address) }
const signIn = (id: string) => setAuthSession({ token: `t-${id}`, refreshToken: 'r', user: { id, name: id, email: `${id}@people.local` } })
const settle = () => act(async () => { await Promise.resolve() })

beforeEach(() => {
  localStorage.clear()
  open('/')
  mockRouter.pathname = '/dashboard'
  forgetEmailStatus()
  for (const mock of [...Object.values(mockAccount), ...Object.values(mockNotices), mockRouter.replace]) mock.mockReset().mockResolvedValue({ data: {} })
  mockAccount.capabilities.mockResolvedValue({ data: { reset_password: true, confirm_email: true } })
  mockAccount.resendConfirmation.mockResolvedValue({ data: { queued: true } })
  mockAccount.getEmail.mockResolvedValue({ data: { email: 'ada@people.local', confirmed: false } })
  mockNotices.getPreferences.mockResolvedValue({ data: { global: null, events: [] } })
})

describe('a link from an email', () => {
  it.each([
    ['confirm-email', ConfirmEmail, TOKEN, 'Confirm my email', () => mockAccount.confirmEmail, /is confirmed/],
    ['email-off', EmailOff, KEY, 'Turn them off', () => mockNotices.turnEmailOff, /won.t get emails about offers/],
  ])('%s: waits for a press, and leaves nothing in the address bar', async (page, Page, secret, button, used, done) => {
    open(`/${page}#${secret}`)
    render(<Page />)
    const press = await screen.findByRole('button', { name: button })
    await settle()
    expect(used()).not.toHaveBeenCalled()
    expect(window.location.href).not.toContain(secret)
    fireEvent.click(press)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(done))
    expect(used().mock.calls).toEqual([[secret]])
  })

  it('reset-password: asks twice for the new one, sends it once, and ends at the sign-in page', async () => {
    signIn('someone-else')
    const before = { ...localStorage }
    open(`/reset-password#${TOKEN}`)
    render(<ResetPassword />)
    const [first, second] = [await screen.findByLabelText('New password'), screen.getByLabelText('The same again')]
    const send = async (a: string, b: string) => {
      fireEvent.change(first, { target: { value: a } })
      fireEvent.change(second, { target: { value: b } })
      fireEvent.submit(first.closest('form')!)
      await settle()
    }
    await send('a new password', 'another password')
    expect(screen.getByRole('alert')).toHaveTextContent('do not match')
    expect(mockAccount.completeReset).not.toHaveBeenCalled()
    await send('a new password', 'a new password')
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
    expect(mockAccount.completeReset.mock.calls).toEqual([[TOKEN, 'a new password']])
    expect({ ...localStorage }).toEqual(before) // whoever is signed in here is another person
  })

  it.each([
    ['one without a secret', ''], ['one that was cut short', `#${TOKEN.slice(1)}`], ['one with something else', '#<b>x</b>'],
  ])('%s is told how to get another, and nothing is sent', async (_name, hash) => {
    open(`/reset-password${hash}`)
    render(<ResetPassword />)
    expect(await screen.findByRole('link', { name: 'Get a new link' })).toHaveAttribute('href', '/forgot-password')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a used one offers a new one', async () => {
    mockAccount.confirmEmail.mockImplementation(() => refused('LINK_INVALID'))
    open(`/confirm-email#${TOKEN}`)
    render(<ConfirmEmail />)
    fireEvent.click(await screen.findByRole('button'))
    expect(await screen.findByText(/expired or was already used/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'your account page' })).toHaveAttribute('href', '/settings/account')
  })

  it('the next link, opened in the same tab, replaces the first', async () => {
    open(`/confirm-email#${TOKEN}`)
    render(<ConfirmEmail />)
    await screen.findByRole('button')
    open(`/confirm-email#${'cd'.repeat(32)}`)
    act(() => { window.dispatchEvent(new Event('hashchange')) })
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(mockAccount.confirmEmail).toHaveBeenCalledWith('cd'.repeat(32)))
  })

  it.each([['confirm-email', ConfirmEmail], ['reset-password', ResetPassword]])('%s: the next link starts afresh after one that was no good', async (path, Page) => {
    open(`/${path}#not-a-link`)
    render(<Page />)
    expect(await screen.findByText(/expired or was already used/)).toBeInTheDocument()
    open(`/${path}#${TOKEN}`)
    act(() => { window.dispatchEvent(new Event('hashchange')) })
    expect(screen.getByRole('button')).toBeEnabled()
  })
})

describe('a forgotten password', () => {
  it('starts at the sign-in page and gives the same answer for every address', async () => {
    const login = render(<Login />)
    expect(screen.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute('href', '/forgot-password')
    login.unmount()
    render(<ForgotPassword />)
    await settle()
    fireEvent.change(screen.getByLabelText(/email you signed up with/), { target: { value: 'ada@people.local' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send me a link' }))
    expect(await screen.findByText('If that address has an account, a link is on its way. It works for one hour.')).toBeInTheDocument()
  })

  it('offers no link that nobody can send: not when the page opens, and not when it stops working after that', async () => {
    mockAccount.capabilities.mockResolvedValue({ data: { reset_password: false, confirm_email: false } })
    const closed = render(<ForgotPassword />)
    expect(await screen.findByText(/isn.t available right now/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'contact@karmyq.org' })).toHaveAttribute('href', 'mailto:contact@karmyq.org')
    expect(screen.queryByRole('button')).toBeNull()
    closed.unmount()

    mockAccount.capabilities.mockResolvedValue({ data: { reset_password: true, confirm_email: true } })
    mockAccount.requestReset.mockImplementation(() => refused('EMAIL_UNAVAILABLE'))
    render(<ForgotPassword />)
    await settle()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'ada@people.local' } })
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText(/isn.t available right now/)).toBeInTheDocument()
  })
})

describe('the account page', () => {
  const show = async () => { const page = render(<AccountSettings />); await screen.findByText('ada@people.local'); return page }

  it('sends the link, and corrects an address with the password', async () => {
    signIn('ada')
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'Send me the link' }))
    expect(await screen.findByText('A link is on its way to ada@people.local.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Correct the address' }))
    fireEvent.change(screen.getByLabelText('The right address'), { target: { value: 'ada2@people.local' } })
    fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'wrong' } })
    mockAccount.changeEmail.mockImplementationOnce(() => refused('WRONG_PASSWORD', 'That password is not right'))
    fireEvent.click(screen.getByRole('button', { name: 'Save the address' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That password is not right')
    mockAccount.changeEmail.mockResolvedValue({ data: { email: 'ada2@people.local', confirmed: false, queued: true } })
    fireEvent.click(screen.getByRole('button', { name: 'Save the address' }))
    expect(await screen.findByText(/Your address is now ada2@people.local/)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('user')!).email).toBe('ada2@people.local')
  })

  it('does not promise a link that was not sent', async () => {
    signIn('ada')
    mockAccount.resendConfirmation.mockResolvedValue({ data: { queued: false } })
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'Send me the link' }))
    expect(await screen.findByText(/No new link was sent/)).toBeInTheDocument()
    expect(screen.queryByText(/on its way/)).toBeNull()
  })

  it('email is on for a member who never chose, and one press turns it off', async () => {
    signIn('ada')
    await show()
    const box = screen.getByRole('checkbox', { name: /Email me when someone offers/ })
    expect(box).toBeChecked()
    fireEvent.click(box)
    await waitFor(() => expect(box).not.toBeChecked())
    expect(mockNotices.updatePreferences.mock.calls).toEqual([['ada', { email_enabled: false }]])
  })

  it('offers no link while email is off, and nothing to change in the demo', async () => {
    signIn('ada')
    mockAccount.capabilities.mockResolvedValue({ data: { reset_password: false, confirm_email: false } })
    const page = await show()
    expect(screen.queryByRole('button', { name: 'Send me the link' })).toBeNull()
    expect(screen.getAllByText(/can.t send email right now/).length).toBeGreaterThan(0)
    page.unmount()
    localStorage.setItem('demoContext', '{}')
    await show()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('checkbox')).toBeDisabled()
  })

  it('a late answer shows and stores nothing once another account is signed in, and nothing more is sent', async () => {
    signIn('ada')
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'Correct the address' }))
    fireEvent.change(screen.getByLabelText('The right address'), { target: { value: 'ada2@people.local' } })
    let answer: (value: any) => void = () => undefined
    mockAccount.changeEmail.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    fireEvent.submit(screen.getByLabelText('The right address').closest('form')!)
    signIn('ben')
    await act(async () => { answer({ data: { email: 'ada2@people.local', confirmed: false, queued: true } }) })
    expect(screen.getByRole('alert')).toHaveTextContent(/sign-in changed/)
    expect(screen.queryByText(/ada2@people.local/)).toBeNull()
    expect(JSON.parse(localStorage.getItem('user')!).email).toBe('ben@people.local')
    fireEvent.click(screen.getByRole('checkbox'))
    await settle()
    expect(mockNotices.updatePreferences).not.toHaveBeenCalled()
  })

  it('first answers that come late are not shown to the next account', async () => {
    signIn('ada')
    let answer: (value: any) => void = () => undefined
    mockAccount.getEmail.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    render(<AccountSettings />)
    signIn('ben')
    await act(async () => { answer({ data: { email: 'ada@people.local', confirmed: true } }) })
    expect(screen.queryByText('ada@people.local')).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent(/sign-in changed/)
  })

  it('sends a visitor to sign in', async () => {
    render(<AccountSettings />)
    await settle()
    expect(mockRouter.replace).toHaveBeenCalledWith('/login')
    expect(mockAccount.getEmail).not.toHaveBeenCalled()
  })
})

describe('the line that asks a member to confirm', () => {
  const LINE = /so you can get back in if you forget your password/

  it('is asked for once in a sign-in, and stays hidden for the account that hid it', async () => {
    signIn('ada')
    const first = render(<ConfirmEmailLine userId="ada" />)
    expect(await screen.findByText(LINE)).toBeInTheDocument()
    first.unmount()
    render(<ConfirmEmailLine userId="ada" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Hide this' }))
    expect(screen.queryByText(LINE)).toBeNull()
    expect(mockAccount.getEmail).toHaveBeenCalledTimes(1)

    signIn('ben')
    render(<ConfirmEmailLine userId="ben" />)
    expect(await screen.findByText(LINE)).toBeInTheDocument()
  })

  it.each([
    ['email is off', () => { mockAccount.capabilities.mockResolvedValue({ data: { reset_password: false, confirm_email: false } }) }],
    ['the address is confirmed', () => { mockAccount.getEmail.mockResolvedValue({ data: { email: 'a', confirmed: true } }) }],
    ['this is the demo', () => { localStorage.setItem('demoContext', '{}') }],
    ['it could not be found out', () => { mockAccount.capabilities.mockRejectedValue(new Error('offline')) }],
    ['the account page is open', () => { mockRouter.pathname = '/settings/account' }],
  ])('is not there when %s', async (_name, given) => {
    signIn('ada')
    given()
    render(<ConfirmEmailLine userId="ada" />)
    await settle()
    await settle()
    expect(screen.queryByText(LINE)).toBeNull()
  })
})

it('the addresses in the emails are pages of this app', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../../../services/notification-service/src/email/messages.ts'), 'utf8')
  const pages = [...source.matchAll(/page: '([a-z-]+)'|\/(email-off)#/g)].map(([, a, b]) => a ?? b)
  expect(pages.sort()).toEqual(['confirm-email', 'email-off', 'reset-password'])
  for (const page of pages) expect(fs.existsSync(path.resolve(__dirname, `../../src/pages/${page}.tsx`))).toBe(true)
})

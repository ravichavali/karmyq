import { useEffect, useRef, useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import Layout from '@/components/Layout'
import { ErrorNote } from '@/components/AuthCard'
import { accountService, notificationService } from '@/lib/api'
import { forgetEmailStatus } from '@/lib/emailStatus'
import { getErrorMessage } from '@/lib/errors'
import { getAuthSessionGeneration, readStoredUser, SIGN_IN_CHANGED } from '@/lib/session'

/** The sender stops at three in an hour, so that nobody's mailbox can be filled from here. */
const NO_LINK = 'No new link was sent: you asked for several within the hour, or Karmyq has sent all it can for now. Please try again later.'

interface Account { email: string; confirmed: boolean; canSend: boolean; wantsEmail: boolean }

/** The member's address, and whether Karmyq may email them (Sprint 164). */
export default function AccountSettings() {
  const router = useRouter()
  const session = useRef<string | null>(null)
  const [account, setAccount] = useState<Account>()
  const [demo, setDemo] = useState(false)
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [correcting, setCorrecting] = useState(false)
  const [address, setAddress] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    session.current = getAuthSessionGeneration()
    if (!session.current || !readStoredUser()) { void router.replace('/login'); return }
    setDemo(Boolean(localStorage.getItem('demoContext')))
    void run('Your account could not be loaded. Please try again.', load)
    // Once, for the sign-in that opened the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const load = async () => {
    const [own, can, wants] = await Promise.all([
      accountService.getEmail(), accountService.capabilities(), notificationService.getPreferences(readStoredUser()!.id),
    ])
    return () => setAccount({
      ...own.data, canSend: can.data.confirm_email, wantsEmail: wants.data.global?.email_enabled ?? true,
    })
  }

  /**
   * Ask for something, then show its answer, but only while the sign-in that opened this page is still the one in this
   * browser: another tab may have changed it, and then neither the request nor the answer is about the person here now.
   */
  async function run(fallback: string, ask: () => Promise<() => void>) {
    const mine = () => getAuthSessionGeneration() === session.current
    if (!mine()) return setError(SIGN_IN_CHANGED)
    setBusy(true)
    setError('')
    setSaid('')
    try {
      const show = await ask()
      if (mine()) show(); else setError(SIGN_IN_CHANGED)
    } catch (err: any) {
      if (!mine()) setError(SIGN_IN_CHANGED)
      else if (err.response?.data?.error === 'EMAIL_UNAVAILABLE') setError("Karmyq can't send email right now. Please try again later.")
      else setError(getErrorMessage(err, fallback))
    } finally {
      setBusy(false)
    }
  }

  const resend = () => run('The link could not be sent. Please try again.', async () => {
    const { data } = await accountService.resendConfirmation()
    return () => setSaid(data.queued ? `A link is on its way to ${account!.email}.` : NO_LINK)
  })
  const correct = (e: React.FormEvent) => {
    e.preventDefault()
    void run('Your address could not be changed. Please try again.', async () => {
      const { data: { queued, ...now } } = await accountService.changeEmail(address, password)
      return () => {
        // The profile page and the menu read the address from here.
        localStorage.setItem('user', JSON.stringify({ ...readStoredUser(), email: now.email }))
        forgetEmailStatus()
        setAccount({ ...account!, ...now })
        setCorrecting(false)
        setAddress('')
        setPassword('')
        setSaid(`Your address is now ${now.email}. ${queued ? 'A link to confirm it is on its way.' : account!.canSend ? NO_LINK : ''}`.trim())
      }
    })
  }
  const wantEmail = (wanted: boolean) => run('That could not be saved. Please try again.', async () => {
    await notificationService.updatePreferences(readStoredUser()!.id, { email_enabled: wanted })
    return () => setAccount({ ...account!, wantsEmail: wanted })
  })

  return (
    <Layout title="Account">
      <Head><title>Account - Karmyq</title></Head>
      <div className="kq-page py-6 max-w-2xl space-y-6">
        {error && <ErrorNote>{error}</ErrorNote>}
        <p role="status" className={said ? 'text-text' : 'sr-only'}>{said || (busy && !account ? 'Loading your account…' : '')}</p>
        {account && (
          <>
            <section className="kq-card space-y-3" aria-labelledby="address-heading">
              <h2 id="address-heading" className="section-heading">Email address</h2>
              <p className="break-words"><strong>{account.email}</strong>{' '}
                <span className="text-text-muted">{account.confirmed ? 'Confirmed' : 'Not confirmed yet'}</span>
              </p>
              {!account.confirmed && !demo && (
                <>
                  <p className="text-sm text-text-muted">
                    {account.canSend
                      ? 'Confirm it so you can get back in if you forget your password.'
                      : "Karmyq can't send email right now, so you can confirm it later."}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {account.canSend && <button type="button" className="btn-primary" disabled={busy} onClick={resend}>Send me the link</button>}
                    {!correcting && <button type="button" className="btn-secondary" onClick={() => setCorrecting(true)}>Correct the address</button>}
                  </div>
                  {correcting && (
                    <form onSubmit={correct} className="space-y-3">
                      <div>
                        <label htmlFor="address" className="block text-sm font-medium text-text mb-1">The right address</label>
                        <input id="address" type="email" autoComplete="email" required className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
                      </div>
                      <div>
                        <label htmlFor="current-password" className="block text-sm font-medium text-text mb-1">Your password</label>
                        <input id="current-password" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <button type="submit" className="btn-primary" disabled={busy}>Save the address</button>
                        <button type="button" className="btn-secondary" onClick={() => setCorrecting(false)}>Cancel</button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </section>

            <section className="kq-card space-y-3" aria-labelledby="emails-heading">
              <h2 id="emails-heading" className="section-heading">Emails from Karmyq</h2>
              <label className="flex items-start gap-3">
                <input type="checkbox" className="mt-1" checked={account.wantsEmail} disabled={busy || demo} onChange={(e) => void wantEmail(e.target.checked)} />
                <span>Email me when someone offers to help me, or when an offer is accepted</span>
              </label>
              <p className="text-sm text-text-muted">
                {!account.canSend ? "Karmyq can't send email right now. Your choice is kept for when it can."
                  : account.confirmed ? 'You see these in the app either way.'
                    : 'These start once your address is confirmed. You see them in the app either way.'}
              </p>
            </section>
          </>
        )}
      </div>
    </Layout>
  )
}

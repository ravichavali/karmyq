import { useEffect, useState } from 'react'
import Link from 'next/link'
import { accountService } from '@/lib/api'
import { getErrorMessage } from '@/lib/errors'
import AuthCard, { ContactLink, ErrorNote } from '@/components/AuthCard'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'asking' | 'sending' | 'sent' | 'unavailable'>('asking')
  const [error, setError] = useState('')

  useEffect(() => {
    accountService.capabilities()
      .then(({ data }) => { if (!data.reset_password) setState('unavailable') })
      .catch(() => undefined) // sending asks again, and then the answer counts
  }, [])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setState('sending')
    try {
      await accountService.requestReset(email)
      setState('sent')
    } catch (err: any) {
      if (err.response?.data?.error === 'EMAIL_UNAVAILABLE') return setState('unavailable')
      setError(getErrorMessage(err, 'That did not work. Please try again.'))
      setState('asking')
    }
  }

  return (
    <AuthCard title="Forgot your password?">
      {state === 'sent' ? (
        <p role="status">If that address has an account, a link is on its way. It works for one hour.</p>
      ) : state === 'unavailable' ? (
        <p role="status">Password reset isn&apos;t available right now. Write to <ContactLink /> and we&apos;ll help you get back in.</p>
      ) : (
        <form onSubmit={send} className="space-y-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-text mb-2">The email you signed up with</label>
            <input id="email" type="email" autoComplete="email" required className="input"
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button type="submit" disabled={state === 'sending'} className="btn-primary w-full">
            {state === 'sending' ? 'Sending...' : 'Send me a link'}
          </button>
        </form>
      )}
      <p className="text-center"><Link href="/login" className="text-primary hover:underline">Back to login</Link></p>
    </AuthCard>
  )
}

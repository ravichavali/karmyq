import { useState } from 'react'
import Link from 'next/link'
import { accountService } from '@/lib/api'
import { getErrorMessage } from '@/lib/errors'
import { useLinkSecret } from '@/hooks/useLinkSecret'
import AuthCard, { ErrorNote } from '@/components/AuthCard'

const TOKEN = /^[0-9a-f]{64}$/

/** The reset link. It never signs anyone in or out in this browser: whoever is signed in here may be someone else. */
export default function ResetPassword() {
  const token = useLinkSecret(TOKEN)
  // The next link, opened in the same tab, starts afresh.
  return <NewPassword key={token} token={token} />
}

function NewPassword({ token }: { token?: string | null }) {
  const [password, setPassword] = useState('')
  const [repeated, setRepeated] = useState('')
  const [state, setState] = useState<'asking' | 'saving' | 'done' | 'invalid'>('asking')
  const [error, setError] = useState('')

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 8) return setError('Password must be at least 8 characters')
    if (password !== repeated) return setError('Passwords do not match')
    setError('')
    setState('saving')
    try {
      await accountService.completeReset(token!, password)
      setState('done')
    } catch (err: any) {
      if (err.response?.data?.error === 'LINK_INVALID') return setState('invalid')
      setError(getErrorMessage(err, 'That did not work. Please try again.'))
      setState('asking')
    }
  }

  return (
    <AuthCard title="Choose a new password">
      {state === 'done' ? (
        <>
          <p role="status">Your password is changed, and the account is signed out everywhere.</p>
          <p className="text-center"><Link href="/login" className="btn-primary inline-block">Sign in</Link></p>
        </>
      ) : token === null || state === 'invalid' ? (
        <>
          <p role="status">This link has expired or was already used.</p>
          <p className="text-center"><Link href="/forgot-password" className="text-primary hover:underline">Get a new link</Link></p>
        </>
      ) : token && (
        <form onSubmit={save} className="space-y-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-text mb-2">New password</label>
            <input id="password" type="password" autoComplete="new-password" required minLength={8} className="input"
              aria-describedby="password-rule" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p id="password-rule" className="text-sm text-text-muted mt-1">At least 8 characters.</p>
          </div>
          <div>
            <label htmlFor="repeated" className="block text-sm font-medium text-text mb-2">The same again</label>
            <input id="repeated" type="password" autoComplete="new-password" required className="input"
              value={repeated} onChange={(e) => setRepeated(e.target.value)} />
          </div>
          <p className="text-sm text-text-muted">This signs the account out on every device.</p>
          <button type="submit" disabled={state === 'saving'} className="btn-primary w-full">
            {state === 'saving' ? 'Saving...' : 'Change my password'}
          </button>
        </form>
      )}
    </AuthCard>
  )
}

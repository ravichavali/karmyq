import { type ReactNode, useState } from 'react'
import { getErrorMessage } from '@/lib/errors'
import { useLinkSecret } from '@/hooks/useLinkSecret'
import AuthCard, { ErrorNote } from './AuthCard'

interface LinkActionProps {
  title: string
  /** What the link's secret looks like. */
  shape: RegExp
  /** What the press will do. */
  before: ReactNode
  button: string
  act: (secret: string) => Promise<unknown>
  done: ReactNode
  /** The link is unknown, used or expired: how to get another. */
  invalid: ReactNode
}

/** A page that an email links to: it says what it is about and does it only when the button is pressed (Sprint 164). */
export default function LinkAction({ shape, ...page }: LinkActionProps) {
  const secret = useLinkSecret(shape)
  // The next link, opened in the same tab, starts afresh: what became of the last one says nothing about it.
  return <Action key={secret} secret={secret} {...page} />
}

function Action({ secret, title, before, button, act, done, invalid }: Omit<LinkActionProps, 'shape'> & { secret?: string | null }) {
  const [state, setState] = useState<'asking' | 'acting' | 'done' | 'invalid'>('asking')
  const [error, setError] = useState('')

  const press = async () => {
    setError('')
    setState('acting')
    try {
      await act(secret!)
      setState('done')
    } catch (err: any) {
      if (err.response?.data?.error === 'LINK_INVALID') return setState('invalid')
      setError(getErrorMessage(err, 'That did not work. Please try again.'))
      setState('asking')
    }
  }

  return (
    <AuthCard title={title}>
      {state === 'done' ? <div role="status" className="space-y-4">{done}</div>
        : secret === null || state === 'invalid' ? <div role="status" className="space-y-4">{invalid}</div>
          : secret && (
            <>
              {error && <ErrorNote>{error}</ErrorNote>}
              <p>{before}</p>
              <button type="button" onClick={press} disabled={state === 'acting'} className="btn-primary w-full">{button}</button>
            </>
          )}
    </AuthCard>
  )
}

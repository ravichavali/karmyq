import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { hasAddressToConfirm } from '@/lib/emailStatus'

const dismissedKey = (userId: string) => `karmyq_email_line_dismissed:${userId}`

/** One quiet line for a member whose address isn't confirmed (Sprint 164). Never in the demo or while email is off. */
export default function ConfirmEmailLine({ userId }: { userId: string }) {
  const { pathname } = useRouter()
  const [shown, setShown] = useState(false)

  useEffect(() => {
    let current = true
    setShown(false)
    if (localStorage.getItem('demoContext') || localStorage.getItem(dismissedKey(userId))) return
    void (async () => {
      try {
        const needed = await hasAddressToConfirm()
        if (current) setShown(needed)
      } catch { /* a page is fine without this line */ }
    })()
    return () => { current = false }
  }, [userId])

  if (!shown || pathname === '/settings/account') return null
  return (
    <div className="bg-primary-light border-b border-border">
      <div className="kq-page py-2 flex items-center justify-between gap-3 text-sm text-text">
        <p>
          <Link href="/settings/account" className="text-primary font-medium underline">Confirm your email</Link>
          {' '}so you can get back in if you forget your password.
        </p>
        <button
          type="button"
          aria-label="Hide this"
          className="p-2 text-text-muted hover:text-text"
          onClick={() => { localStorage.setItem(dismissedKey(userId), '1'); setShown(false) }}
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
    </div>
  )
}

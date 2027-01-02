import Link from 'next/link'
import { notificationService } from '@/lib/api'
import LinkAction from '@/components/LinkAction'

const KEY = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export default function EmailOff() {
  const account = <Link href="/settings/account" className="text-primary underline">your account page</Link>
  return (
    <LinkAction
      title="Turn off these emails"
      shape={KEY}
      before="Karmyq will stop emailing you about offers. You still see them in the app, and you can still reset your password by email."
      button="Turn them off"
      act={(key) => notificationService.turnEmailOff(key)}
      done={<p>Done. You won&apos;t get emails about offers any more. You can turn them on again on {account}.</p>}
      invalid={<p>This link isn&apos;t complete. You can turn emails off on {account}.</p>}
    />
  )
}

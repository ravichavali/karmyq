import Link from 'next/link'
import { accountService } from '@/lib/api'
import { forgetEmailStatus } from '@/lib/emailStatus'
import LinkAction from '@/components/LinkAction'

const TOKEN = /^[0-9a-f]{64}$/

export default function ConfirmEmail() {
  return (
    <LinkAction
      title="Confirm your email"
      shape={TOKEN}
      before="Press the button to confirm that this address is yours."
      button="Confirm my email"
      act={async (token) => { await accountService.confirmEmail(token); forgetEmailStatus() }}
      done={<>
        <p>Your email is confirmed. If you ever forget your password, we can send you a link.</p>
        <p className="text-center"><Link href="/dashboard" className="btn-primary inline-block">Go to Karmyq</Link></p>
      </>}
      invalid={<>
        <p>This link has expired or was already used.</p>
        <p>You can send yourself a new one from <Link href="/settings/account" className="text-primary underline">your account page</Link>.</p>
      </>}
    />
  )
}

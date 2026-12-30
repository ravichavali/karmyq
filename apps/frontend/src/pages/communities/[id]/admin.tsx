import { useEffect } from 'react'
import { useRouter } from 'next/router'

/**
 * Redirects /communities/[id]/admin to /communities/[id]
 * Admin functionality is now integrated into the community page (role-gated tabs).
 */
export default function CommunityAdminRedirect() {
  const router = useRouter()
  const { id } = router.query

  useEffect(() => {
    // The whole query goes along: the community page resolves `tab` and `section` and drops what it can't use.
    if (id) router.replace({ pathname: '/communities/[id]', query: router.query })
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps -- once: `router` changes as the redirect lands

  return null
}

import { useEffect, useState } from 'react'

/**
 * The secret of an emailed link, from the part of the address after `#`, which a browser never sends to a server. It is
 * taken out of the address bar at once, so it isn't left in the history or in a copied address, and it is kept for the
 * button. Reading it changes nothing: programs open links too. `undefined` until the page has looked, `null` if absent.
 */
export function useLinkSecret(shape: RegExp): string | null | undefined {
  const [secret, setSecret] = useState<string | null>()
  useEffect(() => {
    const take = () => {
      const found = window.location.hash.slice(1)
      if (found) window.history.replaceState(window.history.state, '', window.location.pathname)
      // Looking a second time, with the address already cleared, doesn't forget what was found.
      setSecret((known) => (found ? (shape.test(found) ? found : null) : known ?? null))
    }
    take()
    window.addEventListener('hashchange', take) // the next link, opened in the same tab
    return () => window.removeEventListener('hashchange', take)
  }, [shape])
  return secret
}

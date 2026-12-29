import { useSyncExternalStore } from 'react'

/**
 * Sprint 162: a next/router stand-in with real history. The global mock in jest.setup.js answers every render
 * with the same query, so a page whose URL owns the tab can't be tested against it: a push must change the query,
 * and Back must bring the earlier one back.
 */
type Query = Record<string, string | string[] | undefined>

let entries: Query[] = [{}]
let index = 0
let pathname = '/'
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())
const clean = (query: Query): Query => Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined))
const toQuery = (url: unknown): Query => {
  if (typeof url === 'string') throw new Error(`stateful-router takes { pathname, query }, got ${url}`)
  return clean((url as { query?: Query }).query ?? {})
}

export const history = {
  reset(query: Query, path = '/communities/[id]') {
    entries = [clean(query)]
    index = 0
    pathname = path
    push.mockClear()
    replace.mockClear()
  },
  /** A link to somewhere else in the app: a new entry that the page did not write itself. */
  visit(query: Query) {
    entries = [...entries.slice(0, index + 1), clean(query)]
    index += 1
    notify()
  },
  back() {
    if (index > 0) index -= 1
    notify()
  },
  forward() {
    if (index < entries.length - 1) index += 1
    notify()
  },
  current: () => entries[index],
  length: () => entries.length,
}

export const push = jest.fn((url: unknown, _as?: unknown, _options?: unknown) => {
  if (typeof url === 'string') return Promise.resolve(true)
  history.visit(toQuery(url))
  return Promise.resolve(true)
})
export const replace = jest.fn((url: unknown, _as?: unknown, _options?: unknown) => {
  entries = entries.map((entry, at) => (at === index ? toQuery(url) : entry))
  notify()
  return Promise.resolve(true)
})

export function useRouter() {
  const query = useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
    () => entries[index],
  )
  return { query, pathname, route: pathname, asPath: pathname, isReady: true, push, replace }
}

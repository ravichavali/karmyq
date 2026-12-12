/**
 * Sprint 153 (ADR-111, R3, AC10): every path and trust-card caller asks request-service for the
 * context that allows it; the old social-graph wrappers and the unused batch hook are gone.
 */
import * as fs from 'fs'
import * as path from 'path'
import { render, screen, waitFor, renderHook } from '@testing-library/react'

jest.mock('../../src/components/skills/MemberSkills', () => ({ __esModule: true, default: () => null }))
const mockGet = jest.fn()
const mockGetPath = jest.fn()
jest.mock('../../src/lib/api', () => {
  const actual = jest.requireActual('../../src/lib/api')
  return {
    ...actual,
    requestApi: { get: (...args: unknown[]) => mockGet(...args) },
    pathContextService: {
      getPath: (...args: unknown[]) => mockGetPath(...args),
      getTrustCard: (context: any) => mockGet(actual.pathContextRoute(context, 'trust-card')),
    },
  }
})
import { useTrustPath } from '../../src/hooks/useTrustPath'
import { TrustCard } from '../../src/components/TrustCard'

const SRC = path.resolve(__dirname, '../../src')
const read = (p: string) => fs.readFileSync(path.join(SRC, p), 'utf8')

describe('context routes in the api client', () => {
  const api = jest.requireActual('../../src/lib/api')

  it('builds one request-service route per context', () => {
    const { pathContextRoute } = api
    const R = 'r-1', M = 'm-1', O = 'o-1', P = 'p-1'
    expect(pathContextRoute({ kind: 'match', requestId: R, matchId: M }, 'path')).toBe('/requests/r-1/matches/m-1/path')
    expect(pathContextRoute({ kind: 'match', requestId: R, matchId: M }, 'trust-card')).toBe('/requests/r-1/matches/m-1/trust-card')
    expect(pathContextRoute({ kind: 'provider-offer', requestId: R, offerId: O }, 'path')).toBe('/requests/r-1/provider-offers/o-1/path')
    expect(pathContextRoute({ kind: 'request', requestId: R }, 'path')).toBe('/requests/r-1/path')
    expect(pathContextRoute({ kind: 'request', requestId: R, communityId: 'c-1' }, 'path')).toBe('/requests/r-1/path?community_id=c-1')
    expect(pathContextRoute({ kind: 'provider', providerId: P }, 'trust-card')).toBe('/providers/p-1/trust-card')
  })

  it('no longer offers the social-graph path or batch wrappers', () => {
    expect(api.socialGraphService.getTrustPath).toBeUndefined()
    expect(api.socialGraphService.getBatchTrustPaths).toBeUndefined()
    expect(read('lib/api.ts')).not.toMatch(/socialGraphApi\.(get|post)\(\s*[`'"]\/(paths|trust-card)/)
  })
})

describe('useTrustPath', () => {
  beforeEach(() => mockGetPath.mockReset())

  it('fetches the path for the given context and nothing without one', async () => {
    mockGetPath.mockResolvedValue({ data: { degrees_of_separation: 1, path: [] } })
    const context = { kind: 'request' as const, requestId: 'r-1' }
    const { result } = renderHook(() => useTrustPath(context))
    await waitFor(() => expect(result.current.trustPath).toEqual({ degrees_of_separation: 1, path: [] }))
    expect(mockGetPath).toHaveBeenCalledWith(context)

    mockGetPath.mockClear()
    renderHook(() => useTrustPath(null))
    expect(mockGetPath).not.toHaveBeenCalled()
  })

  it('drops the unused batch hook', () => {
    expect(read('hooks/useTrustPath.ts')).not.toMatch(/useBatchTrustPaths/)
  })
})

describe('TrustCard', () => {
  beforeEach(() => mockGet.mockReset())

  it('asks for the match trust card and copes with an empty card', async () => {
    mockGet.mockResolvedValue({
      data: { targetUser: null, trustPath: [], invitationPath: null, degrees: null, path_type: null },
    })
    render(<TrustCard userId="u-2" context={{ kind: 'match', requestId: 'r-1', matchId: 'm-1' }} onClose={() => {}} />)
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith('/requests/r-1/matches/m-1/trust-card'))
    expect(await screen.findByText(/no connection to show/i)).toBeInTheDocument()
  })
})

describe('callers pass their context', () => {
  it('the request card asks for the request context', () => {
    expect(read('components/Feed/RequestCard.tsx')).toMatch(/kind:\s*'request'/)
  })
  it('the provider page asks for the provider context', () => {
    expect(read('pages/providers/[id].tsx')).toMatch(/kind:\s*'provider'/)
  })
  it('the commitments tab opens the trust card for its match', () => {
    expect(read('components/CommitmentsTab.tsx')).toMatch(/kind:\s*'match'/)
  })
  it('the unused offer item is gone', () => {
    expect(fs.existsSync(path.join(SRC, 'components/OfferItem.tsx'))).toBe(false)
  })
})

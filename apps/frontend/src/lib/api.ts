import axios, { InternalAxiosRequestConfig } from 'axios'
import { buildValidateInvitationUrl } from './socialGraphUrls'
import { decodeJwtPayload } from './jwt'
import { clearAuthSession, getAuthSessionGeneration, inTurn, persistMembershipToken } from './session'

const AUTH_API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'
const COMMUNITY_API_URL = process.env.NEXT_PUBLIC_COMMUNITY_API_URL || 'http://localhost:3002'
const REQUEST_API_URL = process.env.NEXT_PUBLIC_REQUEST_API_URL || 'http://localhost:3003'
const REPUTATION_API_URL = process.env.NEXT_PUBLIC_REPUTATION_API_URL || 'http://localhost:3004'
const NOTIFICATION_API_URL = process.env.NEXT_PUBLIC_NOTIFICATION_API_URL || 'http://localhost:3005'
const MESSAGING_API_URL = process.env.NEXT_PUBLIC_MESSAGING_API_URL || 'http://localhost:3006'
const SOCIAL_GRAPH_API_URL = process.env.NEXT_PUBLIC_SOCIAL_GRAPH_API_URL || 'http://localhost:3010'

interface AuthIdentity { userId: string; generation: string; demo: boolean }
interface SessionRequestConfig extends InternalAxiosRequestConfig { _authIdentity?: AuthIdentity | null; _retry?: boolean }
interface RefreshedCommunity { id: string; name: string; role: string | null }
interface RefreshedSession { token: string; userId: string; communities: RefreshedCommunity[] }
let refreshFlight: { identity: AuthIdentity; promise: Promise<RefreshedSession> } | undefined

function currentIdentity(): AuthIdentity | null {
  if (typeof window === 'undefined') return null
  const token = localStorage.getItem('token')
  const payload = token ? decodeJwtPayload(token) : null
  const generation = getAuthSessionGeneration()
  if (!generation || typeof payload?.userId !== 'string') return null
  return { userId: payload.userId, generation, demo: payload.sessionMode === 'demo_read_only' }
}
function sameIdentity(a: AuthIdentity | null | undefined, b: AuthIdentity | null | undefined): boolean {
  return !!a && !!b && a.userId === b.userId && a.generation === b.generation && a.demo === b.demo
}
function refreshError(code: 'AUTH_SESSION_CHANGED' | 'AUTH_REFRESH_REQUIRED' | 'AUTH_REFRESH_INVALID'): Error & { code: string } {
  return Object.assign(new Error(code === 'AUTH_SESSION_CHANGED' ? 'The selected account changed'
    : code === 'AUTH_REFRESH_REQUIRED' ? 'Sign in again to refresh your session' : 'Could not refresh your session'), { code })
}

/** One refresh rotation per selected login, shared with automatic 401 handling. No navigation here. */
export function refreshAuthSession(options: { afterPending?: boolean } = {}): Promise<RefreshedSession> {
  const identity = currentIdentity()
  const hasRefreshToken = typeof window !== 'undefined' && Boolean(localStorage.getItem('refreshToken'))
  if (!identity || identity.demo || !hasRefreshToken) return Promise.reject(refreshError('AUTH_REFRESH_REQUIRED'))
  if (refreshFlight && sameIdentity(refreshFlight.identity, identity)) {
    if (!options.afterPending) return refreshFlight.promise
    // Admission may commit after this flight read its memberships. Rotate again after it settles.
    return refreshFlight.promise.then(() => {
      if (!sameIdentity(identity, currentIdentity())) throw refreshError('AUTH_SESSION_CHANGED')
      return refreshAuthSession()
    })
  }

  // Sprint 164: a refresh token works once. Two tabs wake up with the same one, so they take turns, and the second reads
  // the token that the first has stored. Otherwise one of them would be refused and sign both out.
  const promise = inTurn('refresh', async () => {
    for (;;) {
      if (!sameIdentity(identity, currentIdentity())) throw refreshError('AUTH_SESSION_CHANGED')
      const storedRefreshToken = localStorage.getItem('refreshToken')
      const stored = localStorage.getItem('user')
      let user: any
      try { user = stored ? JSON.parse(stored) : null } catch { throw refreshError('AUTH_REFRESH_INVALID') }
      if (user?.id !== identity.userId) throw refreshError('AUTH_REFRESH_INVALID')
      const replacing = localStorage.getItem('token')
      // Raw axios avoids recursive refresh on a refresh-endpoint 401.
      const response = await axios.post(`${AUTH_API_URL}/auth/refresh`, { refreshToken: storedRefreshToken })
      const data = response.data?.data ?? response.data
      const payload = typeof data?.token === 'string' ? decodeJwtPayload(data.token) : null
      if (typeof data?.refreshToken !== 'string' || !data.refreshToken || payload?.userId !== identity.userId
        || payload?.sessionMode === 'demo_read_only' || !Array.isArray(payload?.communities)
        || !payload.communities.every((community: any) => typeof community?.id === 'string'
          && typeof community?.name === 'string' && (typeof community?.role === 'string' || community?.role === null))) {
        throw refreshError('AUTH_REFRESH_INVALID')
      }
      if (!sameIdentity(identity, currentIdentity()) || localStorage.getItem('refreshToken') !== storedRefreshToken) {
        throw refreshError('AUTH_SESSION_CHANGED')
      }
      // Validate everything before any write; keep profile/identity fields from this selected account.
      localStorage.setItem('refreshToken', data.refreshToken)
      // Sprint 162: a join or leave landed while this was on its way, so this answer may list the communities from
      // before it. Keep that newer token and ask once more, rather than put the older list back.
      if (localStorage.getItem('token') !== replacing) continue
      persistMembershipToken(data.token)
      return { token: data.token, userId: identity.userId, communities: payload.communities } as RefreshedSession
    }
  })
  const flight = { identity, promise }
  refreshFlight = flight
  void promise.finally(() => { if (refreshFlight === flight) refreshFlight = undefined }).catch(() => {})
  return promise
}

// Export API configuration
export const API_CONFIG = {
  BASE_URL: AUTH_API_URL,
  COMMUNITY_API_URL,
  REQUEST_API_URL,
  REPUTATION_API_URL,
  NOTIFICATION_API_URL,
  MESSAGING_API_URL,
  SOCIAL_GRAPH_API_URL,
}

function authInterceptor(config: InternalAxiosRequestConfig) {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    ;(config as SessionRequestConfig)._authIdentity = currentIdentity()
  }
  return config
}

// JWT payload decoding (no verification, UTF-8 safe) lives in lib/jwt.ts — see BUG-032.

// Inject X-Community-ID into every reputation request.
// Reads from stored user object first; falls back to JWT payload.
// Without this, tenantMiddleware returns 400 for pages that don't pass communityId explicitly.
const reputationCommunityInterceptor = (config: InternalAxiosRequestConfig) => {
  if (typeof window === 'undefined') return config
  // Skip if the caller already set X-Community-ID
  if (config.headers['X-Community-ID'] || config.headers['x-community-id']) return config

  let communityId: string | undefined

  const userData = localStorage.getItem('user')
  if (userData) {
    try {
      const user = JSON.parse(userData)
      communityId = user.communities?.[0]?.id
    } catch { /* ignore */ }
  }

  // Fallback: decode JWT to get communities
  if (!communityId) {
    const token = localStorage.getItem('token')
    if (token) {
      const payload = decodeJwtPayload(token)
      communityId = payload?.communities?.[0]?.id
    }
  }

  if (communityId) {
    config.headers['X-Community-ID'] = communityId
  }
  return config
}

// Unwrap standardized API response format
// The backend now returns: { success: true, data: {...}, meta: {...} }
// We unwrap it so the frontend can access response.data.token instead of response.data.data.token
const responseInterceptor = (response: any) => {
  if (response.data && typeof response.data === 'object' && 'success' in response.data && 'data' in response.data) {
    return {
      ...response,
      data: response.data.data,
      meta: response.data.meta,
      success: response.data.success
    }
  }
  return response
}

// Handle auth errors with refresh token support
const errorInterceptor = async (error: any) => {
  // Capture X-Request-Id from 5xx responses so ErrorBoundary can surface a reference ID
  if (error.response?.status >= 500) {
    const refId = error.response.headers?.['x-request-id']
    if (refId) error.refId = refId
  }

  if (error.response?.data && typeof error.response.data === 'object') {
    if ('error' in error.response.data && error.response.data.error) {
      // Backward-compat for pre-S94 envelopes that used { error: { code, message } }.
      // Never leave an object on data.error; JSX can only render a string safely.
      const e = error.response.data.error
      error.response.data.error = typeof e === 'string' ? e : (e.message ?? e.code ?? 'Request failed')
    }
  }

  const optionalEndpoints = ['/invitations', '/me/settings', '/me/karma']
  const url = error.config?.url || ''
  const isOptionalEndpoint = optionalEndpoints.some(ep => url.includes(ep))

  const config = error.config as SessionRequestConfig | undefined
  const originalIdentity = config?._authIdentity
  const authEntry = /\/auth\/(login|register|refresh)(?:[?#]|$)/.test(url)
  if (error.response?.status === 401 && config && !config._retry && !isOptionalEndpoint && !authEntry) {
    if (typeof window === 'undefined') return Promise.reject(error)
    // Bind the ORIGINAL dispatch, not whichever account exists when a delayed 401 arrives.
    if (!sameIdentity(originalIdentity, currentIdentity())) return Promise.reject(error)
    config._retry = true
    let refreshed: RefreshedSession
    try {
      refreshed = await refreshAuthSession()
    } catch {
      // Invite owns explicit recovery, including failures shared with globally mounted providers.
      if (sameIdentity(originalIdentity, currentIdentity()) && !window.location.pathname.startsWith('/invite/')) {
        clearAuthSession()
        window.location.href = '/login'
      }
      return Promise.reject(error)
    }
    if (!sameIdentity(originalIdentity, currentIdentity())) return Promise.reject(error)
    config.headers.Authorization = `Bearer ${refreshed.token}`
    return responseInterceptor(await axios(config))
  }

  if (error.response?.status === 401 && isOptionalEndpoint) {
    console.warn('[API] 401 on optional endpoint, not logging out:', url)
  }

  return Promise.reject(error)
}

function createApiClient(baseURL: string) {
  const client = axios.create({ baseURL, headers: { 'Content-Type': 'application/json' } })
  client.interceptors.request.use(authInterceptor)
  client.interceptors.response.use(responseInterceptor, errorInterceptor)
  return client
}

// Auth Service API
export const api = createApiClient(AUTH_API_URL)

// Community Service API
export const communityApi = createApiClient(COMMUNITY_API_URL)

// Request Service API
export const requestApi = createApiClient(REQUEST_API_URL)

// Reputation Service API
export const reputationApi = createApiClient(REPUTATION_API_URL)
reputationApi.interceptors.request.use(reputationCommunityInterceptor)

// Notification Service API
export const notificationApi = createApiClient(NOTIFICATION_API_URL)

// Messaging Service API
export const messagingApi = createApiClient(MESSAGING_API_URL)

// Social Graph Service API
export const socialGraphApi = createApiClient(SOCIAL_GRAPH_API_URL)

// Demo Session API (Sprint 116, ADR-084)
// Issues a short-lived, server-side read-only Maria session for the guided /demo story.
// The response carries a token + user + demo stories, but NEVER a refresh token.
export const demoService = {
  startSession: () => api.post('/auth/demo-session'),
}

// Community API Methods
export const communityService = {
  // Communities
  getCommunities: (params?: { status?: string; limit?: number; offset?: number; search?: string; location?: string; category?: string; has_space?: string; sort?: string; mode?: string; lat?: number; lng?: number; tags?: string }) =>
    communityApi.get('/communities', { params }),

  getCommunityTags: () =>
    communityApi.get('/communities/tags'),

  getMyCommunities: (user_id: string) =>
    communityApi.get('/communities/my/communities', { params: { user_id } }),

  getCommunity: (id: string) =>
    communityApi.get(`/communities/${id}`),

  createCommunity: (data: { name: string; description: string; location?: string; category?: string; creator_id: string; max_members?: number; access_type?: 'public' | 'private' }) =>
    communityApi.post('/communities', data),

  updateCommunity: (id: string, data: { name?: string; description?: string; location?: string; category?: string; user_id: string }) =>
    communityApi.put(`/communities/${id}`, data),

  archiveCommunity: (id: string, user_id: string) =>
    communityApi.delete(`/communities/${id}`, { data: { user_id } }),

  // Members
  getMembers: (communityId: string) =>
    communityApi.get(`/communities/${communityId}/members`),

  // Staff direct-add (POST /communities/:id/members) was retired in Sprint 147 (BUG-107; 410): people join
  // themselves or accept an invitation.

  // Staff change to someone else's membership: exactly one of role or status (Sprint 144 D1). The
  // caller is the JWT (ADR-064); the server ignores a legacy admin_user_id.
  updateMember: (communityId: string, userId: string, data: { role: string } | { status: string }) =>
    communityApi.put(`/communities/${communityId}/members/${userId}`, data),

  // Caller identity is derived from the JWT server-side (ADR-064); no admin_user_id body.
  removeMember: (communityId: string, userId: string) =>
    communityApi.delete(`/communities/${communityId}/members/${userId}`),

  // Norms
  getNorms: (communityId: string, params?: { status?: string }) =>
    communityApi.get(`/communities/${communityId}/norms`, { params }),

  getNorm: (communityId: string, normId: string) =>
    communityApi.get(`/communities/${communityId}/norms/${normId}`),

  createNorm: (communityId: string, data: { description: string; rationale?: string; created_by: string }) =>
    communityApi.post(`/communities/${communityId}/norms`, data),

  approveNorm: (communityId: string, normId: string, user_id: string) =>
    communityApi.post(`/communities/${communityId}/norms/${normId}/approve`, { user_id }),

  archiveNorm: (communityId: string, normId: string, user_id: string) =>
    communityApi.delete(`/communities/${communityId}/norms/${normId}`, { data: { user_id } }),

  // Join/Leave Community
  joinCommunity: (communityId: string, data: { user_id: string; message?: string }) =>
    communityApi.post(`/communities/${communityId}/join`, data),

  leaveCommunity: (communityId: string, userId: string) =>
    communityApi.delete(`/communities/${communityId}/members/${userId}`),

  // Check membership status
  checkMembership: (communityId: string, userId: string) =>
    communityApi.get(`/communities/${communityId}/members`, { params: { user_id: userId } }),

  // Settings (Admin only)
  getSettings: (communityId: string) =>
    communityApi.get(`/communities/${communityId}/settings`),

  updateSettings: (communityId: string, data: {
    request_ttl_days?: number;
    offer_ttl_days?: number;
    notification_ttl_days?: number;
    message_ttl_days?: number;
    karma_decay_half_life_days?: number;
    trust_decay_half_life_days?: number;
  }) =>
    communityApi.patch(`/communities/${communityId}/settings`, data),

  getDecayPreview: (communityId: string) =>
    communityApi.get(`/communities/${communityId}/settings/decay-preview`),

  // Statistics (Admin only)
  getStats: (communityId: string) =>
    communityApi.get(`/communities/${communityId}/stats`),

  // Data Export (Admin only)
  exportCommunityData: (communityId: string, params?: {
    format?: 'json' | 'csv';
    members?: boolean;
    requests?: boolean;
    matches?: boolean;
    norms?: boolean;
    settings?: boolean;
    karma?: boolean;
    date_start?: string;
    date_end?: string;
  }) =>
    communityApi.get(`/communities/${communityId}/export`, {
      params,
      responseType: params?.format === 'csv' ? 'blob' : 'json',
    }),

  exportMembers: (communityId: string, format: 'json' | 'csv' = 'csv') =>
    communityApi.get(`/communities/${communityId}/export/members`, {
      params: { format },
      responseType: format === 'csv' ? 'blob' : 'json',
    }),

  exportActivity: (communityId: string, format: 'json' | 'csv' = 'csv') =>
    communityApi.get(`/communities/${communityId}/export/activity`, {
      params: { format },
      responseType: format === 'csv' ? 'blob' : 'json',
    }),

  // Configuration Management
  getConfig: (communityId: string) =>
    communityApi.get(`/communities/${communityId}/config`),

  updateConfig: (communityId: string, config: any) =>
    communityApi.put(`/communities/${communityId}/config`, config),

  getConfigTemplates: (params?: { sort_by?: string; public_only?: boolean }) =>
    communityApi.get('/communities/config-templates', { params }),

  copyConfigFrom: (communityId: string, sourceId: string, includeRequestTypes = true) =>
    communityApi.post(`/communities/${communityId}/config/copy-from/${sourceId}`, {
      include_request_types: includeRequestTypes
    }),

  getThrivingCommunities: (minMembers = 5) =>
    communityApi.get('/communities/configs/public', { params: { min_members: minMembers } }),

  // Activities
  getActivities: (communityId: string) =>
    communityApi.get(`/communities/${communityId}/activities`),
  joinActivity: (communityId: string, activityId: string) =>
    communityApi.post(`/communities/${communityId}/activities/${activityId}/join`),
  leaveActivity: (communityId: string, activityId: string) =>
    communityApi.delete(`/communities/${communityId}/activities/${activityId}/leave`),
  createActivity: (communityId: string, data: object) =>
    communityApi.post(`/communities/${communityId}/activities`, data),

  // Governance
  getGovernanceState: (communityId: string) =>
    communityApi.get(`/communities/${communityId}/governance`),

  nominateForRole: (communityId: string, nominatedUserId: string, role: string) =>
    communityApi.post(`/communities/${communityId}/governance/nominate`, {
      nominated_user_id: nominatedUserId,
      role,
    }),

  ratifyNomination: (communityId: string, nominationId: string) =>
    communityApi.post(`/communities/${communityId}/governance/ratify/${nominationId}`),

  withdrawNomination: (communityId: string, nominationId: string) =>
    communityApi.post(`/communities/${communityId}/governance/withdraw/${nominationId}`),

  declineNomination: (communityId: string, nominationId: string) =>
    communityApi.post(`/communities/${communityId}/governance/decline/${nominationId}`),

  // Fission (Community Splits)
  createSplitProposal: (communityId: string, data: { group_a_name: string; group_b_name: string; rationale?: string }) =>
    communityApi.post(`/communities/${communityId}/splits`, data),

  getSplitProposal: (communityId: string, splitId: string) =>
    communityApi.get(`/communities/${communityId}/splits/${splitId}`),

  updateSplitAssignments: (communityId: string, splitId: string, changes: Array<{ userId: string; assignedTo: string }>) =>
    communityApi.put(`/communities/${communityId}/splits/${splitId}/assignments`, changes),

  startSplitVote: (communityId: string, splitId: string) =>
    communityApi.post(`/communities/${communityId}/splits/${splitId}/start-vote`),

  castSplitVote: (communityId: string, splitId: string, vote: 'yes' | 'no' | 'abstain') =>
    communityApi.post(`/communities/${communityId}/splits/${splitId}/vote`, { vote }),

  executeSplit: (communityId: string, splitId: string) =>
    communityApi.post(`/communities/${communityId}/splits/${splitId}/execute`),

  // Fusion
  createFusionProposal: (communityId: string, body: { target_community_id: string; merged_community_name: string; rationale?: string }) =>
    communityApi.post(`/communities/${communityId}/fusions`, body),

  getFusionProposal: (communityId: string, fusionId: string) =>
    communityApi.get(`/communities/${communityId}/fusions/${fusionId}`),

  acceptFusionProposal: (communityId: string, fusionId: string) =>
    communityApi.post(`/communities/${communityId}/fusions/${fusionId}/accept`),

  rejectFusionProposal: (communityId: string, fusionId: string) =>
    communityApi.post(`/communities/${communityId}/fusions/${fusionId}/reject`),

  startFusionVote: (communityId: string, fusionId: string) =>
    communityApi.post(`/communities/${communityId}/fusions/${fusionId}/start-vote`),

  castFusionVote: (communityId: string, fusionId: string, vote: 'yes' | 'no' | 'abstain') =>
    communityApi.post(`/communities/${communityId}/fusions/${fusionId}/vote`, { vote }),

  executeFusion: (communityId: string, fusionId: string) =>
    communityApi.post(`/communities/${communityId}/fusions/${fusionId}/execute`),
}

// Admin Schema Management (Server-Driven UI - Phase 2)
export const uiSchemaService = {
  getAdminSchemas: (params?: { status?: string; type?: string; limit?: number; offset?: number }) =>
    requestApi.get('/admin/schemas', { params }),

  getAdminSchema: (id: string) =>
    requestApi.get(`/admin/schemas/${id}`),

  createSchema: (data: {
    type: string;
    label: string;
    icon: string;
    color: string;
    description?: string;
    sections: any[];
  }) =>
    requestApi.post('/admin/schemas', data),

  updateSchema: (type: string, schema: any) =>
    requestApi.put(`/admin/schemas/${type}`, schema),

  publishSchema: (type: string) =>
    requestApi.post(`/admin/schemas/${type}/publish`),

  archiveSchema: (type: string) =>
    requestApi.post(`/admin/schemas/${type}/archive`),

  getSchemaVersions: (id: string) =>
    requestApi.get(`/admin/schemas/${id}/versions`),

  rollbackSchema: (id: string, version: number) =>
    requestApi.post(`/admin/schemas/${id}/rollback/${version}`),

  createSchemaVariant: (id: string, data: {
    variant_name: string;
    rollout_percentage: number;
  }) =>
    requestApi.post(`/admin/schemas/${id}/variants`, data),

  validateSchema: (schema: any) =>
    requestApi.post(`/schemas/${schema.type}/validate`, { schema }),
}

// Community Links API Methods (Sprint 15 - Fractal Community Model)
export const communityLinksService = {
  getLinks: (communityId: string, status?: string) =>
    communityApi.get(`/communities/${communityId}/links`, { params: status ? { status } : undefined }),

  proposeLink: (communityId: string, data: {
    target_community_id: string;
    link_type?: 'sister' | 'parent_child' | 'split_origin';
    trust_carry_factor?: number;
    show_in_sister_feeds?: boolean;
  }) =>
    communityApi.post(`/communities/${communityId}/links`, data),

  approveLink: (communityId: string, linkId: string) =>
    communityApi.put(`/communities/${communityId}/links/${linkId}`, { action: 'approve' }),

  updateLink: (communityId: string, linkId: string, data: {
    trust_carry_factor?: number;
    show_in_sister_feeds?: boolean;
  }) =>
    communityApi.put(`/communities/${communityId}/links/${linkId}`, data),

  removeLink: (communityId: string, linkId: string) =>
    communityApi.delete(`/communities/${communityId}/links/${linkId}`),
}

// Request Service API Methods
export interface InventoryItem {
  id: string;
  owner_user_id: string | null;
  owner_community_id: string | null;
  name: string;
  description: string | null;
  category: string;
  condition: string | null;
  status: 'available' | 'unavailable';
  shared_with: { id: string; name: string }[];
  owner?: { id: string; name: string };
}
export interface InventoryItemInput {
  name: string; description?: string | null; category: string; condition?: string | null;
  owner_community_id?: string;
}
export interface BorrowInput {
  community_id: string; duration_days: number; return_date?: string; description?: string;
}
export interface IncomingAsk {
  id: string; title: string; requester_name: string; description?: string;
  payload?: { duration_days?: number };
}
export const inventoryService = {
  askToBorrow: (id: string, data: BorrowInput) => requestApi.post<{ id: string }>(`/requests/inventory/items/${id}/borrow`, data),
  incomingAsks: () => requestApi.get<{ asks: IncomingAsk[] }>('/requests/inventory/asks/incoming'),
  listMine: () => requestApi.get<{ items: InventoryItem[] }>('/requests/inventory/mine'),
  listForCommunity: (id: string) => requestApi.get<{ community_owned: InventoryItem[]; shared_by_members: InventoryItem[] }>(`/requests/inventory/community/${id}`),
  getVisible: (id: string) => requestApi.get<InventoryItem>(`/requests/inventory/items/${id}`),
  create: (data: InventoryItemInput) => requestApi.post<InventoryItem>('/requests/inventory/items', data),
  update: (id: string, data: Partial<Omit<InventoryItemInput, 'owner_community_id'>> & { status?: 'available' | 'unavailable' }) => requestApi.patch<InventoryItem>(`/requests/inventory/items/${id}`, data),
  remove: (id: string) => requestApi.delete(`/requests/inventory/items/${id}`),
  replaceShares: (id: string, communityIds: string[]) => requestApi.put<{ shared_with: {id: string; name: string}[] }>(`/requests/inventory/items/${id}/shares`, { community_ids: communityIds }),
};

/**
 * Sprint 153 (ADR-111, R3): the context that allows a connection path or trust card. request-service
 * resolves the other party from it and answers the no-path response when the caller is not in it.
 */
export type PathContext =
  | { kind: 'match'; requestId: string; matchId: string }
  | { kind: 'provider-offer'; requestId: string; offerId: string }
  | { kind: 'request'; requestId: string; communityId?: string }
  | { kind: 'provider'; providerId: string }

export function pathContextRoute(context: PathContext, kind: 'path' | 'trust-card'): string {
  const id = encodeURIComponent
  switch (context.kind) {
    case 'match':
      return `/requests/${id(context.requestId)}/matches/${id(context.matchId)}/${kind}`
    case 'provider-offer':
      return `/requests/${id(context.requestId)}/provider-offers/${id(context.offerId)}/${kind}`
    case 'request':
      // communityId: the community page showing the card, so the scope matches it (BUG-098-001).
      return `/requests/${id(context.requestId)}/${kind}${context.communityId ? `?community_id=${id(context.communityId)}` : ''}`
    case 'provider':
      return `/providers/${id(context.providerId)}/${kind}`
  }
}

export const pathContextService = {
  getPath: (context: PathContext) => requestApi.get(pathContextRoute(context, 'path')),
  getTrustCard: (context: PathContext) => requestApi.get(pathContextRoute(context, 'trust-card')),
}

export const requestService = {
  // UI Schemas (Server-Driven UI)
  getSchemas: () =>
    requestApi.get('/schemas'),

  getSchema: (type: string) =>
    requestApi.get(`/schemas/${type}`),

  // Help Requests
  getRequests: (params?: { community_id?: string; status?: string; type?: string; requester_id?: string; limit?: number; offset?: number; include_admin_notes?: boolean }) =>
    requestApi.get('/requests', { params }),

  // Day 7: Curated feed with match scores. Sprint 85/86 / ADR-066: view='home' returns the
  // decisions+requests union; view='community' returns the requests+activity+story union (no
  // decision band). Both yield { items: UnifiedFeedItem[] }; absent view keeps the legacy shape.
  getCuratedRequests: (params?: { minScore?: number; limit?: number; community_id?: string; trust_distance?: string; request_type?: string; view?: 'home' | 'community' }) =>
    requestApi.get('/requests/curated', { params }),

  // Sprint 107 / BUG-023: canonical list of open asks the member offered on and awaits a requester
  // response for. Home preview and Helping use the same backend predicate.
  getOfferedAwaiting: () =>
    requestApi.get('/requests/offered-awaiting'),

  // Sprint 89 / ADR-068: the community's weekly help-loop pulse for the warm Home hero.
  // Members-only (server gates on JWT communities). Envelope already unwrapped → read res.data.
  getCommunityPulse: (communityId: string) =>
    requestApi.get(`/requests/community/${communityId}/pulse`),

  // Sprint 100 / F2: the reachable, read-only list behind the pulse "N open asks across the
  // community" row — every open + unexpired ask in the community (own + already-offered included),
  // same predicate as the pulse count so rows === count. Members-only. → { items, count }.
  getCommunityOpenAsks: (communityId: string) =>
    requestApi.get(`/requests/community/${communityId}/open-asks`),

  // Sprint 90 / ADR-069: resolved retention windows + the member's own held/forgotten counts.
  // Backs the "What Karmyq remembers" transparency page. Members-only when community-scoped.
  getRetentionPolicy: (communityId?: string) =>
    requestApi.get('/requests/retention-policy', {
      params: communityId ? { communityId } : undefined,
    }),

  getRequest: (id: string) =>
    requestApi.get(`/requests/${id}`),

  // Sprint 116 / ADR-084 — reciprocal, request/offer-scoped relationship context. The server derives
  // both participant IDs from the authorized resource; these never accept a free-form target user.
  // Routes answer 200 (context), 204 (no context → suppress), 403/404 (suppress), or 503 (unavailable).
  getRequestRelationshipContext: (requestId: string) =>
    requestApi.get(`/requests/${encodeURIComponent(requestId)}/relationship-context`),

  getMatchRelationshipContext: (requestId: string, matchId: string) =>
    requestApi.get(`/requests/${encodeURIComponent(requestId)}/matches/${encodeURIComponent(matchId)}/relationship-context`),

  getProviderOfferRelationshipContext: (requestId: string, offerId: string) =>
    requestApi.get(`/requests/${encodeURIComponent(requestId)}/provider-offers/${encodeURIComponent(offerId)}/relationship-context`),

  createRequest: (data: {
    community_id?: string;
    post_to_all_communities?: boolean;
    title?: string;
    description: string;
    type?: string;
    request_type?: string;
    urgency?: string;
    payload?: any;
    requirements?: any;
  }) =>
    requestApi.post('/requests', data),

  updateRequest: (id: string, data: {
    title?: string;
    description?: string;
    // No status: the server derives it (Sprint 135), and PUT answers 400 STATUS_NOT_EDITABLE.
    urgency?: string;
    user_id: string;
  }) =>
    requestApi.put(`/requests/${id}`, data),

  cancelRequest: (id: string, user_id: string) =>
    requestApi.delete(`/requests/${id}`, { data: { user_id } }),

  adminTriageRequest: (id: string, data: {
    community_id: string;
    urgency?: 'urgent' | 'high' | 'medium' | 'low';
    note?: string;
  }) =>
    requestApi.patch(`/requests/${id}/admin-triage`, data),

  // Help Offers
  getOffers: (params?: { community_id?: string; status?: string; type?: string; limit?: number; offset?: number }) =>
    requestApi.get('/offers', { params }),

  getOffer: (id: string) =>
    requestApi.get(`/offers/${id}`),

  createOffer: (data: {
    community_id: string;
    offerer_id: string;
    title: string;
    description: string;
    type: string;
  }) =>
    requestApi.post('/offers', data),

  updateOffer: (id: string, data: {
    title?: string;
    description?: string;
    // No status: an offer's status follows its exchanges (BUG-089).
    user_id: string;
  }) =>
    requestApi.put(`/offers/${id}`, data),

  withdrawOffer: (id: string, user_id: string) =>
    requestApi.delete(`/offers/${id}`, { data: { user_id } }),

  // Matches
  getMatches: (params?: { request_id?: string; offer_id?: string; status?: string; user_id?: string; limit?: number; offset?: number }) =>
    requestApi.get('/matches', { params }),

  getMatch: (id: string) =>
    requestApi.get(`/matches/${id}`),

  // responder_id is optional and, since Sprint 101, ignored by the server — POST /matches derives the
  // responder from the verified JWT identity (ADR-064). Callers may still pass it for back-compat.
  createMatch: (data: {
    request_id: string;
    offer_id?: string;
    responder_id?: string;
    community_id?: string;
  }) =>
    requestApi.post('/matches', data),

  // ADR-064: the server authorizes these actions from the JWT identity, so the
  // client no longer sends a user_id. accept still sends scheduling input.
  acceptMatch: (id: string, travel_time_minutes?: number) =>
    requestApi.put(`/matches/${id}/accept`, { ...(travel_time_minutes !== undefined && { travel_time_minutes }) }),

  rejectMatch: (id: string) =>
    requestApi.put(`/matches/${id}/reject`, {}),

  completeMatch: (id: string) =>
    requestApi.put(`/matches/${id}/complete`, {}),

  // ADR-064: the server authorizes cancel from the JWT identity; no user_id sent.
  cancelMatch: (id: string) =>
    requestApi.delete(`/matches/${id}`),

  // Boost / Urgent / Propose Match (Sprint 36)
  boostRequest: (id: string, data: { community_id: string }) =>
    requestApi.post(`/requests/${id}/boost`, data),

  removeBoost: (id: string, data: { community_id: string }) =>
    requestApi.delete(`/requests/${id}/boost`, { data }),

  markUrgent: (id: string, data: { community_id: string; urgent: boolean }) =>
    requestApi.patch(`/requests/${id}/urgent`, data),

  proposeMatch: (id: string, data: { user_id: string; community_id: string }) =>
    requestApi.post(`/requests/${id}/propose-match`, data),
}

/** The account's address and getting back in (Sprint 164). Links carry a one-time token that only a press sends. */
export const accountService = {
  capabilities: () => api.get<{ reset_password: boolean; confirm_email: boolean }>('/auth/capabilities'),
  requestReset: (email: string) => api.post('/auth/password-reset/request', { email }),
  completeReset: (token: string, password: string) => api.post('/auth/password-reset/complete', { token, password }),
  confirmEmail: (token: string) => api.post('/auth/email/confirm', { token }),
  getEmail: () => api.get<{ email: string; confirmed: boolean }>('/auth/email'),
  resendConfirmation: () => api.post<{ queued: boolean }>('/auth/email/resend'),
  changeEmail: (email: string, password: string) =>
    api.put<{ email: string; confirmed: boolean; queued: boolean }>('/auth/email', { email, password }),
}

// Notification Service API Methods
export const notificationService = {
  /** The off link of an email. The key is all it needs, so it works signed out and on another device. */
  turnEmailOff: (key: string) => notificationApi.post('/notifications/email-off', undefined, { params: { key } }),

  getNotifications: (userId: string, params?: { limit?: number; offset?: number }) =>
    notificationApi.get(`/notifications/${userId}`, { params }),

  getUnreadCount: (userId: string) =>
    notificationApi.get(`/notifications/${userId}/unread-count`),

  markAsRead: (notificationId: string, user_id: string) =>
    notificationApi.put(`/notifications/${notificationId}/read`, { user_id }),

  markAllAsRead: (userId: string) =>
    notificationApi.put(`/notifications/${userId}/read-all`),

  deleteNotification: (notificationId: string, user_id: string) =>
    notificationApi.delete(`/notifications/${notificationId}`, { data: { user_id } }),

  getPreferences: (userId: string) =>
    notificationApi.get(`/notifications/${userId}/preferences`),

  updatePreferences: (userId: string, preferences: {
    in_app_enabled?: boolean;
    push_enabled?: boolean;
    email_enabled?: boolean;
  }) =>
    notificationApi.put(`/notifications/${userId}/preferences`, preferences),

  // SSE connection URL (EventSource does not support custom headers in browsers)
  // We pass the access token as query param and backend derives stream user from JWT.
  getStreamUrl: (token: string) =>
    `${NOTIFICATION_API_URL}/notifications/stream?access_token=${encodeURIComponent(token)}`,
}

// Messaging Service API Methods
// Note: userId is extracted from JWT token on the backend, not passed as parameter
export const messagingService = {
  getConversations: () =>
    messagingApi.get('/conversations'),

  createConversation: (matchId: string, participantIds: string[]) =>
    messagingApi.post('/conversations', {
      match_id: matchId,
      participant_ids: participantIds,
    }),

  getConversation: (conversationId: string) =>
    messagingApi.get(`/conversations/${conversationId}`),

  getMessages: (conversationId: string, params?: { limit?: number; offset?: number }) =>
    messagingApi.get(`/conversations/${conversationId}/messages`, {
      params: params,
    }),

  sendMessage: (conversationId: string, content: string) =>
    messagingApi.post(`/conversations/${conversationId}/messages`, {
      content,
    }),

  getSocketUrl: () => MESSAGING_API_URL,

  getMatchConversation: (matchId: string) =>
    messagingApi.get(`/match/${matchId}`),

  sendMatchMessage: (matchId: string, content: string) =>
    messagingApi.post(`/match/${matchId}/messages`, { content }),

  getMatchUnreadCount: (matchId: string) =>
    messagingApi.get(`/match/${matchId}/unread`),

  markMatchRead: (matchId: string) =>
    messagingApi.put(`/match/${matchId}/read`),
}

// Reputation Service API Methods
export const reputationService = {
  getKarma: (userId: string, communityId?: string) =>
    reputationApi.get(`/reputation/karma/${userId}`, {
      headers: communityId ? { 'X-Community-ID': communityId } : {},
    }),

  getMyKarma: (communityId: string) =>
    reputationApi.get('/reputation/me/karma', {
      params: { community_id: communityId },
    }),

  // Sprint 112 (ADR-082): the canonical self summary. Profile, Home, and My Network consume THIS
  // single read instead of separately combining karma + trust-score + graph-node fields.
  getMyCommunitySummary: (communityId: string) =>
    reputationApi.get('/reputation/me/community-summary', {
      params: { community_id: communityId },
    }),

  getKarmaHistory: (userId: string, params?: { limit?: number; offset?: number }, communityId?: string) =>
    reputationApi.get(`/reputation/history/${userId}`, {
      params,
      headers: communityId ? { 'X-Community-ID': communityId } : {},
    }),

  getTrustScore: (userId: string, communityId?: string) =>
    communityId
      ? reputationApi.get(`/reputation/trust/${userId}/${communityId}`)
      : reputationApi.get(`/reputation/trust/${userId}`),

  getOverallTrustScore: (userId: string) =>
    reputationApi.get(`/reputation/trust/${userId}`),

  getCommunityTrust: (communityId: string) =>
    reputationApi.get(`/reputation/community-trust/${communityId}`, { headers: { 'X-Community-ID': communityId } }),

  getNetworkMetrics: (communityId: string) =>
    reputationApi.get(`/reputation/network-metrics/${communityId}`, { headers: { 'X-Community-ID': communityId } }),

  getLeaderboard: (communityId: string, params?: { limit?: number }) =>
    reputationApi.get(`/reputation/leaderboard/${communityId}`, {
      params,
      headers: { 'X-Community-ID': communityId },
    }),

  submitFeedback: (data: { match_id: string; to_user_id: string; community_id: string; rating: number }) =>
    reputationApi.post('/reputation/feedback', data),

  getTrustConfig: (userId: string, communityId: string) =>
    reputationApi.get(`/reputation/trust-config/${userId}/${communityId}`),

  updateTrustConfig: (userId: string, communityId: string, data: { evolution_enabled: boolean }) =>
    reputationApi.put(`/reputation/trust-config/${userId}/${communityId}`, data),

  getTrustEvolutionHistory: (userId: string, communityId: string, params?: { limit?: number; offset?: number }) =>
    reputationApi.get(`/reputation/trust-config/${userId}/${communityId}/history`, { params }),

  getCommunityEvolutionStatus: (communityId: string) =>
    reputationApi.get(`/reputation/communities/${communityId}/trust-evolution`),

  updateCommunityEvolution: (communityId: string, data: { community_evolution_enabled?: boolean; cross_community_prior?: number }) =>
    reputationApi.put(`/reputation/communities/${communityId}/trust-evolution`, data),

  getCommunityEvolutionSummary: (communityId: string) =>
    reputationApi.get(`/reputation/community/${communityId}/evolution/summary`),

  getCommunityEvolutionHistory: (communityId: string, params?: { limit?: number; offset?: number }) =>
    reputationApi.get(`/reputation/community/${communityId}/evolution/history`, { params }),

  toggleCommunityEvolution: (communityId: string, enabled: boolean) =>
    reputationApi.put(`/reputation/community/${communityId}/evolution/toggle`, { enabled }),

  getGlobalEvolutionSetting: (userId: string) =>
    reputationApi.get(`/reputation/users/${userId}/evolution-global`),

  setGlobalEvolutionSetting: (userId: string, enabled: boolean) =>
    reputationApi.put(`/reputation/users/${userId}/evolution-global`, { global_evolution_enabled: enabled }),

  getEffectiveParams: (userId: string, communityId: string) =>
    reputationApi.get(`/reputation/users/${userId}/effective-params?communityId=${communityId}`),
}

// User Settings API Methods (Auth Service)
export const userSettingsService = {
  getPrivacySettings: () =>
    api.get('/users/me/settings'),

  updatePrivacySettings: (settings: { show_my_karma_to_me?: boolean; share_skills_with_communities?: boolean }) =>
    api.patch('/users/me/settings', settings),

  getRequestTypePreferences: () =>
    api.get('/preferences/request-types'),

  updateRequestTypePreference: (data: { request_type: string; subscribed: boolean }) =>
    api.post('/preferences/request-types', data),

  bulkUpdatePreferences: (preferences: Array<{ request_type: string; subscribed: boolean }>) =>
    api.put('/preferences/request-types/bulk', { preferences }),

  getInterests: () =>
    api.get('/preferences/interests'),

  addInterest: (data: { interest_type: string; interest_value: string }) =>
    api.post('/preferences/interests', data),

  removeInterest: (id: string) =>
    api.delete(`/preferences/interests/${id}`),
}

// Platform role (Auth Service, Sprint 141, ADR-105). Resolves `{ data: { platformAdmin: boolean } }` after the
// interceptor unwraps the envelope. A UI hint only: every platform surface re-checks the grant live.
export const platformRoleService = {
  get: () => api.get('/users/me/platform-role'),
}

export type FoundingCircleStatus = 'new' | 'reviewed' | 'contacted' | 'archived'

export const foundingCircleAdminService = {
  listSubmissions: (params?: { status?: FoundingCircleStatus; limit?: number; offset?: number }) =>
    api.get('/founding-circle/submissions', { params }),

  updateSubmissionStatus: (id: string, status: FoundingCircleStatus) =>
    api.patch(`/founding-circle/submissions/${encodeURIComponent(id)}/status`, { status }),
}

// Feed API Methods (served by request-service)
export const feedService = {
  getFeed: (params?: { limit?: number; offset?: number }, communityId?: string) =>
    requestApi.get('/requests/feed', {
      params,
      headers: communityId ? { 'X-Community-ID': communityId } : {},
    }),

  dismissItem: (feedItemId: string, communityId?: string) =>
    requestApi.post(`/requests/feed/dismiss/${feedItemId}`, {}, {
      headers: communityId ? { 'X-Community-ID': communityId } : {},
    }),

  getPreferences: () =>
    requestApi.get('/requests/feed/preferences'),

  updatePreferences: (preferences: {
    show_community_activity?: boolean;
    show_open_requests?: boolean;
    show_completed_exchanges?: boolean;
    suggest_adjacent_requests?: boolean;
    exploration_level?: 'conservative' | 'balanced' | 'adventurous';
    show_explanations?: boolean;
    show_broader_stories?: boolean;
    allow_public_featuring?: boolean;
  }) =>
    requestApi.put('/requests/feed/preferences', preferences),
}

// Social Graph API Methods
export const socialGraphService = {
  generateInvitationCode: (communityId?: string) =>
    socialGraphApi.post('/invitations/generate', {}, {
      headers: communityId ? { 'X-Community-ID': communityId } : {},
    }),

  validateInvitationCode: (invitationCode: string) =>
    axios.get(buildValidateInvitationUrl(SOCIAL_GRAPH_API_URL, invitationCode.trim())),

  acceptInvitationCode: (invitationCode: string) =>
    socialGraphApi.post('/invitations/accept', { invitation_code: invitationCode.trim() }),

  getInvitations: (communityId?: string) =>
    socialGraphApi.get('/invitations', {
      headers: communityId ? { 'X-Community-ID': communityId } : {},
    }),

  getInviterStats: () =>
    socialGraphApi.get('/invitations/stats'),

  // Sprint 153 (ADR-111, R3): connection paths and trust cards are no longer read from social-graph
  // by target person. Use pathContextService below, keyed by the context that allows them.

  // (Sprint 98 BUG-098-006: the unused getNetwork() wrapper for the legacy /network
  // endpoint was removed — all trust-graph surfaces use getTrustGraph* below.)

  getTrustGraph: (communityId: string, center?: string) =>
    socialGraphApi.get(`/trust/graph/${encodeURIComponent(communityId)}${center ? `?center=${encodeURIComponent(center)}` : ''}`),

  getFullCommunityGraph: (communityId: string) =>
    socialGraphApi.get(`/trust/graph/${encodeURIComponent(communityId)}/full`),

  // Sprint 79 dropped click-to-recenter; the aggregate graph is always the
  // calling user's own ego-network across their communities (no ?center=).
  getTrustGraphAggregate: () =>
    socialGraphApi.get(`/trust/graph`),

  // Inter-community depth graph: the caller's communities as nodes, with organic
  // and fission-lineage links. Callers read `res.data` (interceptor unwraps the envelope).
  getCommunityGraph: () =>
    socialGraphApi.get('/trust/communities'),

  // Sprint 111 / ADR-081 — privacy-scoped recursive ego-neighborhood for the /network explorer.
  // depth 1–3; optional communityId scopes to a single shared community. Read `res.data`; nodes carry
  // `degrees_of_separation` and the response includes `meta: { depth, truncated }`.
  getNeighborhood: (userId: string, options: { depth: 1 | 2 | 3; communityId?: string }) =>
    socialGraphApi.get(`/trust/neighborhood/${encodeURIComponent(userId)}`, {
      params: { depth: options.depth, communityId: options.communityId },
    }),

  // Sprint 90 / ADR-070 — the caller's relationship memory in a community: activeCount + fading[] +
  // nearlyForgotten[] (each with decayTier). Backs the profile Memory section. Read `res.data`.
  getRelationshipMemory: (communityId: string) =>
    socialGraphApi.get(`/trust/me/memory?communityId=${encodeURIComponent(communityId)}`),

  // Nearly-forgotten bonds for the re-warming nudge (decayTier === 'nearly_forgotten').
  getFadingRelationships: (communityId: string) =>
    socialGraphApi.get(`/trust/relationships/fading?communityId=${encodeURIComponent(communityId)}`),
}

export const providerService = {
  listProviders: (params?: { service_type?: string; limit?: number; offset?: number }) =>
    requestApi.get('/providers', { params }),

  getMyProviders: () =>
    requestApi.get('/providers/my'),

  getProvider: (id: string) =>
    requestApi.get(`/providers/${id}`),

  /**
   * Providers reachable through one community (Sprint 125 / ADR-095).
   *
   * NOT `/communities/:id/providers` — that prefix is routed to community-service by nginx and
   * would never reach request-service. Returns `[]` for a community that has not enabled provider
   * services, and 403 if the caller is not an active member.
   */
  getCommunityProviders: (
    communityId: string,
    params?: { limit?: number; offset?: number }
  ) => requestApi.get(`/providers/community/${communityId}`, { params }),

  createProvider: (data: any) =>
    requestApi.post('/providers', data),

  updateProvider: (id: string, data: any) =>
    requestApi.put(`/providers/${id}`, data),

  deleteProvider: (id: string) =>
    requestApi.delete(`/providers/${id}`),

  getProviderTrust: (id: string) =>
    reputationApi.get(`/reputation/provider-trust/${id}`),

  getProviderReviews: (id: string) =>
    reputationApi.get(`/reputation/provider-reviews/${id}`),

  submitReview: (data: any) =>
    reputationApi.post('/reputation/provider-reviews', data),

  updateAvailability: (providerId: string, isAvailable: boolean) =>
    requestApi.patch(`/providers/${providerId}/availability`, { is_available: isAvailable }),
}

// Dibs API Methods (Sprint 42)
export const dibsService = {
  getDibsCandidate: (requestId: string, requestType?: string) =>
    requestApi.get(`/requests/${requestId}/dibs-candidate${requestType ? `?type=${requestType}` : ''}`),

  sendDibs: (requestId: string, providerUserId: string) =>
    requestApi.post(`/requests/${requestId}/dibs`, { provider_user_id: providerUserId }),

  getPendingDibsForProvider: () =>
    requestApi.get('/requests/dibs/pending-for-provider'),

  acceptDibs: (dibsId: string) =>
    requestApi.put(`/requests/dibs/${dibsId}/accept`),

  declineDibs: (dibsId: string) =>
    requestApi.put(`/requests/dibs/${dibsId}/decline`),
}

export const collectiveService = {
  listCollectives: (params?: { service_type?: string; limit?: number; offset?: number }) =>
    requestApi.get('/collectives', { params }),

  getMyCollectives: () =>
    requestApi.get('/collectives/my'),

  getCollective: (id: string) =>
    requestApi.get(`/collectives/${id}`),

  createCollective: (data: any) =>
    requestApi.post('/collectives', data),

  updateCollective: (id: string, data: any) =>
    requestApi.put(`/collectives/${id}`, data),

  deleteCollective: (id: string) =>
    requestApi.delete(`/collectives/${id}`),

  joinCollective: (id: string, providerId?: string) =>
    requestApi.post(`/collectives/${id}/members`, providerId ? { provider_id: providerId } : {}),

  leaveCollective: (id: string, providerId: string) =>
    requestApi.delete(`/collectives/${id}/members/${providerId}`),

  linkCommunity: (id: string, communityId: string) =>
    requestApi.post(`/collectives/${id}/communities`, { community_id: communityId }),

  unlinkCommunity: (id: string, communityId: string) =>
    requestApi.delete(`/collectives/${id}/communities/${communityId}`),

  getCollectiveStats: (id: string) =>
    requestApi.get(`/collectives/${id}/stats`),

  listCollectivesByCommunity: (communityId: string) =>
    requestApi.get('/collectives', { params: { community_id: communityId } }),

  discoverCollectives: (params?: { unlinked_from?: string; limit?: number }) =>
    requestApi.get('/collectives', { params }),
}

export interface MemberSkill {
  tag_id: string; label: string; skill_slug: string | null
  // ADR-100 vouches: active vouch count, whether you vouched, whether a completed match lets you vouch.
  endorsement_count?: number; endorsed_by_me?: boolean; can_endorse?: boolean
}
export interface SkillDirectoryEntry { skill_key: string; label: string; member_count: number }
export interface SkillSearchMember { user_id: string; name: string; skills: Array<{ tag_id: string; label: string }> }

export const skillsService = {
  getUserSkills: (userId: string) => api.get<MemberSkill[]>(`/auth/skills/users/${userId}`),
  getCommunitySkillDirectory: (communityId: string) => api.get<SkillDirectoryEntry[]>(`/auth/skills/communities/${communityId}`),
  searchCommunitySkills: (communityId: string, skill: string) =>
    api.get<SkillSearchMember[]>(`/auth/skills/communities/${communityId}/search`, { params: { skill } }),
  endorse: (tagId: string) => api.post('/auth/skills/endorsements', { tag_id: tagId }),
  withdrawEndorsement: (tagId: string) => api.delete(`/auth/skills/endorsements/${tagId}`),
}

export const trustQuestionsService = {
  list: () => communityApi.get('/communities/trust-questions'),
  createQuestion: (data: { slug: string; question_text: string; subtext?: string; display_order: number }) =>
    communityApi.post('/communities/trust-questions', data),
  updateQuestion: (id: string, data: Partial<{ question_text: string; subtext: string; display_order: number; active: boolean }>) =>
    communityApi.put(`/communities/trust-questions/${id}`, data),
  deleteQuestion: (id: string) =>
    communityApi.delete(`/communities/trust-questions/${id}`),
  createChoice: (questionId: string, data: { value: string; label: string; description?: string; config_delta: object; display_order: number }) =>
    communityApi.post(`/communities/trust-questions/${questionId}/choices`, data),
  updateChoice: (questionId: string, choiceId: string, data: object) =>
    communityApi.put(`/communities/trust-questions/${questionId}/choices/${choiceId}`, data),
  deleteChoice: (questionId: string, choiceId: string) =>
    communityApi.delete(`/communities/trust-questions/${questionId}/choices/${choiceId}`),
}

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import Link from 'next/link';
import { api, communityService, refreshAuthSession, socialGraphService } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { setAuthSession, beginArrival, clearAuthSession, getAuthSessionGeneration, ARRIVAL_KEY } from '@/lib/session';
import { decodeJwtPayload } from '@/lib/jwt';

interface InvitationInfo {
  inviter_name: string;
  community_name: string;
  community_id: string;
}

interface SelectedAccount { id: string; name: string; email: string; generation: string }
interface AcceptedInvitation { community_id: string; inviter_id?: string; already_member?: boolean }
type Recovery = 'none' | 'refused' | 'retry' | 'refresh' | 'uncertain' | 'member' | 'signin';

function selectedAccount(): SelectedAccount | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = localStorage.getItem('token');
    const payload = token ? decodeJwtPayload(token) : null;
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    const generation = getAuthSessionGeneration();
    if (!generation || payload?.sessionMode === 'demo_read_only' || !user?.id || user.id !== payload?.userId) return null;
    return { id: user.id, name: user.name || 'this account', email: user.email || '', generation };
  } catch { return null; }
}

const unavailable = 'This invitation cannot be used. Ask the person who invited you for a new link.';

/**
 * Sprint 118 (ADR-085) — invitation is the celebrated join path. This page IS the landing: the
 * inviter and community are the context, and account creation happens inside it. Success hands the
 * invitation-bond context to the /welcome arrival moment via sessionStorage (`karmyq_arrival`) —
 * the bond is provenance from the funnel, never a manufactured trust edge.
 */
export default function InviteAcceptance() {
  const { code } = useRouter().query;
  const normalized = code === undefined ? null : typeof code === 'string' ? code.trim() : '';
  return <InvitationFlow key={normalized ?? 'pending'} code={normalized} />;
}

function InvitationFlow({ code }: { code: string | null }) {
  const router = useRouter();

  const [invitationInfo, setInvitationInfo] = useState<InvitationInfo | null>(null);
  const [validating, setValidating] = useState(true);
  const [validationError, setValidationError] = useState('');
  const [previewRetryable, setPreviewRetryable] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [account, setAccount] = useState<SelectedAccount | null>(null);
  const [accountCreated, setAccountCreated] = useState(false);
  const [recovery, setRecovery] = useState<Recovery>('none');
  const [confirmed, setConfirmed] = useState<AcceptedInvitation | null>(null);
  // Sprint 153 (BUG-113): membership confirmed by the membership read after a lost acceptance response.
  const [membershipConfirmed, setMembershipConfirmed] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const busy = useRef(false);
  const mounted = useRef(false);
  const invitationCode = typeof code === 'string' ? code.trim() : '';
  const currentCode = useRef(invitationCode);
  currentCode.current = invitationCode;
  const signInHref = `/login?returnTo=${encodeURIComponent(`/invite/${encodeURIComponent(invitationCode)}`)}`;

  useEffect(() => {
    mounted.current = true;
    setAccount(selectedAccount());
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [retryAt]);

  function isCurrent(identity: SelectedAccount, operationCode: string): boolean {
    const current = selectedAccount();
    return mounted.current && currentCode.current === operationCode
      && current?.id === identity.id && current.generation === identity.generation;
  }

  function showChangedAccount(identity: SelectedAccount) {
    setAccount(identity); setAccountCreated(false); setConfirmed(null); setRecovery('none'); setRetryAt(0);
    sessionStorage.removeItem(ARRIVAL_KEY);
    setError('The selected account changed. Confirm the account shown before continuing.');
  }

  async function withAccount(action: (identity: SelectedAccount, operationCode: string) => Promise<void>) {
    if (busy.current) return;
    const identity = selectedAccount();
    if (!identity) { setRecovery('signin'); setError('Your session has expired. Sign in again to continue.'); return; }
    if (identity.id !== account?.id || identity.generation !== account.generation) {
      showChangedAccount(identity); return;
    }
    busy.current = true; setLoading(true); setError('');
    try { await action(identity, invitationCode); }
    finally { busy.current = false; if (mounted.current) setLoading(false); }
  }

  async function finishAdmission(result: AcceptedInvitation, identity: SelectedAccount, operationCode: string) {
    try {
      const fresh = await refreshAuthSession({ afterPending: true });
      if (!isCurrent(identity, operationCode) || fresh.userId !== identity.id) return;
      if (result.already_member) {
        router.push(`/communities/${result.community_id}`);
      } else {
        beginArrival({ path: 'invite', userId: identity.id, inviterId: result.inviter_id,
          inviterName: invitationInfo?.inviter_name, communityId: result.community_id,
          communityName: invitationInfo?.community_name });
        router.push('/welcome');
      }
    } catch {
      if (!isCurrent(identity, operationCode)) return;
      setRecovery('refresh'); setError("We couldn't refresh your session. Try again to continue.");
    }
  }

  async function checkMembership(identity: SelectedAccount, operationCode: string) {
    setRecovery('uncertain');
    try {
      const fresh = await refreshAuthSession();
      if (!isCurrent(identity, operationCode) || fresh.userId !== identity.id) return;
      const response = await communityService.getMyCommunities(identity.id);
      if (!isCurrent(identity, operationCode)) return;
      if (!Array.isArray(response.data?.communities)) throw new Error('Invalid membership response');
      if (response.data.communities.some((community: { id: string }) => community.id === invitationInfo?.community_id)) {
        setMembershipConfirmed(true);
        setRecovery('member'); setError('Your active membership is confirmed. Open the community to continue.');
      } else {
        setError("We couldn't confirm an active membership in this community. You can check again or explore communities.");
      }
    } catch {
      if (isCurrent(identity, operationCode)) setError("We couldn't confirm whether you joined. Check membership again or sign in to continue.");
    }
  }

  async function accept(identity: SelectedAccount, operationCode: string, createdHere = accountCreated) {
    let response;
    try {
      try { response = await socialGraphService.acceptInvitationCode(operationCode); }
      catch (err: any) {
        if (!isCurrent(identity, operationCode)) return;
        if (err.response?.status !== 401) throw err;
        try { await refreshAuthSession(); }
        catch { if (isCurrent(identity, operationCode)) { setRecovery('signin'); setError('Your session has expired. Sign in again to continue.'); } return; }
        if (!isCurrent(identity, operationCode)) return;
        response = await socialGraphService.acceptInvitationCode(operationCode);
      }
    } catch (err: any) {
      if (!isCurrent(identity, operationCode)) return;
      const status = err.response?.status;
      const reason = err.response?.data?.error;
      if (status === 401) { setRecovery('signin'); setError('Your session has expired. Sign in again to continue.'); return; }
      if (!status || status >= 500 && reason !== 'ADMISSION_RETRY') { await checkMembership(identity, operationCode); return; }
      const retryable = status === 429 || status === 409 && reason === 'CONFLICT' || status === 503 && reason === 'ADMISSION_RETRY';
      setRecovery(retryable ? 'retry' : 'refused');
      if (status === 429) {
        const seconds = Number(err.response?.headers?.['retry-after']);
        setNow(Date.now()); setRetryAt(Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 900) * 1000);
      } else setRetryAt(0);
      setError(reason === 'INVITATION_UNAVAILABLE' ? unavailable
        : reason === 'COMMUNITY_FULL' ? (createdHere
          ? "This community is full. Your account is ready, but you haven't joined this community."
          : "This community is full. You haven't joined this community.")
        : status === 403 ? 'This demo session is read-only. Create an account or sign in to use an invitation.'
        : getErrorMessage(err, 'We could not use this invitation. Explore communities or ask for another link.'));
      return;
    }
    if (!isCurrent(identity, operationCode)) return;
    setConfirmed(response.data); setRecovery('refresh');
    await finishAdmission(response.data, identity, operationCode);
  }

  // Validate invitation code on mount
  useEffect(() => {
    if (code === null) return; // Pages Router has not supplied its route parameter yet.
    if (!invitationCode) { setValidationError(unavailable); setValidating(false); return; }
    let cancelled = false;

    async function validateCode() {
      setValidating(true);
      setValidationError('');
      setPreviewRetryable(false);

      try {
        const response = await socialGraphService.validateInvitationCode(invitationCode);
        if (!cancelled) { setInvitationInfo(response.data.data); setRetryAt(0); }
      } catch (err: any) {
        if (!cancelled) {
          const status = err.response?.status;
          const transient = !status || status === 429 || status >= 500;
          setPreviewRetryable(transient);
          setValidationError(status === 429 ? 'Too many invitation previews. Please wait before trying this link again.'
            : transient ? "We couldn't check this invitation. Try this link again." : unavailable);
          if (status === 429) {
            const seconds = Number(err.response?.headers?.['retry-after']);
            setNow(Date.now()); setRetryAt(Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 900) * 1000);
          } else setRetryAt(0);
        }
      } finally {
        if (!cancelled) setValidating(false);
      }
    }

    validateCode();
    return () => { cancelled = true; };
  }, [code, invitationCode, previewAttempt]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current || accountCreated || account) return;
    const existing = selectedAccount();
    if (existing) { showChangedAccount(existing); return; }
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    if (!code || typeof code !== 'string') {
      setError('Invalid invitation code');
      return;
    }

    const beforeRegistration = getAuthSessionGeneration();
    const operationCode = invitationCode;
    busy.current = true;
    setLoading(true);

    try {
      // Register the user
      const registerResponse = await api.post('/auth/register', {
        name: formData.name,
        email: formData.email,
        password: formData.password,
      });

      if (!mounted.current || currentCode.current !== operationCode || getAuthSessionGeneration() !== beforeRegistration) return;
      setAuthSession(registerResponse.data);
      setAccountCreated(true);
      setFormData({ name: '', email: '', password: '', confirmPassword: '' });
      const identity = selectedAccount();
      setAccount(identity);
      if (identity) await accept(identity, operationCode, true);
    } catch (err: any) {
      if (mounted.current && currentCode.current === operationCode && getAuthSessionGeneration() === beforeRegistration) setError(getErrorMessage(err, 'Registration failed'));
    } finally {
      busy.current = false;
      if (mounted.current) setLoading(false);
    }
  };

  // Loading state
  if (validating) {
    return (
      <>
        <Head>
          <title>Join Karmyq</title>
        </Head>
        <div className="min-h-screen bg-gradient-to-b from-primary-light to-surface-raised flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-surface-raised rounded-lg shadow-lg p-8">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-text-muted">Validating invitation...</p>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Error state
  if (validationError) {
    return (
      <>
        <Head>
          <title>Invalid Invitation - Karmyq</title>
        </Head>
        <div className="min-h-screen bg-gradient-to-b from-primary-light to-surface-raised flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-surface-raised rounded-lg shadow-lg p-8">
            <div className="text-center">
              <svg className="w-16 h-16 text-error mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h1 className="text-2xl font-bold text-text mb-2">{previewRetryable ? 'Unable to check invitation' : 'Invalid Invitation'}</h1>
              <p className="text-text-muted mb-6">{validationError}</p>
              {previewRetryable && <button disabled={now < retryAt} onClick={() => setPreviewAttempt(value => value + 1)}
                className="btn-primary block mx-auto mb-4">Try this link again</button>}
              <Link href={signInHref} className="text-primary hover:underline">Sign in</Link>
              <button onClick={() => router.push('/communities?welcome=true')} className="block mx-auto mt-4 text-primary">Explore communities</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // The landing: the invitation IS the page — community + inviter context first, account form inside.
  return (
    <>
      <Head>
        <title>Join {invitationInfo?.community_name || 'Karmyq'}</title>
      </Head>
      <div className="min-h-screen bg-gradient-to-b from-primary-light to-surface-raised flex items-center justify-center px-4 py-10">
        <div className="max-w-lg w-full">
          {/* Context hero — who is bringing you in, and to where */}
          <div className="text-center mb-8">
            <div className="mx-auto mb-4 w-14 h-14 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white text-xl font-semibold">
              {invitationInfo?.inviter_name?.charAt(0).toUpperCase() || '✦'}
            </div>
            <h1 className="text-3xl font-bold font-serif text-text mb-2">
              <span className="text-primary">{invitationInfo?.inviter_name}</span> invited you to
              join <span className="text-accent">{invitationInfo?.community_name}</span>
            </h1>
            <p className="text-text-muted">
              A community of neighbours who help each other. Your invitation is where your story
              here begins.
            </p>
          </div>

          <div className="bg-surface-raised rounded-xl shadow-lg border border-border p-8">
            <h2 className="text-lg font-semibold text-text mb-1">{confirmed
              ? confirmed.already_member ? "You're already a member" : 'You joined the community'
              : accountCreated ? 'Your account is ready' : account ? 'Use your account' : 'Create your account'}</h2>
            <p className="text-sm text-text-muted mb-6">
              You&apos;ll arrive in {invitationInfo?.community_name} with{' '}
              {invitationInfo?.inviter_name} at your side.
            </p>

            {error && (
              <div role="alert" className="bg-error-light border border-error/20 text-error px-4 py-3 rounded mb-4">
                {error}
              </div>
            )}

            {account && recovery === 'none' && !accountCreated && <button disabled={loading}
              onClick={() => withAccount(accept)} className="btn-primary w-full">
              Continue as {account.name} ({account.email})
            </button>}
            {recovery === 'retry' && <button disabled={loading || now < retryAt}
              onClick={() => withAccount(accept)} className="btn-primary w-full">Try invitation again</button>}
            {recovery === 'refresh' && confirmed && <button disabled={loading}
              onClick={() => withAccount((identity, operationCode) => finishAdmission(confirmed, identity, operationCode))}
              className="btn-primary w-full">Try refreshing again</button>}
            {recovery === 'uncertain' && <button disabled={loading}
              onClick={() => withAccount(checkMembership)} className="btn-primary w-full">Check membership again</button>}
            {recovery === 'member' && <button disabled={loading}
              onClick={() => withAccount(async () => { router.push(`/communities/${invitationInfo?.community_id}`); })}
              className="btn-primary w-full">Open community</button>}
            {recovery !== 'none' && <div className="space-y-4 mt-4">
              <Link href={confirmed || membershipConfirmed ? '/login' : signInHref} className="block text-primary">Sign in again</Link>
              <button disabled={loading} onClick={() => router.push('/communities?welcome=true')}
                className="text-primary">Explore communities</button>
            </div>}
            {account && <button disabled={loading} className="block mt-4 text-primary" onClick={() => {
              if (busy.current) return;
              clearAuthSession(); sessionStorage.removeItem(ARRIVAL_KEY);
              setAccount(null); setAccountCreated(false); setConfirmed(null); setMembershipConfirmed(false); setRecovery('none'); setError(''); setRetryAt(0);
              // Providers cache identity on mount. Reload the same invitation after clearing it.
              window.location.reload();
            }}>Use a different account</button>}

            {!account && !accountCreated && <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="invite-name" className="block text-sm font-medium text-text mb-2">
                  Full Name
                </label>
                <input
                  id="invite-name"
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  placeholder="John Doe"
                />
              </div>

              <div>
                <label htmlFor="invite-email" className="block text-sm font-medium text-text mb-2">
                  Email Address
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  placeholder="john@example.com"
                />
              </div>

              <div>
                <label htmlFor="invite-password" className="block text-sm font-medium text-text mb-2">
                  Password
                </label>
                <input
                  id="invite-password"
                  type="password"
                  required
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  placeholder="At least 8 characters"
                />
              </div>

              <div>
                <label htmlFor="invite-confirm-password" className="block text-sm font-medium text-text mb-2">
                  Confirm Password
                </label>
                <input
                  id="invite-confirm-password"
                  type="password"
                  required
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  className="w-full px-4 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  placeholder="Re-enter your password"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-primary to-accent text-white rounded-lg hover:from-primary-dark hover:to-accent-dark transition disabled:opacity-50 font-medium"
              >
                {loading ? 'Creating Account...' : `Join ${invitationInfo?.community_name || 'the community'}`}
              </button>
            </form>}

            <div className="mt-6 pt-6 border-t border-border">
              <p className="text-center text-sm text-text-muted">
                By creating an account, you agree to our{' '}
                <Link href="/terms" className="text-primary hover:underline">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link href="/privacy" className="text-primary hover:underline">
                  Privacy Policy
                </Link>
              </p>
            </div>

            <p className="text-center mt-4 text-text-muted">
              Already have an account?{' '}
              <Link href={signInHref} className="text-primary hover:underline font-medium">
                Login
              </Link>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

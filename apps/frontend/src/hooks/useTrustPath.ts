import { useEffect, useState } from 'react';
import { pathContextService, type PathContext } from '../lib/api';
import { TrustPath } from '../components/TrustPathBadge';

interface UseTrustPathOptions {
  enabled?: boolean; // Set to false to disable automatic fetching
}

/**
 * Fetch the connection path for a context (Sprint 153, ADR-111, R3).
 *
 * A path is shown only where a context allows it: a match or provider offer, a readable open request,
 * or a provider profile. request-service resolves the other party from the context and answers the
 * no-path response when the caller is not in it, so a null context fetches nothing.
 *
 * @param context - The context to read the path in, or null for none
 * @param options - Configuration options
 * @returns Trust path data, loading state, and error
 */
export function useTrustPath(context: PathContext | null | undefined, options: UseTrustPathOptions = {}) {
  const [trustPath, setTrustPath] = useState<TrustPath | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { enabled = true } = options;
  const contextKey = context ? JSON.stringify(context) : null;

  useEffect(() => {
    if (!context || !enabled) {
      setTrustPath(null);
      return;
    }

    let cancelled = false;
    const current = context;

    async function fetchTrustPath() {
      setLoading(true);
      setError(null);

      try {
        const response = await pathContextService.getPath(current);
        if (!cancelled) setTrustPath(response.data);
      } catch (err: any) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Failed to fetch trust path');
          setTrustPath(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchTrustPath();

    return () => {
      cancelled = true;
    };
    // contextKey stands for the context's value, so a new object with the same ids does not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextKey, enabled]);

  return { trustPath, loading, error };
}

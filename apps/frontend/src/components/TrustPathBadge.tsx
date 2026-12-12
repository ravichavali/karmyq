import React from 'react';
import type { DecayTier } from '@karmyq/shared/trust/decayTier';

// Sprint 90 / ADR-070 — the shared relationship face fades by decayTier. Human-readable labels are
// shown on hover so the fade is legible, not mysterious.
const DECAY_TIER_LABEL: Record<DecayTier, string> = {
  strong: 'Strong bond',
  warm: 'Warm bond',
  fading: 'This bond is fading',
  nearly_forgotten: 'Nearly forgotten — reconnect to keep it',
  swept: 'Faded away',
};

/** Build the fade className + hover label for a decayTier (no-op when undefined or strong). */
export function decayPresentation(decayTier?: DecayTier): { className: string; title?: string } {
  if (!decayTier || decayTier === 'strong') return { className: '' };
  return { className: ` kq-decay kq-decay-${decayTier}`, title: DECAY_TIER_LABEL[decayTier] };
}

export interface TrustPath {
  degrees_of_separation: number | null;
  // Sprint 112 (ADR-082): path topology + identity only. No intermediate-node karma, no outward
  // numeric path trust_score — the badge conveys closeness via degrees + relationship state.
  // Sprint 153 (P3): the no-path response sends path null.
  path?: Array<{
    id: string;
    name: string;
    exchanged_at?: string;
    invited_at?: string;
  }> | null;
  cached?: boolean;
  connection_type?: 'exchange' | 'community_member' | 'invitation_chain';
  community_name?: string;
}

interface TrustPathBadgeProps {
  trustPath: TrustPath | null;
  compact?: boolean; // Show condensed version for smaller spaces
  className?: string;
  presentation?: 'default' | 'feed';
  decayTier?: DecayTier; // Sprint 90: fade the badge by how quiet the bond has gone
}

export default function TrustPathBadge({ trustPath, compact = false, className = '', presentation = 'default', decayTier }: TrustPathBadgeProps) {
  if (!trustPath || trustPath.degrees_of_separation === null || !trustPath.path) {
    return null; // No connection found
  }

  const { degrees_of_separation, path, connection_type = 'exchange', community_name } = trustPath;

  // Don't show badge for 4+ degree connections
  if (degrees_of_separation > 3) {
    return null;
  }

  const isCommunityMember = connection_type === 'community_member';
  const isInvitationChain = connection_type === 'invitation_chain';

  // Badge colors by connection type and degree
  const getBadgeColor = () => {
    if (isCommunityMember) return 'bg-accent-light text-accent-dark border-accent';
    if (isInvitationChain) return 'bg-yellow-50 text-yellow-800 border-yellow-300';
    // Exchange colors by degree
    const colors: Record<number, string> = {
      1: 'bg-success-light text-success border-success',
      2: 'bg-primary-light text-primary-dark border-primary-medium',
      3: 'bg-surface text-text-muted border-border',
    };
    return colors[degrees_of_separation] || 'bg-border-light text-text border-border';
  };

  const badgeColor = getBadgeColor();
  const decay = decayPresentation(decayTier);

  // Get icon based on connection type
  const getIcon = () => {
    if (isCommunityMember) return '🏘';
    if (isInvitationChain) return '🤝';
    if (degrees_of_separation === 1) return '🔗';
    if (degrees_of_separation === 2) return '🤝';
    return '👥';
  };

  // Get connection text based on type and degree
  const getConnectionText = () => {
    if (isCommunityMember) {
      // Sprint 119 (BUG-029): co-membership names the community, never a person — the old
      // "via {admin}" manufactured a relationship that doesn't exist. Old cached paths may
      // still carry a middle node; ignore it.
      return community_name ? `Fellow member of ${community_name}` : 'Fellow community member';
    }

    if (isInvitationChain) {
      const inviterName = path.length >= 2 ? path[1]?.name : null;
      return inviterName ? `Joined through ${inviterName}` : 'Connected via invitation';
    }

    // Exchange paths
    if (degrees_of_separation === 1) {
      return 'Direct connection';
    } else if (degrees_of_separation === 2 && path.length >= 2) {
      return `Connected through ${path[1].name}`;
    } else if (degrees_of_separation === 3 && path.length >= 3) {
      return `Connected through ${path[1].name} → ${path[2].name}`;
    }
    return `${degrees_of_separation}° connection`;
  };

  const getFeedConnectionText = () => {
    if (isCommunityMember) {
      // Sprint 119 (BUG-029): never "via {person}" for co-membership.
      return community_name ? `in ${community_name}` : 'fellow member';
    }

    if (isInvitationChain) {
      const inviterName = path.length >= 2 ? path[1]?.name : null;
      return inviterName ? `through ${inviterName}` : 'invited connection';
    }

    if (degrees_of_separation === 1) return 'direct connection';
    if (degrees_of_separation === 2 && path.length >= 2) return `via ${path[1].name}`;
    if (degrees_of_separation === 3 && path.length >= 3) return `via ${path[1].name} + ${path[2].name}`;
    return `${degrees_of_separation}° connection`;
  };

  const getFeedAvatarLabel = () => {
    // Community membership shows the fellow member themselves — path[1] can be a manufactured
    // admin node in old cached rows (BUG-029), never someone to surface.
    if (isCommunityMember || degrees_of_separation === 1) return path[path.length - 1]?.name ?? 'Connection';
    return path[1]?.name ?? path[path.length - 1]?.name ?? 'Connection';
  };

  // Trust score stars (out of 5)
  // Full border color for left-border decoration
  const getBorderColor = () => {
    if (isCommunityMember) return 'border-accent bg-accent-light';
    if (isInvitationChain) return 'border-yellow-400 bg-yellow-50';
    if (degrees_of_separation === 1) return 'border-karmyq-green-400 bg-success-light';
    if (degrees_of_separation === 2) return 'border-primary bg-primary-light';
    return 'border-karmyq-brown-400 bg-surface';
  };

  // Compact view: Just show the connection text
  if (compact) {
    if (presentation === 'feed') {
      const avatarLabel = getFeedAvatarLabel();
      return (
        <span className={`kq-path-badge ${className}${decay.className}`} aria-label={getConnectionText()} title={decay.title}>
          <span className="kq-path-avatar" aria-hidden="true">{avatarLabel.charAt(0).toUpperCase()}</span>
          {getFeedConnectionText()}
        </span>
      );
    }

    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-xs font-medium ${badgeColor} ${className}${decay.className}`} title={decay.title}>
        <span aria-hidden="true">{getIcon()}</span>
        {getConnectionText()}
      </span>
    );
  }

  // Full view: Show path and details
  return (
    <div className={`border-l-4 ${getBorderColor()} rounded-md p-3 ${className}${decay.className}`} title={decay.title}>
      {/* Header */}
      <div className="flex items-center gap-2 mb-2">
        <span className="text-base" aria-hidden="true">{getIcon()}</span>
        <span className={`text-sm font-semibold px-2.5 py-1 rounded-md border ${badgeColor}`}>
          {getConnectionText()}
        </span>
      </div>

      {/* Connection Path — person-to-person routes only. Co-membership has no route to draw
          (BUG-029: old cached paths carry a manufactured admin node; never render it). */}
      {!isCommunityMember && (
        <div className="flex items-center text-sm text-text-muted">
          {path.map((node, index) => (
            <React.Fragment key={node.id}>
              {index === 0 ? (
                <span className="font-semibold text-primary-dark">You</span>
              ) : (
                <span className="font-medium">{node.name}</span>
              )}

              {index < path.length - 1 && (
                <svg className="w-4 h-4 mx-1.5 text-text-subtle" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Exchange timestamp (for exchange-based paths) */}
      {!isCommunityMember && !isInvitationChain && path.length > 1 && path[1].exchanged_at && (
        <div className="mt-2 text-xs text-text-subtle">
          <span className="inline-flex items-center">
            <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
            </svg>
            Exchanged {new Date(path[1].exchanged_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Loading skeleton for TrustPathBadge
 */
export function TrustPathBadgeSkeleton({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  if (compact) {
    return (
      <div className={`inline-flex items-center ${className}`}>
        <div className="h-5 w-24 bg-gray-200 rounded-full animate-pulse"></div>
      </div>
    );
  }

  return (
    <div className={`border-l-4 border-border bg-surface rounded-md p-3 animate-pulse ${className}`}>
      <div className="h-4 w-32 bg-gray-200 rounded mb-2"></div>
      <div className="h-3 w-48 bg-gray-200 rounded"></div>
    </div>
  );
}

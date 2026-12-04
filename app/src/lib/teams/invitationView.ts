import type { TeamInvitation } from './types';

/**
 * Plain, presentation-ready view of a pending team invitation.
 * Pure functions only, so the Accept / Decline card can be tested without a browser.
 */
export interface InvitationView {
  id: string;
  teamId: string;
  teamName: string;
  role: 'admin' | 'member' | 'viewer';
  roleLabel: string;
  roleExplainer: string;
  invitedByName: string | null;
  expiresAt: string;
  daysLeft: number;
  expiringSoon: boolean;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrator',
  member: 'Member',
  viewer: 'Viewer',
};

const ROLE_EXPLAINERS: Record<string, string> = {
  admin: 'You can manage members and see and edit every shared project.',
  member: 'You can see and edit the projects the team shares.',
  viewer: 'You can see the projects the team shares, but not change them.',
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] || 'Member';
}

export function roleExplainer(role: string): string {
  return ROLE_EXPLAINERS[role] || ROLE_EXPLAINERS.member;
}

/** Whole days left, rounded up, never below zero. */
export function daysLeft(expiresAt: string, now: Date = new Date()): number {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.ceil(ms / 86_400_000);
}

export interface RawInvitationRow {
  id: string;
  team_id: string;
  role: string;
  expires_at: string;
  team_name?: string | null;
  invited_by_name?: string | null;
  teams?: { id: string; name: string } | null;
}

export function toInvitationView(row: RawInvitationRow | TeamInvitation, now: Date = new Date()): InvitationView {
  const r = row as RawInvitationRow;
  const left = daysLeft(r.expires_at, now);
  const role = (['admin', 'member', 'viewer'].includes(r.role) ? r.role : 'member') as InvitationView['role'];
  return {
    id: r.id,
    teamId: r.team_id,
    teamName: (r.team_name || r.teams?.name || 'a Concludo workspace').trim(),
    role,
    roleLabel: roleLabel(role),
    roleExplainer: roleExplainer(role),
    invitedByName: r.invited_by_name ? String(r.invited_by_name).trim() || null : null,
    expiresAt: r.expires_at,
    daysLeft: left,
    expiringSoon: left > 0 && left <= 2,
  };
}

/** Map database messages to something a person can act on. */
export function friendlyInvitationError(message: string | null | undefined): string {
  const m = (message || '').toLowerCase();
  if (m.includes('subscription is not active')) {
    return 'This team plan is not active yet, so you cannot join. Ask the team owner to check the plan, then try again.';
  }
  if (m.includes('seats are allocated')) {
    return 'All seats on this team are in use. Ask the team owner to add a seat, then try again.';
  }
  if (m.includes('not available') || m.includes('not found') || m.includes('expired')) {
    return 'This invitation is no longer available. Ask the team owner to send a new one.';
  }
  if (m.includes('does not match')) {
    return 'This invitation was sent to a different email address. Sign in with the invited address to accept it.';
  }
  if (m.includes('authentication')) {
    return 'Your session has ended. Sign in again and retry.';
  }
  return 'We could not complete that. Please try again, and tell the team owner if it keeps happening.';
}

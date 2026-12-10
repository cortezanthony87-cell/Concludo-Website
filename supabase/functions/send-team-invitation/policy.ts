// Pure rules for send-team-invitation. No Deno or network imports, so they can be unit tested.
export const MIN_GAP_MINUTES = 10;
export const MAX_PER_TEAM_PER_DAY = 20;
/** A 'pending' send claim older than this is released, so a crashed send cannot block a resend. */
export const PENDING_EXPIRY_MINUTES = 10;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only { invitation_id } is accepted. Anything else is refused. */
export function parseInput(body: unknown): { ok: true; invitationId: string } | { ok: false } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false };
  const keys = Object.keys(body as Record<string, unknown>);
  if (keys.length !== 1 || keys[0] !== 'invitation_id') return { ok: false };
  const id = (body as Record<string, unknown>).invitation_id;
  if (typeof id !== 'string' || !UUID.test(id)) return { ok: false };
  return { ok: true, invitationId: id.toLowerCase() };
}

export function canSend(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

export function invitationIsSendable(
  inv: { status: string; expires_at: string },
  now: Date,
): boolean {
  return inv.status === 'pending' && new Date(inv.expires_at).getTime() > now.getTime();
}

/** lastSentAt: latest log row with result 'sent' for this invitation. */
export function withinMinGap(lastSentAt: string | null, now: Date): boolean {
  if (!lastSentAt) return false;
  return now.getTime() - new Date(lastSentAt).getTime() < MIN_GAP_MINUTES * 60 * 1000;
}

/** rowsLast24h: all log rows (sent or failed) for this team in the last 24 hours. */
export function teamDailyCapReached(rowsLast24h: number): boolean {
  return rowsLast24h >= MAX_PER_TEAM_PER_DAY;
}

export function roleLabelFor(role: string): string {
  return ({ admin: 'Administrator', member: 'Member', viewer: 'Viewer' } as Record<string, string>)[role] || 'Member';
}

export function formatExpiry(iso: string): string {
  return new Intl.DateTimeFormat('en-AU', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Melbourne',
  }).format(new Date(iso));
}

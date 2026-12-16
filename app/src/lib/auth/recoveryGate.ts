/**
 * Recovery gate. /reset-password may set a password only for a session that came from an
 * emailed recovery link. The link lands with tokens in the URL hash and `type=recovery`.
 * We remember that session's id (a claim inside the access token, constant across refreshes)
 * in sessionStorage. Any other session, such as a normal sign-in, does not match.
 */
const KEY = 'concludo_recovery_session_id';

function decodeClaims(token: string | null | undefined): Record<string, unknown> | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export function sessionIdOf(accessToken: string | null | undefined): string | null {
  const c = decodeClaims(accessToken);
  const id = c && typeof c.session_id === 'string' ? c.session_id : null;
  return id;
}

/** Call once, before the app reads and strips the hash. */
export function captureRecoveryFromHash(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash;
    if (!raw) return;
    const p = new URLSearchParams(raw);
    if (p.get('type') !== 'recovery') return;
    const sid = sessionIdOf(p.get('access_token'));
    if (sid) window.sessionStorage.setItem(KEY, sid);
  } catch {
    /* ignore */
  }
}

export function isRecoverySessionToken(accessToken: string | null | undefined): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.sessionStorage.getItem(KEY);
    const sid = sessionIdOf(accessToken);
    return !!stored && !!sid && stored === sid;
  } catch {
    return false;
  }
}

export function clearRecoveryMarker(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

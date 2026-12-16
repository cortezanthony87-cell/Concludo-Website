import { describe, expect, test, beforeEach } from 'bun:test';
import { readFileSync } from 'node:fs';

const store: Record<string, string> = {};
(globalThis as any).window = {
  location: { hash: '' },
  sessionStorage: {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => { store[k] = v; },
    removeItem: (k: string) => { delete store[k]; },
  },
};
const { captureRecoveryFromHash, isRecoverySessionToken, clearRecoveryMarker } = await import('../src/lib/auth/recoveryGate');

const jwt = (sid: string) => {
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b({ alg: 'HS256' })}.${b({ session_id: sid })}.sig`;
};

describe('recovery gate', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; (globalThis as any).window.location.hash = ''; });
  test('a recovery link hash marks its session only', () => {
    (globalThis as any).window.location.hash = `#access_token=${jwt('S1')}&refresh_token=r&type=recovery`;
    captureRecoveryFromHash();
    expect(isRecoverySessionToken(jwt('S1'))).toBe(true);
    expect(isRecoverySessionToken(jwt('S2'))).toBe(false);
  });
  test('a normal hash or no hash marks nothing', () => {
    (globalThis as any).window.location.hash = `#access_token=${jwt('S1')}&refresh_token=r&type=signup`;
    captureRecoveryFromHash();
    expect(isRecoverySessionToken(jwt('S1'))).toBe(false);
  });
  test('clear removes the marker; bad tokens are false', () => {
    (globalThis as any).window.location.hash = `#access_token=${jwt('S1')}&type=recovery`;
    captureRecoveryFromHash();
    clearRecoveryMarker();
    expect(isRecoverySessionToken(jwt('S1'))).toBe(false);
    expect(isRecoverySessionToken('junk')).toBe(false);
    expect(isRecoverySessionToken(undefined)).toBe(false);
  });
});

describe('password change wiring (static)', () => {
  const ctx = readFileSync('src/lib/auth/AuthContext.tsx', 'utf8');
  const page = readFileSync('src/pages/ResetPasswordPage.tsx', 'utf8');
  const panel = readFileSync('src/components/account/ChangePasswordPanel.tsx', 'utf8');
  test('updatePassword refuses a non recovery session', () => {
    expect(ctx).toContain('isRecoverySessionToken(session?.access_token)');
  });
  test('reset page sends a normal session to settings and signs out locally after save', () => {
    expect(page).toContain('<Navigate to="/settings" replace />');
    expect(page).toContain("signOut({ scope: 'local' })");
  });
  test('success screen is set before the recovery marker is cleared and the session ends', () => {
    expect(page.indexOf('setIsSuccess(true);')).toBeLessThan(page.indexOf('clearRecoveryMarker();'));
    expect(page.indexOf('clearRecoveryMarker();')).toBeLessThan(page.indexOf("signOut({ scope: 'local' })"));
  });
  test('panel checks on a non persisting client and sends no email on a wrong password', () => {
    expect(panel).toContain('persistSession: false');
    expect(panel.indexOf('signInWithPassword')).toBeLessThan(panel.indexOf('resetPassword(user.email)'));
    expect(panel).toContain('No email was sent.');
  });
});

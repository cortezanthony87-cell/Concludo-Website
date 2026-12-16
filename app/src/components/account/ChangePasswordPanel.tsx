import React, { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useAuth } from '../../lib/auth/AuthContext';
import { getSupabaseEnv } from '../../lib/supabase/client';

type Skin = 'dark' | 'bright';
type Phase = 'idle' | 'checking' | 'sent' | 'wrong' | 'error';

/**
 * Settings, security. Checks the current password on a throwaway client that keeps no session
 * in storage (the signed-in session is not touched), then sends the existing Reset password email.
 */
export const ChangePasswordPanel: React.FC<{ skin: Skin }> = ({ skin }) => {
  const { user, resetPassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [errorText, setErrorText] = useState('');
  const bright = skin === 'bright';
  const card = bright ? 'ws-card' : 'content-card';
  const inputCls = bright ? 'ws-in' : 'form-input';
  const goldBtn = bright ? 'ws-btn' : 'btn-gold';
  const note: React.CSSProperties = bright ? {} : { color: '#94a3b8', fontSize: '0.85rem', lineHeight: 1.6 };
  const heading: React.CSSProperties = bright ? {} : { color: '#f8fafc', fontWeight: 600, fontSize: '1rem', margin: 0 };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email) {
      setErrorText('We could not read your email address. Please sign in again.');
      setPhase('error');
      return;
    }
    if (!current) {
      setErrorText('Please enter your current password.');
      setPhase('wrong');
      return;
    }
    setPhase('checking');
    setErrorText('');
    try {
      const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv();
      const probe = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'concludo-pw-check' },
      });
      const { error } = await probe.auth.signInWithPassword({ email: user.email, password: current });
      if (error) {
        const msg = (error.message || '').toLowerCase();
        if (error.status === 429 || msg.includes('rate')) {
          setErrorText('Too many attempts. Please wait a few minutes and try again.');
          setPhase('error');
        } else if (msg.includes('invalid login credentials')) {
          setErrorText('That password is not correct. No email was sent.');
          setPhase('wrong');
        } else {
          setErrorText('We could not check your password. No email was sent. Please try again.');
          setPhase('error');
        }
        return;
      }
      // Remove the check session on the server so no stray session is left.
      await probe.auth.signOut({ scope: 'local' });
      setCurrent('');
      const r = await resetPassword(user.email);
      if (r.error) {
        setErrorText('We could not send the email. Nothing was changed. Please try again in a few minutes.');
        setPhase('error');
        return;
      }
      setPhase('sent');
    } catch {
      setErrorText('We could not check your password. No email was sent. Please try again.');
      setPhase('error');
    }
  };

  return (
    <div className={card} data-testid="change-password-panel" style={{ marginTop: 20 }}>
      <h2 style={heading}>Change password</h2>
      {phase === 'sent' ? (
        <div role="status">
          <p className={bright ? 'ws-note' : undefined} style={note}><strong>Check your email</strong></p>
          <p className={bright ? 'ws-note' : undefined} style={note}>
            We sent a link to your email address. Open it to confirm this was you. The link works once.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <p className={bright ? 'ws-note' : undefined} style={note}>
            Enter your current password. We will then email you a confirmation link.
          </p>
          <input
            type="password"
            className={inputCls}
            placeholder="Current password"
            aria-label="Current password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => { setCurrent(e.target.value); if (phase !== 'idle') setPhase('idle'); }}
            style={{ marginBottom: 10 }}
          />
          {(phase === 'wrong' || phase === 'error') && (
            <p role="alert" className={bright ? 'ws-note' : undefined} style={note}>{errorText}</p>
          )}
          <button type="submit" className={goldBtn} disabled={phase === 'checking'}>
            {phase === 'checking' ? 'Checking...' : 'Send confirmation email'}
          </button>
        </form>
      )}
    </div>
  );
};

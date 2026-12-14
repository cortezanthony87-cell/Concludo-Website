import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth/AuthContext';
import { supabase } from '../lib/supabase/client';
import {
  captureDeletionToken, confirmAccountDeletion, forgetDeletionToken, type ConfirmDeletionResult,
} from '../lib/account/accountDeletionClient';
import '../styles/delete-account-buttons.css';

type Phase = 'ready' | 'working' | 'deleted' | 'blocked' | 'refused' | 'error';

/**
 * Public route. Opening the link NEVER deletes: security scanners and link previews open links automatically.
 * Deletion happens only when the signed-in user presses the confirm button.
 */
export const DeleteAccountConfirmPage: React.FC = () => {
  const { user, loading, signOut } = useAuth();
  const [token, setToken] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');

  useEffect(() => {
    setToken(captureDeletionToken(window.location, window.sessionStorage, () =>
      window.history.replaceState(null, '', window.location.pathname)));
  }, []);

  const confirm = async () => {
    if (!token) return;
    setPhase('working');
    const r: ConfirmDeletionResult = await confirmAccountDeletion(supabase.client, token);
    if (r.status === 'deleted') {
      forgetDeletionToken(window.sessionStorage);
      try { await signOut(); } catch { /* the account is gone; the session is already invalid */ }
      setPhase('deleted');
    } else {
      if (r.status !== 'error') forgetDeletionToken(window.sessionStorage);
      setPhase(r.status);
    }
  };

  const shell = (children: React.ReactNode) => (
    <div style={{ maxWidth: 560, margin: '64px auto', padding: '0 16px' }}>
      <div className="content-card" data-testid="delete-confirm-page">{children}</div>
    </div>
  );

  if (phase === 'deleted') {
    return shell(<>
      <h1 className="page-title">Your account has been deleted</h1>
      <p>Your Concludo account and the data that belonged only to you have been removed. You have been signed out.</p>
      <Link to="/" className="btn-secondary">Back to the Concludo home page</Link>
    </>);
  }
  if (loading) return shell(<p>Loading...</p>);
  if (!token) {
    return shell(<>
      <h1 className="page-title">This link cannot be used</h1>
      <p>The link is missing, expired or has already been used. If you still want to delete your account, start again from Settings.</p>
      <Link to="/settings" className="btn-secondary">Go to Settings</Link>
    </>);
  }
  if (!user) {
    return shell(<>
      <h1 className="page-title">Sign in to continue</h1>
      <p>Sign in to the account you asked to delete. Nothing has been deleted.</p>
      <Link to="/login" state={{ from: { pathname: '/account/delete' } }} className="btn-primary">Sign in</Link>
    </>);
  }
  return shell(<>
    <h1 className="page-title">Delete your Concludo account</h1>
    <p>You are signed in as <strong>{user.email}</strong>. Deleting your account is permanent and cannot be undone.</p>
    {phase === 'blocked' && <p role="alert">Your account cannot be deleted yet. Check Billing or your team, then start again from Settings.</p>}
    {phase === 'refused' && <p role="alert">This link is not valid for this account, or it has expired. Nothing was changed. Start again from Settings.</p>}
    {phase === 'error' && <p role="alert">We could not complete this request. Nothing was changed. You can try again.</p>}
    <div className="dacct-actions">
      <button type="button" className="btn-secondary dacct-gold" aria-busy={phase === 'working'} disabled={phase === 'working' || phase === 'blocked' || phase === 'refused'} onClick={confirm}>
        {phase === 'working' ? 'Deleting...' : 'Yes, delete my account permanently'}
      </button>
      <Link to="/settings" className="btn-secondary">Cancel</Link>
    </div>
  </>);
};

import React, { useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { requestAccountDeletion } from '../../lib/account/accountDeletionClient';
import '../../styles/delete-account-buttons.css';

type Skin = 'dark' | 'bright';
type Phase = 'idle' | 'open' | 'sending' | 'sent' | 'blocked' | 'rate_limited' | 'not_configured' | 'error';

/** Settings, account section. Existing classes only. Nothing is deleted from here: it only asks for an email. */
export const DeleteAccountPanel: React.FC<{ skin: Skin }> = ({ skin }) => {
  const [phase, setPhase] = useState<Phase>('idle');
  const [messages, setMessages] = useState<string[]>([]);
  const [sentMessage, setSentMessage] = useState('');
  const bright = skin === 'bright';
  const card = bright ? 'ws-card' : 'content-card';
  const dangerBtn = bright ? 'ws-bdf' : 'btn-danger';
  const quietBtn = bright ? 'ws-btn2' : 'btn-secondary';
  const note: React.CSSProperties = bright ? {} : { color: '#94a3b8', fontSize: '0.85rem', lineHeight: 1.6 };
  const heading: React.CSSProperties = bright ? {} : { color: '#f8fafc', fontWeight: 600, fontSize: '1rem', margin: 0 };

  const send = async () => {
    setPhase('sending');
    const r = await requestAccountDeletion(supabase.client);
    if (r.status === 'sent') { setSentMessage(r.message); setPhase('sent'); }
    else if (r.status === 'blocked') { setMessages(r.messages); setPhase('blocked'); }
    else setPhase(r.status);
  };

  return (
    <div className={card} data-testid="delete-account-panel" style={{ marginTop: 20 }}>
      <h2 style={heading}>Delete my Concludo account</h2>
      <p className={bright ? 'ws-note' : undefined} style={note}>
        Permanently delete your account and the data that belongs only to you.
      </p>

      {phase === 'idle' && (
        <button type="button" className={`${quietBtn} dacct-red`} onClick={() => setPhase('open')}>Delete my Concludo account</button>
      )}

      {(phase === 'open' || phase === 'sending' || phase === 'error' || phase === 'rate_limited' || phase === 'not_configured') && (
        <div role="group" aria-label="Delete account confirmation steps">
          <p className={bright ? 'ws-note' : undefined} style={note}><strong>What is deleted:</strong> your profile, your personal actions, meetings,
            transcripts, summaries and outputs, decisions and lessons you own, invitations you created, uploaded files, settings and sign-ins.</p>
          <p className={bright ? 'ws-note' : undefined} style={note}><strong>What stays:</strong> items you shared with a team you do not own stay with that
            team, with the author shown as Former member. Billing and tax records the business must keep stay, without your details where the law allows.</p>
          <p className={bright ? 'ws-note' : undefined} style={note}><strong>This cannot be undone.</strong> We will email a confirmation link to your registered
            email address. Nothing is deleted until you open the link and confirm.</p>
          {phase === 'error' && <p role="alert" className={bright ? 'ws-note' : undefined} style={note}>We could not send the email. Nothing was changed. Try again in a few minutes.</p>}
          {phase === 'rate_limited' && <p role="alert" className={bright ? 'ws-note' : undefined} style={note}>Too many requests. Try again in an hour.</p>}
          {phase === 'not_configured' && <p role="alert" className={bright ? 'ws-note' : undefined} style={note}>Email is not available right now. Contact hello@concludo.au.</p>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className={dangerBtn} disabled={phase === 'sending'} onClick={send}>
              {phase === 'sending' ? 'Sending...' : 'Send confirmation email'}
            </button>
            <button type="button" className={quietBtn} disabled={phase === 'sending'} onClick={() => setPhase('idle')}>Cancel</button>
          </div>
        </div>
      )}

      {phase === 'sent' && (
        <p role="status" className={bright ? 'ws-note' : undefined} style={note}>{sentMessage}</p>
      )}

      {phase === 'blocked' && (
        <div role="alert">
          <p className={bright ? 'ws-note' : undefined} style={note}>Your account cannot be deleted yet:</p>
          <ul>{messages.map((m) => <li key={m} className={bright ? 'ws-note' : undefined} style={note}>{m}</li>)}</ul>
          <button type="button" className={quietBtn} onClick={() => setPhase('idle')}>Close</button>
        </div>
      )}
    </div>
  );
};

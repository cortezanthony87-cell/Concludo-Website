import React from 'react';
import { Users, Check, X, Loader2, Clock } from 'lucide-react';
import type { InvitationView } from '../../lib/teams/invitationView';

export type InvitationCardState = 'pending' | 'working' | 'accepted' | 'declined' | 'error';

interface Props {
  invitation: InvitationView;
  state: InvitationCardState;
  errorMessage?: string | null;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  onOpenTeam?: () => void;
  onDismiss?: (id: string) => void;
}

/**
 * The Concludo team invitation card. One template for every place an invitation
 * appears in the workspace: a navy panel, a gold accent, plain language, and two
 * clear choices. Accept links the account to the team so shared projects appear.
 */
export const TeamInvitationCard: React.FC<Props> = ({
  invitation: inv,
  state,
  errorMessage,
  onAccept,
  onDecline,
  onOpenTeam,
  onDismiss,
}) => {
  const busy = state === 'working';
  const done = state === 'accepted' || state === 'declined';

  return (
    <section
      data-testid="team-invitation-card"
      data-state={state}
      aria-label={`Invitation to join ${inv.teamName}`}
      style={{
        background: '#16263F',
        border: '1px solid rgba(226, 181, 60, 0.55)',
        borderLeft: '4px solid #E2B53C',
        borderRadius: '12px',
        padding: '16px 18px',
        color: '#F4F6FA',
        fontFamily: 'Inter, sans-serif',
        boxShadow: '0 4px 14px rgba(22, 38, 63, 0.18)',
      }}
    >
      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div
          aria-hidden="true"
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '8px',
            background: 'rgba(226, 181, 60, 0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flex: '0 0 auto',
          }}
        >
          <Users size={18} color="#E2B53C" />
        </div>

        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: '#E2B53C',
              marginBottom: '2px',
            }}
          >
            Team invitation
          </div>

          {state === 'accepted' ? (
            <>
              <h3 style={{ margin: 0, fontFamily: 'Poppins, sans-serif', fontSize: '1rem', fontWeight: 700 }}>
                You have joined {inv.teamName}
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#C9D0DC' }}>
                Your account is now linked to the team. Shared projects, decisions and actions appear in your workspace.
              </p>
            </>
          ) : state === 'declined' ? (
            <>
              <h3 style={{ margin: 0, fontFamily: 'Poppins, sans-serif', fontSize: '1rem', fontWeight: 700 }}>
                Invitation declined
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#C9D0DC' }}>
                You have not joined {inv.teamName}. The team owner can send a new invitation if this was a mistake.
              </p>
            </>
          ) : (
            <>
              <h3 style={{ margin: 0, fontFamily: 'Poppins, sans-serif', fontSize: '1rem', fontWeight: 700 }}>
                {inv.invitedByName ? `${inv.invitedByName} invited you to join ` : 'You are invited to join '}
                {inv.teamName}
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#C9D0DC' }}>
                <strong style={{ color: '#F4F6FA' }}>{inv.roleLabel}.</strong> {inv.roleExplainer}
              </p>
              <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: inv.expiringSoon ? '#E2B53C' : '#9FB0C8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Clock size={12} aria-hidden="true" />
                {inv.daysLeft === 0 ? 'Expires today' : inv.daysLeft === 1 ? 'Expires in 1 day' : `Expires in ${inv.daysLeft} days`}
              </p>
            </>
          )}

          {state === 'error' && errorMessage && (
            <p role="alert" data-testid="team-invitation-error" style={{ margin: '8px 0 0', fontSize: '0.84rem', color: '#FFD7A8' }}>
              {errorMessage}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', flex: '0 0 auto', flexWrap: 'wrap' }}>
          {!done && (
            <>
              <button
                type="button"
                data-testid="team-invitation-accept"
                onClick={() => onAccept(inv.id)}
                disabled={busy}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#E2B53C',
                  color: '#16263F',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  cursor: busy ? 'default' : 'pointer',
                  opacity: busy ? 0.7 : 1,
                }}
              >
                {busy ? <Loader2 size={14} className="spin-animation" /> : <Check size={14} />}
                Accept
              </button>
              <button
                type="button"
                data-testid="team-invitation-decline"
                onClick={() => onDecline(inv.id)}
                disabled={busy}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid rgba(244, 246, 250, 0.35)',
                  background: 'transparent',
                  color: '#F4F6FA',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                  cursor: busy ? 'default' : 'pointer',
                  opacity: busy ? 0.7 : 1,
                }}
              >
                <X size={14} />
                Decline
              </button>
            </>
          )}
          {state === 'accepted' && onOpenTeam && (
            <button
              type="button"
              data-testid="team-invitation-open"
              onClick={onOpenTeam}
              style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#E2B53C', color: '#16263F', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer' }}
            >
              Open team
            </button>
          )}
          {done && onDismiss && (
            <button
              type="button"
              data-testid="team-invitation-dismiss"
              onClick={() => onDismiss(inv.id)}
              style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid rgba(244, 246, 250, 0.35)', background: 'transparent', color: '#F4F6FA', fontSize: '0.84rem', cursor: 'pointer' }}
            >
              Close
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

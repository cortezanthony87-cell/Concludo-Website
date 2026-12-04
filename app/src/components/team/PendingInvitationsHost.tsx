import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth/AuthContext';
import { usePendingInvitations } from '../../lib/teams/pendingInvitationsStore';
import { TeamInvitationCard } from './TeamInvitationCard';

export { TEAM_JOINED_EVENT } from '../../lib/teams/pendingInvitationsStore';

/** Page banner: every pending team invitation, on any page, with Accept and Decline. */
export const PendingInvitationsHost: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { rows, accept, decline, dismiss } = usePendingInvitations();
  if (!user || rows.length === 0) return null;
  return (
    <div data-testid="pending-invitations-host" style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 16px 0' }}>
      {rows.map((r) => (
        <TeamInvitationCard
          key={r.view.id}
          invitation={r.view}
          state={r.state}
          errorMessage={r.error}
          onAccept={accept}
          onDecline={decline}
          onOpenTeam={() => navigate('/team')}
          onDismiss={dismiss}
        />
      ))}
    </div>
  );
};

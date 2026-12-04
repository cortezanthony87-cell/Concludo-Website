import React, { useState } from 'react';
import { Users, Lock, Loader2 } from 'lucide-react';
import type { ShareableTeam } from '../../lib/teams/projectSharing';

interface Props {
  isShared: boolean;
  teamName?: string | null;
  teams: ShareableTeam[];
  isOwner: boolean;
  busy?: boolean;
  error?: string | null;
  onShare: (teamId: string) => void;
  onMakePersonal: () => void;
}

/** Saved project header: share this project with a team, or take it back to personal. */
export const ShareProjectPanel: React.FC<Props> = ({ isShared, teamName, teams, isOwner, busy, error, onShare, onMakePersonal }) => {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string>('');
  // Teams load after the panel first renders, so fall back to the first team rather than an empty value.
  const teamId = picked && teams.some((t) => t.id === picked) ? picked : teams[0]?.id || '';
  if (!isOwner) {
    return isShared ? (
      <div data-testid="shared-with-line" style={{ marginTop: '10px', fontSize: '0.85rem', color: '#16263F' }}>Shared with <strong>{teamName || 'your team'}</strong>.</div>
    ) : null;
  }
  if (!isShared && !teams.length) return null;
  const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 12px', borderRadius: '8px', fontWeight: 600, fontSize: '0.85rem', cursor: busy ? 'wait' : 'pointer', fontFamily: 'Inter, sans-serif' };
  return (
    <div data-testid="share-project-panel" style={{ marginTop: '10px' }}>
      {isShared ? (
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.85rem', color: '#16263F' }}>Shared with <strong>{teamName || 'your team'}</strong>.</span>
          <button type="button" data-testid="make-personal-button" disabled={busy} onClick={onMakePersonal} style={{ ...btn, background: '#fff', color: '#16263F', border: '1px solid #cbd5e1' }}>
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Lock size={14} aria-hidden="true" />} Make personal again
          </button>
        </div>
      ) : !open ? (
        <button type="button" data-testid="share-project-button" onClick={() => setOpen(true)} style={{ ...btn, background: '#16263F', color: '#F4F6FA', border: '1px solid #E2B53C' }}>
          <Users size={14} aria-hidden="true" /> Share this project with a team
        </button>
      ) : (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', padding: '10px 12px', background: '#F4F6FA', borderRadius: '10px', border: '1px solid #cbd5e1' }}>
          <label style={{ fontSize: '0.85rem', color: '#16263F' }}>
            Team{' '}
            <select data-testid="share-project-team-select" value={teamId} onChange={(e) => setPicked(e.target.value)} style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#16263F' }}>
              {teams.map((t) => (<option key={t.id} value={t.id}>{t.name}</option>))}
            </select>
          </label>
          <button type="button" data-testid="share-project-confirm" disabled={busy || !teamId} onClick={() => onShare(teamId)} style={{ ...btn, background: '#E2B53C', color: '#16263F', border: '1px solid #BC8A1C' }}>
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null} Share
          </button>
          <button type="button" data-testid="share-project-cancel" disabled={busy} onClick={() => setOpen(false)} style={{ ...btn, background: 'transparent', color: '#5A6478', border: '1px solid transparent' }}>Cancel</button>
          <span style={{ flexBasis: '100%', fontSize: '0.8rem', color: '#5A6478' }}>Team members will see this project with its decisions and actions. You stay the owner.</span>
        </div>
      )}
      {error && <div data-testid="share-project-error" role="alert" style={{ marginTop: '8px', fontSize: '0.85rem', color: '#9b1c1c' }}>{error}</div>}
    </div>
  );
};

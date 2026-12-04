import React from 'react';
import { Lock, Users } from 'lucide-react';
import type { ShareableTeam } from '../../lib/teams/projectSharing';

interface Props {
  teams: ShareableTeam[];
  value: string | null;
  onChange: (teamId: string | null) => void;
  disabled?: boolean;
}

/**
 * Create New Project: who can see this project. Only rendered when the person
 * belongs to at least one team they can share into. Personal is the default.
 */
export const ShareWithTeamChoice: React.FC<Props> = ({ teams, value, onChange, disabled }) => {
  if (!teams.length) return null;
  const shared = value !== null;
  const card = (active: boolean): React.CSSProperties => ({
    flex: '1 1 240px',
    display: 'flex',
    gap: '10px',
    alignItems: 'flex-start',
    padding: '12px 14px',
    borderRadius: '10px',
    border: active ? '2px solid #16263F' : '1px solid #cbd5e1',
    background: active ? '#F4F6FA' : '#ffffff',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontFamily: 'Inter, sans-serif',
  });
  return (
    <section data-testid="share-with-team-choice" aria-label="Who can see this project" style={{ padding: '14px 24px', background: '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
      <div style={{ fontFamily: 'Poppins, sans-serif', fontWeight: 700, fontSize: '0.95rem', color: '#16263F', marginBottom: '8px' }}>Who can see this project?</div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <label style={card(!shared)}>
          <input type="radio" name="project-visibility" data-testid="share-choice-personal" checked={!shared} disabled={disabled} onChange={() => onChange(null)} />
          <span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: '#16263F' }}><Lock size={14} aria-hidden="true" /> Only me</span>
            <span style={{ display: 'block', fontSize: '0.82rem', color: '#5A6478', marginTop: '2px' }}>A personal project. You can share it with a team later.</span>
          </span>
        </label>
        <label style={card(shared)}>
          <input type="radio" name="project-visibility" data-testid="share-choice-team" checked={shared} disabled={disabled} onChange={() => onChange(teams[0].id)} />
          <span style={{ flex: 1 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: '#16263F' }}><Users size={14} aria-hidden="true" /> Share with a team</span>
            <span style={{ display: 'block', fontSize: '0.82rem', color: '#5A6478', marginTop: '2px' }}>Team members can see the project, its decisions and its actions.</span>
            {shared && (
              <select
                data-testid="share-team-select"
                aria-label="Choose a team"
                value={value || ''}
                disabled={disabled}
                onChange={(e) => onChange(e.target.value)}
                style={{ marginTop: '8px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#16263F', fontFamily: 'Inter, sans-serif', minWidth: '200px' }}
              >
                {teams.map((t) => (<option key={t.id} value={t.id}>{t.name}</option>))}
              </select>
            )}
          </span>
        </label>
      </div>
    </section>
  );
};

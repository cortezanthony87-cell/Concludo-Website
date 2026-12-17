import React from 'react';
import { Link } from 'react-router-dom';
import { BrightIcon } from '../../components/workspace/connectivity/bright/BrightIcons';

/**
 * The locked page for plans without Copilot. Same pattern as the other locked
 * features (lock ring, "Included in Pro" chip, upgrade link), not a blank page.
 */
export const CopilotLockedCard: React.FC = () => (
  <div
    className="gate"
    data-testid="copilot-locked"
    style={{
      maxWidth: '640px',
      margin: '36px auto',
      textAlign: 'center',
      background: '#fff',
      border: '1px solid var(--gold, #E2B53C)',
      borderRadius: '20px',
      padding: '38px 30px',
      boxShadow: 'var(--shadow, 0 6px 24px rgba(22,38,63,0.08)), var(--glow-gold, none)',
    }}
  >
    <div
      className="ring"
      style={{
        width: '68px',
        height: '68px',
        borderRadius: '50%',
        margin: '0 auto 16px',
        display: 'grid',
        placeItems: 'center',
        background: '#FFF8E0',
        border: '2px solid var(--gold, #E2B53C)',
        color: 'var(--amber, #B7791F)',
      }}
    >
      <BrightIcon name="lock" style={{ width: '28px', height: '28px' }} />
    </div>
    <span
      className="chip soon"
      style={{
        display: 'inline-block',
        fontSize: '11px',
        fontWeight: 600,
        padding: '3px 10px',
        borderRadius: '99px',
        background: '#EEF1F6',
        color: 'var(--slate, #5B6B82)',
        marginBottom: '12px',
      }}
    >
      Included in Pro
    </span>
    <h2 style={{ fontSize: '22px', color: 'var(--navy, #16263F)', marginBottom: '8px' }}>Concludo Copilot</h2>
    <p style={{ color: 'var(--slate, #5B6B82)', maxWidth: '440px', margin: '0 auto 20px auto', fontSize: '14px', lineHeight: 1.5 }}>
      Ask questions about your saved meetings, decisions, actions and risks. Every answer shows where it came from.
    </p>
    <Link
      to="/pricing"
      className="btn gold"
      style={{ display: 'inline-flex', padding: '10px 22px', fontSize: '14px', fontWeight: 600 }}
    >
      Upgrade to Pro
    </Link>
  </div>
);

export default CopilotLockedCard;

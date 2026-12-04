import React from 'react';
import { Trash2, Check, X, Loader2, Clock } from 'lucide-react';
import type { DeleteRequestView } from '../../lib/projects/deleteRequests';
import type { DeleteRowState } from '../../lib/projects/deleteRequestsStore';

interface Props {
  request: DeleteRequestView;
  state: DeleteRowState;
  outcome: 'approved' | 'rejected' | 'cancelled' | null;
  errorMessage?: string | null;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onCancel: (id: string) => void;
  onAcknowledge: (id: string) => void;
}

const btn = (kind: 'gold' | 'ghost' | 'danger'): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  padding: '8px 14px',
  borderRadius: '8px',
  fontWeight: 700,
  fontSize: '0.86rem',
  cursor: 'pointer',
  border: kind === 'ghost' ? '1px solid rgba(244,246,250,0.45)' : 'none',
  background: kind === 'gold' ? '#E2B53C' : kind === 'danger' ? '#E2B53C' : 'transparent',
  color: kind === 'ghost' ? '#F4F6FA' : '#16263F',
  minHeight: '36px',
});

/**
 * One template for every place a project deletion request appears.
 * The owner decides. The person who asked sees where it stands and what the owner decided.
 */
export const ProjectDeleteRequestCard: React.FC<Props> = ({
  request: r,
  state,
  outcome,
  errorMessage,
  onApprove,
  onReject,
  onCancel,
  onAcknowledge,
}) => {
  const busy = state === 'working';
  const isOwner = r.perspective === 'owner';
  const decided = r.status === 'approved' || r.status === 'rejected';

  let heading: string;
  let body: string;
  if (state === 'done' && outcome === 'approved') {
    heading = 'Project deleted';
    body = `"${r.projectTitle}" is now in Recently Deleted. It can be restored for 30 days.`;
  } else if (state === 'done' && outcome === 'rejected') {
    heading = 'Request rejected';
    body = `"${r.projectTitle}" stays in ${r.teamName}. ${r.requesterLabel} has been told.`;
  } else if (state === 'done' && outcome === 'cancelled') {
    heading = 'Request withdrawn';
    body = `You withdrew your request to delete "${r.projectTitle}".`;
  } else if (isOwner) {
    heading = `${r.requesterLabel} wants to delete a project`;
    body = `"${r.projectTitle}" in ${r.teamName}. If you approve, it moves to Recently Deleted for 30 days.`;
  } else if (r.status === 'approved') {
    heading = 'Your request was approved';
    body = `The owner approved deleting "${r.projectTitle}". It is now in Recently Deleted.`;
  } else if (r.status === 'rejected') {
    heading = 'Your request was rejected';
    body = `The owner chose to keep "${r.projectTitle}".${r.decisionNote ? ` They said: ${r.decisionNote}` : ''}`;
  } else {
    heading = 'Waiting for the team owner';
    body = `You asked to delete "${r.projectTitle}". The project stays as it is until the owner decides.`;
  }

  const finished = state === 'done';

  return (
    <section
      data-testid="project-delete-request-card"
      data-perspective={r.perspective}
      data-status={r.status}
      data-state={state}
      aria-label={heading}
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
        <div aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 8, background: 'rgba(226,181,60,0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: '0 0 auto' }}>
          <Trash2 size={18} color="#E2B53C" />
        </div>
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#E2B53C', marginBottom: 2 }}>
            Project deletion request
          </div>
          <h3 style={{ margin: 0, fontFamily: 'Poppins, sans-serif', fontSize: '1rem', fontWeight: 700, overflowWrap: 'anywhere' }}>{heading}</h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#C9D0DC', overflowWrap: 'anywhere' }}>{body}</p>
          {isOwner && !finished && r.reason && (
            <p data-testid="delete-request-reason-text" style={{ margin: '6px 0 0', fontSize: '0.84rem', color: '#F4F6FA' }}>
              Reason given: {r.reason}
            </p>
          )}
          {!finished && !decided && (
            <p style={{ margin: '6px 0 0', fontSize: '0.8rem', color: '#9FB0C8', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={12} aria-hidden="true" />
              {new Date(r.createdAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}
            </p>
          )}
          {state === 'error' && errorMessage && (
            <p role="alert" data-testid="project-delete-request-error" style={{ margin: '8px 0 0', fontSize: '0.84rem', color: '#FFD7A8' }}>
              {errorMessage}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, flex: '0 0 auto', flexWrap: 'wrap' }}>
          {isOwner && !finished && (
            <>
              <button type="button" data-testid="delete-request-approve" disabled={busy} onClick={() => onApprove(r.id)} style={btn('danger')}>
                {busy ? <Loader2 size={14} className="spin-animation" /> : <Check size={14} />} Approve and delete
              </button>
              <button type="button" data-testid="delete-request-reject" disabled={busy} onClick={() => onReject(r.id)} style={btn('ghost')}>
                <X size={14} /> Reject
              </button>
            </>
          )}
          {!isOwner && !finished && !decided && (
            <button type="button" data-testid="delete-request-cancel" disabled={busy} onClick={() => onCancel(r.id)} style={btn('ghost')}>
              Withdraw request
            </button>
          )}
          {!isOwner && !finished && decided && (
            <button type="button" data-testid="delete-request-ack" onClick={() => onAcknowledge(r.id)} style={btn('gold')}>
              Got it
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

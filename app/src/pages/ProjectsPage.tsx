import { projectDeleteRequestsStore, PROJECT_DELETE_DECIDED_EVENT } from '../lib/projects/deleteRequestsStore';
import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  PlusCircle,
  Sparkles,
  Calendar,
  Building,
  Tag,
  Clock,
  ArrowRight,
  Trash2,
  AlertCircle,
  Loader2,
  RefreshCw,
  FileText,
  Search,
  Users,
  User,
} from 'lucide-react';
import { useAuth } from '../lib/auth/AuthContext';
import { Project } from '../lib/projects/types';
import { fetchProjects, softDeleteProject } from '../lib/projects/projectClient';
import { fetchUserTeams } from '../lib/teams/teamClient';
import { Team, TeamRole } from '../lib/teams/types';
import { isWorkspacePagesBrightV1 } from '../lib/workspace/workspaceNav';
import { ProjectsBrightView } from '../components/workspace/bright/ProjectsBrightView';

export const ProjectsPage: React.FC = () => {
  const { supabase, user } = useAuth();

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Workspace scope filter
  const [workspaceScope, setWorkspaceScope] = useState<'all' | 'personal' | 'team'>('all');
  const [userTeams, setUserTeams] = useState<(Team & { currentRole: TeamRole })[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');

  // Deletion modal state
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [requestSentFor, setRequestSentFor] = useState<string | null>(null);

  // Load user teams once
  useEffect(() => {
    async function loadTeams() {
      if (!supabase) return;
      const res = await fetchUserTeams(supabase);
      if (res.data) {
        setUserTeams(res.data);
      }
    }
    loadTeams();
  }, [supabase]);

  const loadUserProjects = useCallback(async () => {
    if (!supabase || !user) return;
    setLoading(true);
    setLoadError(null);

    const result = await fetchProjects(supabase, {
      workspaceScope,
      teamId: workspaceScope === 'team' && selectedTeamId ? selectedTeamId : undefined,
    });

    if (result.error) {
      setLoadError(result.error.message || 'Failed to load projects');
    } else {
      setProjects(result.data || []);
    }
    setLoading(false);
  }, [supabase, user, workspaceScope, selectedTeamId]);

  useEffect(() => {
    loadUserProjects();
  }, [loadUserProjects]);

  // When the owner approves a deletion from the bell, the list refreshes by itself.
  useEffect(() => {
    const onDecided = () => void loadUserProjects();
    window.addEventListener(PROJECT_DELETE_DECIDED_EVENT, onDecided);
    return () => window.removeEventListener(PROJECT_DELETE_DECIDED_EVENT, onDecided);
  }, [loadUserProjects]);

  // Team projects can be deleted directly only by the team owner. Others send a request.
  const isRequestMode = (id: string | null) => {
    if (!id) return false;
    const proj = projects.find((p) => p.id === id);
    if (!proj || proj.ownership_type !== 'team' || !proj.team_id) return false;
    const team = userTeams.find((t) => t.id === proj.team_id);
    return !team || team.currentRole !== 'owner';
  };

  const handleDelete = async (id: string) => {
    if (!supabase) return;
    setDeletingId(id);
    setDeleteError(null);

    const projectTitle = projects.find((p) => p.id === id)?.title || 'this project';
    const result = await softDeleteProject(supabase, id, deleteReason);
    if (!result.success) {
      setDeleteError(result.error?.message || 'Failed to delete project');
      setDeletingId(null);
    } else if (result.requested) {
      // Request sent to the team owner. The project stays where it is until they approve.
      setDeletingId(null);
      setDeleteConfirmId(null);
      setDeleteReason('');
      setRequestSentFor(projectTitle);
      void projectDeleteRequestsStore.refresh();
    } else {
      // Remove from state immediately (soft-deleted records disappear from normal views)
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setDeletingId(null);
      setDeleteConfirmId(null);
      setDeleteError(null);
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Not specified';
    try {
      const d = new Date(dateStr);
      return new Intl.DateTimeFormat('en-AU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      }).format(d);
    } catch {
      return dateStr;
    }
  };

  const formatTimestamp = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return new Intl.DateTimeFormat('en-AU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(d);
    } catch {
      return dateStr;
    }
  };

  const requestSentBanner = (
    requestSentFor ? (
        <div
          role="status"
          data-testid="delete-request-sent"
          style={{ position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)', zIndex: 1100, background: '#16263F', color: '#F4F6FA', border: '1px solid #E2B53C', borderRadius: '12px', padding: '14px 18px', maxWidth: '440px', boxShadow: '0 12px 30px rgba(0,0,0,0.4)', fontSize: '0.9rem', lineHeight: 1.5 }}
        >
          Request sent. The team owner has been notified about "{requestSentFor}".
          <button type="button" onClick={() => setRequestSentFor(null)} style={{ marginLeft: '12px', background: 'transparent', border: 'none', color: '#E2B53C', fontWeight: 600, cursor: 'pointer' }}>
            Close
          </button>
        </div>
    ) : null
  );

  if (isWorkspacePagesBrightV1()) {
    return (
      <>
      {requestSentBanner}
      <ProjectsBrightView
        projects={projects}
        loading={loading}
        loadError={loadError}
        workspaceScope={workspaceScope}
        setWorkspaceScope={setWorkspaceScope}
        userTeams={userTeams}
        selectedTeamId={selectedTeamId}
        setSelectedTeamId={setSelectedTeamId}
        onRetry={loadUserProjects}
        onDelete={handleDelete}
        deletingId={deletingId}
        deleteError={deleteError}
        setDeleteError={setDeleteError}
        deleteConfirmId={deleteConfirmId}
        setDeleteConfirmId={setDeleteConfirmId}
        formatDate={formatDate}
        formatTimestamp={formatTimestamp}
        deleteMode={isRequestMode(deleteConfirmId) ? 'request' : 'direct'}
        deleteReason={deleteReason}
        setDeleteReason={setDeleteReason}
      />
      </>
    );
  }

  return (
    <div>
      {/* Page Header */}
      <div
        className="page-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <div className="page-eyebrow">
            <Sparkles size={13} color="#f3c958" />
            <span>TRANSCRIPT ARCHIVE & MEETING MEMORY</span>
          </div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">
            Permanent workspace repository of your conversations, transcripts, and outputs.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <Link
            to="/search"
            className="btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
          >
            <Search size={16} />
            <span>Search History</span>
          </Link>
          <Link to="/projects/new" className="btn-gold">
            <PlusCircle size={18} />
            <span>Create Project</span>
          </Link>
        </div>
      </div>

      {/* Delete Error Banner */}
      {deleteError && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            borderRadius: '12px',
            padding: '14px 18px',
            marginBottom: '20px',
            color: '#fca5a5',
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <AlertCircle size={18} color="#ef4444" />
          <span style={{ fontSize: '0.92rem' }}>{deleteError}</span>
        </div>
      )}

      {/* Workspace Scope Filters */}
      {userTeams.length > 0 && (
        <div
          style={{
            display: 'flex',
            gap: '12px',
            alignItems: 'center',
            flexWrap: 'wrap',
            marginBottom: '20px',
            background: 'rgba(255, 255, 255, 0.02)',
            padding: '10px 16px',
            borderRadius: '12px',
            border: '1px solid rgba(255, 255, 255, 0.06)',
          }}
        >
          <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 500 }}>
            Workspace:
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setWorkspaceScope('all')}
              className={workspaceScope === 'all' ? 'btn-gold' : 'btn-secondary'}
              style={{ padding: '6px 14px', fontSize: '0.82rem' }}
            >
              All Projects
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceScope('personal')}
              className={workspaceScope === 'personal' ? 'btn-gold' : 'btn-secondary'}
              style={{ padding: '6px 14px', fontSize: '0.82rem' }}
            >
              Personal
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceScope('team')}
              className={workspaceScope === 'team' ? 'btn-gold' : 'btn-secondary'}
              style={{ padding: '6px 14px', fontSize: '0.82rem' }}
            >
              Team
            </button>
          </div>

          {workspaceScope === 'team' && userTeams.length > 1 && (
            <select
              className="form-select"
              style={{ width: 'auto', padding: '6px 12px', fontSize: '0.82rem' }}
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
            >
              <option value="">All Teams</option>
              {userTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="content-card" style={{ textAlign: 'center', padding: '64px 24px' }}>
          <Loader2
            size={36}
            color="#f3c958"
            style={{ animation: 'spin 1s linear infinite', margin: '0 auto 16px auto' }}
          />
          <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#f8fafc', marginBottom: '6px' }}>
            Loading projects
          </h3>
          <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
            Retrieving saved projects from Supabase.
          </p>
        </div>
      )}

      {/* Error State with Retry */}
      {!loading && loadError && (
        <div className="content-card" style={{ textAlign: 'center', padding: '56px 24px' }}>
          <AlertCircle size={40} color="#ef4444" style={{ margin: '0 auto 16px auto' }} />
          <h3 style={{ fontSize: '1.25rem', fontWeight: 600, color: '#f8fafc', marginBottom: '8px' }}>
            Failed to load projects
          </h3>
          <p style={{ color: '#94a3b8', fontSize: '0.92rem', maxWidth: '440px', margin: '0 auto 24px auto' }}>
            {loadError}
          </p>
          <button onClick={loadUserProjects} className="btn-secondary">
            <RefreshCw size={16} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !loadError && projects.length === 0 && (
        <div className="content-card" style={{ textAlign: 'center', padding: '72px 32px' }}>
          <div
            style={{
              width: '72px',
              height: '72px',
              borderRadius: '18px',
              background: 'linear-gradient(135deg, rgba(33, 57, 92, 0.4) 0%, rgba(14, 23, 41, 0.9) 100%)',
              border: '1px solid rgba(226, 181, 60, 0.35)',
              color: '#f3c958',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '20px',
              boxShadow: '0 0 24px rgba(226, 181, 60, 0.2)'
            }}
          >
            <FolderKanban size={36} />
          </div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '8px', fontWeight: 600 }}>No projects yet</h2>
          <p
            style={{
              color: '#94a3b8',
              maxWidth: '440px',
              margin: '0 auto 28px auto',
              fontSize: '0.95rem',
              lineHeight: 1.6
            }}
          >
            Create your first project to start building your meeting archive.
          </p>
          <Link to="/projects/new" className="btn-gold">
            <PlusCircle size={18} />
            <span>Create Project</span>
          </Link>
        </div>
      )}

      {/* Projects List & Transcript Archive */}
      {!loading && !loadError && projects.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: '8px',
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={18} color="#f3c958" />
              <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#f8fafc', margin: 0 }}>
                Transcript Archive ({projects.length})
              </h2>
            </div>
            <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
              Sorted by most recently modified
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {projects.map((project) => {
              const displayClient = project.client_name || project.client_or_project || 'Internal';
              const isTeamProject = project.ownership_type === 'team' || !!project.team_id;

              return (
                <div
                  key={project.id}
                  className="content-card"
                  style={{
                    padding: '22px 24px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                    position: 'relative',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: '14px'
                    }}
                  >
                    <div style={{ flex: '1 1 340px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                        <Link
                          to={`/projects/${project.id}`}
                          style={{
                            fontSize: '1.2rem',
                            fontWeight: 600,
                            color: '#f8fafc',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px'
                          }}
                        >
                          <span>{project.title}</span>
                        </Link>
                        {isTeamProject ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              background: 'rgba(226, 181, 60, 0.15)',
                              color: '#f3c958',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                            }}
                          >
                            <Users size={12} />
                            <span>Team</span>
                          </span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '12px',
                              background: 'rgba(255, 255, 255, 0.05)',
                              color: '#94a3b8',
                              fontSize: '0.74rem',
                            }}
                          >
                            <User size={12} />
                            <span>Personal</span>
                          </span>
                        )}
                      </div>

                      {/* Metadata row */}
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '16px',
                          fontSize: '0.84rem',
                          color: '#94a3b8'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Tag size={14} color="#f3c958" />
                          <span style={{ color: '#cbd5e1' }}>
                            {project.meeting_type || 'Unspecified Type'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Building size={14} color="#f3c958" />
                          <span style={{ color: '#cbd5e1' }}>
                            {displayClient}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Calendar size={14} color="#f3c958" />
                          <span>Meeting: {formatDate(project.meeting_date)}</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Clock size={14} color="#94a3b8" />
                          <span>Last Updated: {formatTimestamp(project.updated_at)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions Buttons */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <Link
                        to={`/projects/${project.id}`}
                        className="btn-primary"
                        style={{
                          padding: '8px 16px',
                          fontSize: '0.88rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <span>Open</span>
                        <ArrowRight size={15} />
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteConfirmId(project.id);
                          setDeleteError(null);
                        }}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '8px',
                          background: 'rgba(239, 68, 68, 0.1)',
                          border: '1px solid rgba(239, 68, 68, 0.25)',
                          color: '#fca5a5',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontSize: '0.85rem',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <Trash2 size={15} />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Project Delete Confirmation Dialog */}
      {requestSentBanner}

      {deleteConfirmId && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 11, 20, 0.85)',
            backdropFilter: 'blur(8px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            className="content-card"
            style={{
              maxWidth: '460px',
              width: '100%',
              padding: '32px',
              borderRadius: '16px',
              background: '#16263F',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px' }}>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <Trash2 size={22} color="#ef4444" />
              </div>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 600, color: '#f8fafc', margin: 0 }}>
                  {isRequestMode(deleteConfirmId) ? 'Do you want to delete this project?' : 'Delete project?'}
                </h3>
              </div>
            </div>

            {isRequestMode(deleteConfirmId) ? (
              <>
                <p data-testid="delete-request-explainer" style={{ color: '#cbd5e1', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '8px' }}>
                  Only the team owner can delete a team project. We will send your request to the owner, and they can approve or reject it.
                </p>
                <p style={{ color: '#94a3b8', fontSize: '0.88rem', lineHeight: 1.5, marginBottom: '12px' }}>
                  The project stays exactly as it is until the owner decides.
                </p>
                <input
                  data-testid="delete-request-reason"
                  type="text"
                  value={deleteReason}
                  maxLength={300}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Reason for the owner (optional)"
                  style={{ width: '100%', marginBottom: '20px', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(148,163,184,0.35)', background: '#ffffff', color: '#16263F', fontSize: '0.9rem', boxSizing: 'border-box' }}
                />
              </>
            ) : (
              <>
                <p style={{ color: '#cbd5e1', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '8px' }}>
                  This project will be moved to Recently Deleted.
                </p>
                <p style={{ color: '#94a3b8', fontSize: '0.88rem', lineHeight: 1.5, marginBottom: '24px' }}>
                  You can restore it for 30 days.
                </p>
              </>
            )}

            {deleteError && (
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  marginBottom: '20px',
                  color: '#fca5a5',
                  fontSize: '0.85rem'
                }}
              >
                {deleteError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={() => {
                  setDeleteConfirmId(null);
                  setDeleteError(null);
                }}
                className="btn-secondary"
                style={{ padding: '10px 18px', fontSize: '0.9rem' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingId !== null}
                onClick={() => handleDelete(deleteConfirmId)}
                style={{
                  padding: '10px 20px',
                  borderRadius: '8px',
                  background: '#ef4444',
                  border: 'none',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  cursor: deletingId !== null ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  transition: 'background 0.15s ease'
                }}
              >
                {deletingId !== null ? (
                  <>
                    <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                    <span>{isRequestMode(deleteConfirmId) ? 'Sending request...' : 'Deleting project...'}</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={16} />
                    <span data-testid="delete-confirm-label">{isRequestMode(deleteConfirmId) ? 'Send request to owner' : 'Delete'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

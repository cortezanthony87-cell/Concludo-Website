import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth/AuthContext';
import { useFeatureAccess } from '../../lib/permissions/usePermissions';
import { isActionTimelineFeatureFlagEnabled } from '../../lib/outputs/timeline/featureFlag';
import { ActionTimelinePopover } from '../../components/actions/ActionTimelinePopover';
import {
  togglePick,
  timelineSelectionNote,
  blockedGenerateNote,
  resolvePickedActions,
  TIMELINE_MESSAGES,
  TIMELINE_MIN_PICKS,
  canGenerateTimeline,
} from '../../lib/actions/timelineSelection';
import { ActionHubSummary, SummaryFilterKey } from '../../components/actions/ActionHubSummary';
import { isActionHubSummaryV2Enabled } from '../../lib/actions/actionHubSummaryFlag';
import {
  fetchActions,
  saveAction,
  updateAction,
  softDeleteAction,
  restoreAction,
  compareActionsByPriorityAndDue,
  canUserEditAction,
} from '../../lib/actions/actionClient';
import {
  ActionRecord,
  ActionStatus,
  ActionPriority,
  STATUS_LABELS,
  PRIORITY_LABELS,
} from '../../lib/actions/types';
import { approveCandidate, dismissCandidate, fetchCandidates } from '../../lib/actions/actionCandidates';
import {
  ActionHubScope,
  ActionVisibility,
  ACTION_HUB_SCOPE_OPTIONS,
  DEFAULT_ACTION_HUB_SCOPE,
  SHARE_ASSIGNEE_CONFIRM,
  filterActionsByScope,
  isActionHubScope,
  scopeOption,
  scopeUsesTeamPicker,
  setActionVisibility,
  visibilityLabel,
  visibilityOf,
} from '../../lib/actions/actionVisibility';
import { fetchUserTeams } from '../../lib/teams/teamClient';
import { calculateActionBuckets, getActionBucket } from '../../lib/actions/actionBuckets';
import { parsePlanFields, sourceLabel, isUnclearTitle, summarisePlans, matchesPlanFilter, buildPlanContext, effectiveStage, relatedRow } from '../../lib/actions/actionPlans';
import { melbourneToday, effectiveStatus } from '../../lib/intel/actionStatus';
import {
  parseActionRegisterCsv,
  importActionBatch,
  reverseImportBatch,
  restoreImportBatch,
  computeContentHash,
  checkDuplicateBatch,
  ImportedActionRow,
} from '../../lib/actions/actionImport';
import { parseUploadedFile } from '../../lib/intelligence/fileParser';
import {
  runDocumentActionAgent,
  saveDocumentActionsToHub,
  ExtractedDocumentAction,
  DocumentAgentRunResult,
} from '../../lib/actions/documentActionAgent';
import { createCalendarItem } from '../../lib/calendar/calendarClient';
import { groupCandidates, recentlyAdded } from '../../lib/actions/candidateGroups';
import '../../styles/action-hub.css';

interface CandidateSuggestion {
  id: string;
  title: string;
  ownerLabel: string;
  ownerBasis: 'stated' | 'inferred' | 'unresolved';
  priority: 'high' | 'medium' | 'low';
  dueText: string;
  dueBasis: 'stated' | 'inferred' | 'none';
  project: string;
  quote: string;
  isDuplicate?: boolean;
  rawCandidate?: any;
  sourceKey: string;
  meetingTitle?: string | null;
  meetingDate?: string | null;
  projectTitle?: string | null;
  createdAt?: string | null;
}

const ALL_STATUSES_TAB = 'all_statuses';

export const ActionHubPage: React.FC = () => {
  const navigate = useNavigate();
  const { supabase, user, profile } = useAuth();
  const { isAllowed: canExportTimeline } = useFeatureAccess('action_timeline_export');
  const showTimelineButton = isActionTimelineFeatureFlagEnabled(user, profile);
  const isSummaryV2 = isActionHubSummaryV2Enabled(user, profile);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  // Timeline report picks live in this page only. They are never saved and never change a status.
  const [timelinePickedIds, setTimelinePickedIds] = useState<string[]>([]);
  const [timelineNotice, setTimelineNotice] = useState<string | null>(null);
  const timelineTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const mobileTimelineTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const [activeTimelineTrigger, setActiveTimelineTrigger] = useState<'desktop' | 'mobile'>('desktop');

  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Scope & Tab state
  // The selected view is remembered for this browser tab session.
  const [scope, setScopeState] = useState<ActionHubScope>(() => {
    try {
      const saved = window.sessionStorage.getItem('concludo_action_hub_scope');
      return isActionHubScope(saved) ? saved : DEFAULT_ACTION_HUB_SCOPE;
    } catch {
      return DEFAULT_ACTION_HUB_SCOPE;
    }
  });
  const setScope = useCallback((next: ActionHubScope) => {
    setScopeState(next);
    try {
      window.sessionStorage.setItem('concludo_action_hub_scope', next);
    } catch {
      /* storage unavailable: the choice is kept in memory only */
    }
  }, []);
  const [userTeams, setUserTeams] = useState<{ id: string; name: string }[]>([]);
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const teamFilterId = scopeUsesTeamPicker(scope) ? teamFilter : 'all';
  const [candidateVisibility, setCandidateVisibility] = useState<ActionVisibility>('personal');
  const [reviewHasTeamProject, setReviewHasTeamProject] = useState(false);
  const [activeTab, setActiveTab] = useState<string>(ALL_STATUSES_TAB);
  const [activeSummaryFilter, setActiveSummaryFilter] = useState<SummaryFilterKey>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [planFilter, setPlanFilter] = useState<{ planKey: string; stage?: string | null } | null>(null);
  const [recentOnly, setRecentOnly] = useState(false);

  // Modals & Drawers
  const [showReviewPanel, setShowReviewPanel] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTab, setImportTab] = useState<'document' | 'csv'>('document');
  // Document Agent state
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docExtracting, setDocExtracting] = useState(false);
  const [docExtractResult, setDocExtractResult] = useState<DocumentAgentRunResult | null>(null);
  const [docActions, setDocActions] = useState<ExtractedDocumentAction[]>([]);
  const [docRawText, setDocRawText] = useState('');
  const [docPromptDate, setDocPromptDate] = useState('');
  const [docGlobalCalendar, setDocGlobalCalendar] = useState(true);
  const [docSaving, setDocSaving] = useState(false);

  // CSV Import state
  const [importRows, setImportRows] = useState<ImportedActionRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importRawCsv, setImportRawCsv] = useState('');
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [lastBatchId, setLastBatchId] = useState<string | null>(null);
  const [lastBatchUndone, setLastBatchUndone] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Create form state
  const [createKind, setCreateKind] = useState<'task' | 'event' | 'reminder'>('task');
  const [createTitle, setCreateTitle] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createPriority, setCreatePriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [createDueDate, setCreateDueDate] = useState('');
  const [createAllDay, setCreateAllDay] = useState(true);
  const [createCalendarReminder, setCreateCalendarReminder] = useState(false);
  const [createProject, setCreateProject] = useState('General');
  const [createSaving, setCreateSaving] = useState(false);

  const handleCloseImportModal = () => {
    setShowImportModal(false);
    setImportRows([]);
    setDocFile(null);
    setDocExtractResult(null);
    setDocActions([]);
    setDocRawText('');
    setDocPromptDate('');
    setDuplicateWarning(null);
    setImportFileName('');
    setImportRawCsv('');
  };

  const handleImportDocumentActions = async () => {
    if (!user?.id || !docFile) return;
    setDocSaving(true);
    try {
      const res = await saveDocumentActionsToHub(supabase, user.id, {
        actions: docActions,
        documentName: docFile.name,
        documentRawText: docRawText,
        projectId: actions[0]?.project_id || null,
        globalDateOverride: docPromptDate || undefined,
      });
      if (res.success) {
        setLastBatchId(res.batchId);
        setLastBatchUndone(false);
        const calMsg = res.calendarCount > 0 ? ` and ${res.calendarCount} added to Calendar` : '';
        showToast(res.warning || `Successfully imported ${res.actionsCount} actions${calMsg}.`);
        handleCloseImportModal();
        const { data: refreshed } = await fetchActions(supabase);
        if (refreshed) setActions(refreshed);
      } else {
        showToast(`Import error: ${res.error || 'Server error'}`);
      }
    } catch (err: any) {
      showToast(`Import error: ${err?.message || 'Server error'}`);
    } finally {
      setDocSaving(false);
    }
  };

  const handleImportCsvActions = async () => {
    if (!user?.id) return;
    setImporting(true);
    try {
      const res = await importActionBatch(supabase, user.id, importRows, null, importFileName || 'action_plan.csv', importRawCsv);
      if (res.success) {
        setLastBatchId(res.batchId);
        setLastBatchUndone(false);
        showToast(res.warning || `Imported ${res.count} actions successfully.`);
        handleCloseImportModal();
        const { data: refreshed } = await fetchActions(supabase);
        if (refreshed) setActions(refreshed);
      } else {
        showToast(`Import error: ${res.error || 'Server error'}`);
      }
    } catch (err: any) {
      showToast(`Import error: ${err?.message || 'Server error'}`);
    } finally {
      setImporting(false);
    }
  };

  const handleUndoBatch = async () => {
    if (!user?.id || !lastBatchId) return;
    const res = await reverseImportBatch(supabase, lastBatchId, user.id);
    if (res.success) {
      showToast('Import batch undone.');
      setLastBatchUndone(true);
      const { data: refreshed } = await fetchActions(supabase);
      if (refreshed) setActions(refreshed);
    } else {
      showToast(`Could not reverse batch: ${res.error || 'Server error'}`);
    }
  };

  const handleRestoreBatch = async () => {
    if (!user?.id || !lastBatchId) return;
    const res = await restoreImportBatch(supabase, lastBatchId, user.id);
    if (res.success) {
      showToast('Import batch restored.');
      setLastBatchUndone(false);
      const { data: refreshed } = await fetchActions(supabase);
      if (refreshed) setActions(refreshed);
    } else {
      showToast(`Could not restore batch: ${res.error || 'Server error'}`);
    }
  };

  // Action Command Hub Edit Controls state
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [menuPlacement, setMenuPlacement] = useState<'down' | 'up'>('down');

  const handleToggleMenu = (
    menuKey: string,
    triggerEl: HTMLElement,
    rowIdx: number,
    totalRows: number
  ) => {
    if (openMenu === menuKey) {
      setOpenMenu(null);
    } else {
      activeTriggerRef.current = triggerEl;
      const rect = triggerEl.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const isNearBottomRow = rowIdx > 0 && rowIdx >= totalRows - 3;
      const shouldDropUp = isNearBottomRow || (spaceBelow < 180 && rect.top > 160);
      setMenuPlacement(shouldDropUp ? 'up' : 'down');
      setOpenMenu(menuKey);
    }
  };
  const [deleteModalTask, setDeleteModalTask] = useState<ActionRecord | null>(null);
  const [deleteCalendarItem, setDeleteCalendarItem] = useState(false);
  const [toastState, setToastState] = useState<{
    msg: string;
    undo?: boolean;
    actionText?: string;
    onAction?: () => void;
    secondaryActionText?: string;
    onSecondaryAction?: () => void;
  } | null>(null);
  const toastTimerRef = React.useRef<any>(null);
  const deletedActionsRef = React.useRef<ActionRecord[]>([]);
  const activeTriggerRef = React.useRef<HTMLElement | null>(null);

  // Calendar linking & auto-fill
  const [linkedCalendarIds, setLinkedCalendarIds] = useState<Set<string>>(new Set());
  const [calendarPromptTask, setCalendarPromptTask] = useState<ActionRecord | null>(null);
  const [calendarPromptDate, setCalendarPromptDate] = useState<string>('');
  const [calendarSaving, setCalendarSaving] = useState(false);

  // Edit Action Item modal state
  const [editModalTask, setEditModalTask] = useState<ActionRecord | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState("");
  const [editTaskDueDate, setEditTaskDueDate] = useState("");
  const [editTaskAssignee, setEditTaskAssignee] = useState("");
  const [editTaskPriority, setEditTaskPriority] = useState<ActionPriority>("normal");
  const [editTaskStatus, setEditTaskStatus] = useState<ActionStatus>("not_started");
  const [editSyncCalendar, setEditSyncCalendar] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Floating horizontal scrollbar state (Hardware-accurate pointer-captured draggable scrollbar)
  const tableWrapperRef = React.useRef<HTMLDivElement>(null);
  const [showFloatingScroll, setShowFloatingScroll] = useState(false);
  const [floatingScrollPos, setFloatingScrollPos] = useState({ left: 0, width: 0 });
  const [tableScrollLeft, setTableScrollLeft] = useState(0);
  const [tableScrollMetrics, setTableScrollMetrics] = useState({ scrollWidth: 1, clientWidth: 1 });
  const isDraggingThumb = React.useRef(false);
  const dragStartClientX = React.useRef(0);
  const dragStartScrollLeft = React.useRef(0);

  const showToast = useCallback((payload: string | {
    message: string;
    undo?: boolean;
    actionText?: string;
    onAction?: () => void;
    secondaryActionText?: string;
    onSecondaryAction?: () => void;
  }, undo: boolean = false) => {
    if (typeof payload === 'string') {
      setToastState({ msg: payload, undo });
    } else {
      setToastState({
        msg: payload.message,
        undo: payload.undo || false,
        actionText: payload.actionText,
        onAction: payload.onAction,
        secondaryActionText: payload.secondaryActionText,
        onSecondaryAction: payload.onSecondaryAction,
      });
    }
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastState(null);
    }, 6000);
  }, []);

  // Close open dropdown when clicking outside
  // Teams the user belongs to, for the optional team picker (shown for 2 or more).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await fetchUserTeams(supabase);
      if (cancelled || !data) return;
      setUserTeams(data.map((t) => ({ id: t.id, name: t.name })).sort((a, b) => a.name.localeCompare(b.name)));
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, user?.id]);

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.ach-dd')) {
        setOpenMenu(null);
        activeTriggerRef.current?.focus();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };
    document.addEventListener('click', handleGlobalClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleGlobalClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Suggestions state
  const [candidates, setCandidates] = useState<CandidateSuggestion[]>([]);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<Record<string, boolean>>({});

  // v40: the Personal or Shared choice is offered only when a candidate's project has a team.
  useEffect(() => {
    if (!showReviewPanel) return;
    const projectIds = Array.from(
      new Set(candidates.map((c: any) => (c.rawCandidate || c).project_id).filter(Boolean))
    ) as string[];
    if (projectIds.length === 0) {
      setReviewHasTeamProject(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('projects')
        .select('id, ownership_type, team_id')
        .in('id', projectIds);
      if (!cancelled) {
        setReviewHasTeamProject(
          (data || []).some((p: any) => p.ownership_type === 'team' && !!p.team_id)
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showReviewPanel, candidates, supabase]);

  const now = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => melbourneToday(now), [now]);

  // Load real candidates from Supabase (only if any exist)
  const loadCandidates = useCallback(async () => {
    if (!user?.id) {
      setCandidates([]);
      return;
    }
    try {
      const { data, error: cErr } = await fetchCandidates(supabase);
      if (!cErr && Array.isArray(data) && data.length > 0) {
        // Look up which meeting and project each suggestion came from.
        const outputIds = Array.from(new Set(data.map((c: any) => c.source_id).filter(Boolean)));
        const projectIds = Array.from(new Set(data.map((c: any) => c.project_id).filter(Boolean)));
        const metaById: Record<string, any> = {};
        const projectById: Record<string, string> = {};
        try {
          if (outputIds.length > 0) {
            const { data: outs } = await supabase.from('outputs').select('id, meta:json_content->meta').in('id', outputIds as string[]);
            (outs || []).forEach((o: any) => { metaById[o.id] = o.meta || {}; });
          }
          if (projectIds.length > 0) {
            const { data: projs } = await supabase.from('projects').select('id, title').in('id', projectIds as string[]);
            (projs || []).forEach((pr: any) => { projectById[pr.id] = pr.title; });
          }
        } catch { /* labels are a convenience; the suggestions still load */ }
        setCandidates(
          data.map((c: any) => ({
            sourceKey: c.source_id || `${c.source_type || 'source'}:${String(c.created_at || '').slice(0, 13)}`,
            meetingTitle: metaById[c.source_id]?.title || null,
            meetingDate: metaById[c.source_id]?.meetingDate || null,
            projectTitle: projectById[c.project_id] || null,
            createdAt: c.created_at || null,
            id: c.id,
            title: c.title || 'Untitled task',
            ownerLabel: c.proposed_owner_label || 'unassigned',
            ownerBasis: c.owner_basis || 'inferred',
            priority: c.proposed_priority || 'medium',
            dueText: c.proposed_due || 'none found',
            dueBasis: c.due_basis || 'none',
            project: projectById[c.project_id] || 'General',
            quote: c.source_excerpt || '',
            isDuplicate: !!c.duplicate_of_action_id,
            rawCandidate: c,
          }))
        );
      } else {
        setCandidates([]);
      }
    } catch {
      setCandidates([]);
    }
  }, [supabase]);

  // Load actions from Supabase
  const loadActions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchErr } = await fetchActions(supabase);
      if (fetchErr) {
        setError('Could not load actions. Please retry.');
      } else {
        setActions(data || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load actions');
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  // Load active calendar items linked to actions
  const loadCalendarLinks = useCallback(async () => {
    if (!user?.id) return;
    try {
      const { data: calItems, error: calErr } = await supabase
        .from('calendar_items')
        .select('id, source_id, source_reference')
        .eq('creator_id', user.id)
        .is('deleted_at', null);

      if (!calErr && calItems) {
        const linked = new Set<string>();
        calItems.forEach((ci: any) => {
          if (ci.source_id) linked.add(ci.source_id);
          if (ci.source_reference) linked.add(ci.source_reference);
        });
        setLinkedCalendarIds(linked);
      }
    } catch (err) {
      console.warn('Could not load calendar links:', err);
    }
  }, [supabase, user?.id]);

  useEffect(() => {
    loadActions();
    loadCandidates();
    loadCalendarLinks();
  }, [loadActions, loadCandidates, loadCalendarLinks]);

  // Floating horizontal scrollbar visibility and geometry
  const checkScroll = useCallback(() => {
    const wrap = tableWrapperRef.current;
    if (!wrap) {
      setShowFloatingScroll(false);
      return;
    }

    const hasOverflow = wrap.scrollWidth > wrap.clientWidth + 2;
    if (!hasOverflow) {
      setShowFloatingScroll(false);
      return;
    }

    const rect = wrap.getBoundingClientRect();
    const windowHeight = window.innerHeight || document.documentElement.clientHeight;

    // Table top has entered viewport and table bottom extends below viewport bottom
    const isTableTopVisible = rect.top < windowHeight - 40;
    const isTableBottomBelow = rect.bottom > windowHeight + 10;

    if (isTableTopVisible && isTableBottomBelow) {
      setShowFloatingScroll(true);
      setTableScrollMetrics({
        scrollWidth: wrap.scrollWidth,
        clientWidth: wrap.clientWidth,
      });
      setTableScrollLeft(wrap.scrollLeft);
      setFloatingScrollPos({
        left: Math.max(0, rect.left),
        width: rect.width,
      });
    } else {
      setShowFloatingScroll(false);
    }
  }, []);

  const handleTableScroll = useCallback(() => {
    const wrap = tableWrapperRef.current;
    if (!wrap) return;
    setTableScrollLeft(wrap.scrollLeft);
  }, []);

  // Thumb drag and track interaction logic
  const trackWidth = floatingScrollPos.width;
  const { scrollWidth, clientWidth } = tableScrollMetrics;
  const maxScrollLeft = Math.max(1, scrollWidth - clientWidth);
  const thumbWidth = Math.max(48, Math.round((clientWidth / Math.max(1, scrollWidth)) * trackWidth));
  const maxThumbLeft = Math.max(1, trackWidth - thumbWidth);
  const thumbLeft = Math.max(0, Math.min(maxThumbLeft, Math.round((tableScrollLeft / maxScrollLeft) * maxThumbLeft)));

  const handleThumbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    isDraggingThumb.current = true;
    dragStartClientX.current = e.clientX;
    dragStartScrollLeft.current = tableWrapperRef.current?.scrollLeft || 0;

    const onPointerMove = (moveEvt: PointerEvent) => {
      if (!isDraggingThumb.current || !tableWrapperRef.current) return;
      const deltaX = moveEvt.clientX - dragStartClientX.current;
      const scrollRatio = maxScrollLeft / maxThumbLeft;
      const targetScrollLeft = Math.max(0, Math.min(maxScrollLeft, dragStartScrollLeft.current + deltaX * scrollRatio));
      tableWrapperRef.current.scrollLeft = targetScrollLeft;
      setTableScrollLeft(targetScrollLeft);
    };

    const onPointerUp = () => {
      isDraggingThumb.current = false;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tableWrapperRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const targetThumbLeft = Math.max(0, Math.min(maxThumbLeft, clickX - thumbWidth / 2));
    const targetScrollLeft = (targetThumbLeft / maxThumbLeft) * maxScrollLeft;
    tableWrapperRef.current.scrollLeft = targetScrollLeft;
    setTableScrollLeft(targetScrollLeft);
  };

  const handleTrackWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!tableWrapperRef.current) return;
    tableWrapperRef.current.scrollLeft += (e.deltaX || e.deltaY);
    setTableScrollLeft(tableWrapperRef.current.scrollLeft);
  };

  // Add to Calendar handlers
  const handleAddToCalendarClick = async (row: ActionRecord) => {
    if (!user?.id) return;

    // If the action has a valid due date (YYYY-MM-DD), automatically fill out and add to calendar immediately
    if (row.due_date && /^\d{4}-\d{2}-\d{2}$/.test(row.due_date)) {
      try {
        const calPriority = row.priority === 'high' ? 'high' : row.priority === 'low' ? 'low' : 'medium';
        const calStatus = row.status === 'completed' ? 'completed' : 'open';
        const { data: calItem, error: calErr } = await createCalendarItem(supabase, {
          creator_id: user.id,
          type: 'task',
          title: row.action_title,
          description: row.action_description || undefined,
          due_date: row.due_date,
          owner_name: row.owner_name || row.assigned_user_name || undefined,
          status: calStatus,
          priority: calPriority,
          source_type: 'other',
          source_id: row.id,
          source_reference: row.id,
          source_title: row.projects?.title || row.projects?.project_name || 'Action Command Hub',
          project_id: row.project_id || null,
          visibility: 'private',
        });

        if (!calErr && calItem) {
          setLinkedCalendarIds((prev) => new Set(prev).add(row.id));
          showToast(`Added "${row.action_title}" to Concludo Calendar for ${row.due_date}.`);
        } else {
          showToast(`Could not add to Calendar: ${calErr || 'Server error'}`);
        }
      } catch (err: any) {
        showToast(`Could not add to Calendar: ${err?.message || 'Server error'}`);
      }
    } else {
      // If action has no due date ('Unscheduled'), open auto-filled modal prompting for date
      setCalendarPromptTask(row);
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date());
      setCalendarPromptDate(today);
    }
  };

  const handleConfirmCalendarPrompt = async () => {
    if (!user?.id || !calendarPromptTask || !calendarPromptDate) return;
    setCalendarSaving(true);
    try {
      // 1. Update the action's due_date in action_tracker
      const { error: updateErr } = await updateAction(supabase, calendarPromptTask.id, {
        due_date: calendarPromptDate,
      });
      if (updateErr) {
        console.warn('Could not update action due date:', updateErr);
      }

      // 2. Create the calendar item
      const calPriority = calendarPromptTask.priority === 'high' ? 'high' : calendarPromptTask.priority === 'low' ? 'low' : 'medium';
      const calStatus = calendarPromptTask.status === 'completed' ? 'completed' : 'open';
      const { data: calItem, error: calErr } = await createCalendarItem(supabase, {
        creator_id: user.id,
        type: 'task',
        title: calendarPromptTask.action_title,
        description: calendarPromptTask.action_description || undefined,
        due_date: calendarPromptDate,
        owner_name: calendarPromptTask.owner_name || calendarPromptTask.assigned_user_name || undefined,
        status: calStatus,
        priority: calPriority,
        source_type: 'other',
        source_id: calendarPromptTask.id,
        source_reference: calendarPromptTask.id,
        source_title: calendarPromptTask.projects?.title || calendarPromptTask.projects?.project_name || 'Action Command Hub',
        project_id: calendarPromptTask.project_id || null,
        visibility: 'private',
      });

      if (!calErr && calItem) {
        setLinkedCalendarIds((prev) => new Set(prev).add(calendarPromptTask.id));
        setActions((prev) =>
          prev.map((a) => (a.id === calendarPromptTask.id ? { ...a, due_date: calendarPromptDate } : a))
        );
        showToast(`Scheduled and added "${calendarPromptTask.action_title}" to Concludo Calendar for ${calendarPromptDate}.`);
        setCalendarPromptTask(null);
      } else {
        showToast(`Could not add to Calendar: ${calErr || 'Server error'}`);
      }
    } catch (err: any) {
      showToast(`Could not add to Calendar: ${err?.message || 'Server error'}`);
    } finally {
      setCalendarSaving(false);
    }
  };

  // Edit Action handlers
  const handleOpenEditModal = (row: ActionRecord) => {
    setEditModalTask(row);
    setEditTaskTitle(row.action_title || "");
    setEditTaskDueDate(row.due_date || "");
    setEditTaskAssignee(row.assigned_user_name || row.owner_name || "");
    setEditTaskPriority((row.priority as ActionPriority) || "normal");
    setEditTaskStatus(row.status || "not_started");
    setEditSyncCalendar(linkedCalendarIds.has(row.id) || Boolean(row.due_date));
    setEditError(null);
  };

  const handleSaveEdit = async () => {
    if (!user?.id || !editModalTask) return;
    const trimmedTitle = editTaskTitle.trim();
    if (!trimmedTitle) {
      setEditError("Action title cannot be empty.");
      return;
    }
    setEditSaving(true);
    setEditError(null);
    try {
      const updatedPayload: any = {
        action_title: trimmedTitle,
        due_date: editTaskDueDate || null,
        assigned_user_name: editTaskAssignee.trim() || null,
        owner_name: editTaskAssignee.trim() || null,
        priority: editTaskPriority,
        status: editTaskStatus,
        old_status: editModalTask.status,
        old_priority: editModalTask.priority,
      };

      const { error: updErr } = await updateAction(supabase, editModalTask.id, updatedPayload);
      if (updErr) {
        setEditError(updErr.message || "Failed to update action");
        setEditSaving(false);
        return;
      }

      // Update local state immediately
      const updatedRecord: ActionRecord = {
        ...editModalTask,
        ...updatedPayload,
        updated_at: new Date().toISOString(),
      };
      setActions((prev) =>
        prev
          .map((a) => (a.id === editModalTask.id ? updatedRecord : a))
          .sort(compareActionsByPriorityAndDue)
      );

      // Handle calendar sync if requested or already linked
      if (editSyncCalendar && editTaskDueDate) {
        try {
          const { data: existingCal } = await supabase
            .from("calendar_items")
            .select("id")
            .eq("creator_id", user.id)
            .or(`source_id.eq.${editModalTask.id},source_reference.eq.${editModalTask.id}`)
            .is("deleted_at", null)
            .maybeSingle();

          const calPriority =
            editTaskPriority === "high" ? "high" : editTaskPriority === "low" ? "low" : "medium";
          const calStatus = editTaskStatus === "completed" ? "completed" : "open";

          if (existingCal) {
            await supabase
              .from("calendar_items")
              .update({
                title: trimmedTitle,
                due_date: editTaskDueDate,
                owner_name: editTaskAssignee.trim() || undefined,
                priority: calPriority,
                status: calStatus,
                updated_at: new Date().toISOString(),
              })
              .eq("id", existingCal.id);
          } else {
            await createCalendarItem(supabase, {
              creator_id: user.id,
              type: "task",
              title: trimmedTitle,
              due_date: editTaskDueDate,
              owner_name: editTaskAssignee.trim() || undefined,
              status: calStatus,
              priority: calPriority,
              source_type: "other",
              source_id: editModalTask.id,
              source_reference: editModalTask.id,
              source_title:
                editModalTask.projects?.title ||
                editModalTask.projects?.project_name ||
                "Action Command Hub",
              project_id: editModalTask.project_id || null,
              visibility: "private",
            });
          }
          setLinkedCalendarIds((prev) => new Set(prev).add(editModalTask.id));
        } catch (calErr) {
          console.warn("Calendar sync error during edit:", calErr);
        }
      }

      showToast(`Saved changes to "${trimmedTitle}".`);
      setEditModalTask(null);
    } catch (err: any) {
      setEditError(err?.message || "Server error while saving");
    } finally {
      setEditSaving(false);
    }
  };
  // Compute metrics
  const bucketCounts = useMemo(() => {
    const scopedActions = filterActionsByScope(actions, scope, user?.id, teamFilterId);
    return calculateActionBuckets(scopedActions, now);
  }, [actions, scope, teamFilterId, user?.id, now]);

  const handleSelectSummaryFilter = (filterKey: SummaryFilterKey) => {
    setActiveSummaryFilter(filterKey);
    if (!filterKey) {
      if (['overdue', 'due_today', 'upcoming', 'unscheduled', 'completed'].includes(activeTab)) {
        setActiveTab(ALL_STATUSES_TAB);
      }
      return;
    }
    if (filterKey === 'overdue') setActiveTab('overdue');
    else if (filterKey === 'due_today') setActiveTab('due_today');
    else if (filterKey === 'upcoming') setActiveTab('upcoming');
    else if (filterKey === 'unscheduled') setActiveTab('unscheduled');
    else if (filterKey === 'completed') setActiveTab('completed');
  };

  // Filtered rows for grid
  const planCtx = useMemo(() => buildPlanContext(actions as any), [actions]);

  const displayedActions = useMemo(() => {
    let list = actions;

    // Scope filter
    list = filterActionsByScope(list, scope, user?.id, teamFilterId);

    // Filter by activeSummaryFilter or activeTab
    const effectiveFilter =
      activeSummaryFilter ||
      (activeTab === 'due_today'
        ? 'due_today'
        : activeTab === 'overdue'
        ? 'overdue'
        : activeTab === 'upcoming'
        ? 'upcoming'
        : activeTab === 'unscheduled'
        ? 'unscheduled'
        : activeTab === 'completed'
        ? 'completed'
        : null);

    if (effectiveFilter === 'due_today') {
      list = list.filter((a) => getActionBucket(a, now) === 'Due today');
    } else if (effectiveFilter === 'overdue') {
      list = list.filter((a) => getActionBucket(a, now) === 'Overdue');
    } else if (effectiveFilter === 'upcoming') {
      list = list.filter((a) => a.due_date && a.due_date.slice(0, 10) > todayStr && a.status !== 'completed');
    } else if (effectiveFilter === 'unscheduled') {
      list = list.filter((a) => !a.due_date && a.status !== 'completed');
    } else if (effectiveFilter === 'completed') {
      list = list.filter((a) => a.status === 'completed');
    } else if (effectiveFilter === 'in_progress') {
      list = list.filter((a) => effectiveStatus(a) === 'in_progress');
    } else if (effectiveFilter === 'waiting') {
      list = list.filter((a) => effectiveStatus(a) === 'waiting');
    } else if (effectiveFilter === 'blocked') {
      list = list.filter((a) => effectiveStatus(a) === 'blocked');
    } else if (effectiveFilter === 'pending') {
      list = list.filter((a) => getActionBucket(a, now) === 'Pending');
    }

    // Plan and stage filter
    if (planFilter) {
      list = list.filter((a) => matchesPlanFilter(a as any, planFilter, planCtx));
    }

    // Recently added: last 7 days, newest first
    if (recentOnly) {
      list = recentlyAdded(list as any, now, 7) as any;
    }

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (a) =>
          a.action_title.toLowerCase().includes(q) ||
          (a.owner_name && a.owner_name.toLowerCase().includes(q)) ||
          (a.assigned_user_name && a.assigned_user_name.toLowerCase().includes(q)) ||
          (a.projects?.title && a.projects.title.toLowerCase().includes(q))
      );
    }

    return list;
  }, [actions, scope, teamFilterId, user?.id, activeTab, searchQuery, now, todayStr, planFilter, planCtx, recentOnly]);

  const planSummaries = useMemo(() => {
    const visible = filterActionsByScope(actions, scope, user?.id, teamFilterId);
    return summarisePlans(visible as any, now);
  }, [actions, scope, teamFilterId, user?.id, now]);

  const currentViewLabel = useMemo(() => {
    if (activeSummaryFilter === 'in_progress') return 'In progress';
    if (activeSummaryFilter === 'waiting') return 'Waiting';
    if (activeSummaryFilter === 'blocked') return 'Blocked';
    if (activeSummaryFilter === 'pending') return 'Pending';
    if (activeTab === 'due_today') return 'Due today';
    if (activeTab === 'overdue') return 'Overdue';
    if (activeTab === 'upcoming') return 'Upcoming';
    if (activeTab === 'unscheduled') return 'Unscheduled';
    if (activeTab === 'completed') return 'Completed';
    return scopeOption(scope).label;
  }, [activeTab, activeSummaryFilter, scope]);

  const currentFilterDesc = useMemo(() => {
    const parts: string[] = [];
    if (activeTab === ALL_STATUSES_TAB) {
      parts.push('all statuses');
    } else {
      parts.push(currentViewLabel.toLowerCase());
    }
    if (searchQuery.trim()) {
      parts.push(`matching "${searchQuery.trim()}"`);
    }
    return parts.join(', ');
  }, [activeTab, currentViewLabel, searchQuery]);

  const timelinePickedActions = useMemo(
    () => resolvePickedActions(actions, timelinePickedIds),
    [actions, timelinePickedIds]
  );
  const timelinePickedSet = useMemo(() => new Set(timelinePickedActions.map((a) => a.id)), [timelinePickedActions]);
  const timelinePickCount = timelinePickedActions.length;
  const timelineNote = timelineNotice ?? timelineSelectionNote(timelinePickCount);

  const handleTimelinePick = (id: string) => {
    const result = togglePick(timelinePickedActions.map((a) => a.id), id);
    setTimelinePickedIds(result.ids);
    setTimelineNotice(result.refused ? TIMELINE_MESSAGES.max : null);
    setOpenMenu(null);
  };

  const handleTimelineClear = () => {
    setTimelinePickedIds([]);
    setTimelineNotice(null);
    setIsTimelineOpen(false);
  };

  const handleTimelineGenerateClick = (trigger: 'desktop' | 'mobile') => {
    setActiveTimelineTrigger(trigger);
    const blocked = blockedGenerateNote(timelinePickCount);
    if (blocked) {
      setIsTimelineOpen(false);
      setTimelineNotice(blocked);
      return;
    }
    setTimelineNotice(null);
    if (!canExportTimeline) {
      showToast('Timeline PowerPoint is included in Pro.');
      return;
    }
    setIsTimelineOpen((prev) => (trigger === 'mobile' ? true : !prev));
  };

  // Attach scroll listener once displayedActions is available
  useEffect(() => {
    checkScroll();
    window.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('resize', checkScroll, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && tableWrapperRef.current) {
      ro = new ResizeObserver(() => checkScroll());
      ro.observe(tableWrapperRef.current);
    }

    return () => {
      window.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
      if (ro) ro.disconnect();
    };
  }, [checkScroll, displayedActions.length]);

  // Toggle complete
  const handleToggleComplete = async (action: ActionRecord) => {
    const nextStatus: ActionStatus = action.status === 'completed' ? 'not_started' : 'completed';
    await handleSetStatus(action, nextStatus);
  };

  // Set status handler with optimistic UI and rollback
  const handleSetStatus = async (action: ActionRecord, nextStatus: ActionStatus) => {
    if (action.status === nextStatus) {
      setOpenMenu(null);
      return;
    }
    const prevActions = [...actions];
    const updated = {
      ...action,
      status: nextStatus,
      completed_at: nextStatus === 'completed' ? new Date().toISOString() : null,
      completed_by: nextStatus === 'completed' ? user?.id || null : null,
      updated_at: new Date().toISOString(),
    };
    setActions((prev) => prev.map((a) => (a.id === action.id ? updated : a)));
    setOpenMenu(null);

    activeTriggerRef.current?.focus();
    const { error: updErr } = await updateAction(supabase, action.id, {
      status: nextStatus,
      old_status: action.status,
      completed_at: nextStatus === 'completed' ? new Date().toISOString() : null,
      completed_by: nextStatus === 'completed' ? user?.id || null : null,
    });
    if (updErr) {
      setActions(prevActions);
      showToast(`Could not save status: ${updErr.message}`);
    } else {
      const label = STATUS_LABELS[nextStatus] || nextStatus;
      showToast(`Status saved: ${label}. Dashboard updated.`);
    }
  };

  // Set priority handler with optimistic UI, re-sort, and rollback
  const handleSetPriority = async (action: ActionRecord, nextPriority: ActionPriority) => {
    if (action.priority === nextPriority) {
      setOpenMenu(null);
      return;
    }
    const prevActions = [...actions];
    const updated = {
      ...action,
      priority: nextPriority,
      updated_at: new Date().toISOString(),
    };
    const sorted = prevActions
      .map((a) => (a.id === action.id ? updated : a))
      .sort(compareActionsByPriorityAndDue);

    setActions(sorted);
    setOpenMenu(null);

    activeTriggerRef.current?.focus();
    const { error: updErr } = await updateAction(supabase, action.id, {
      priority: nextPriority,
      old_priority: action.priority,
    });
    if (updErr) {
      setActions(prevActions);
      showToast(`Could not save priority: ${updErr.message}`);
    } else {
      const label = PRIORITY_LABELS[nextPriority] || nextPriority;
      showToast(`Priority saved: ${label}. List re-ordered. Dashboard updated.`);
    }
  };

  // Delete task handler with soft delete, 30-day retention, and toast undo
  const handleDeleteTask = async () => {
    if (!deleteModalTask) return;
    const target = deleteModalTask;
    const prevActions = [...actions];
    deletedActionsRef.current.push(target);
    setActions((prev) => prev.filter((a) => a.id !== target.id));
    setDeleteModalTask(null);
    setOpenMenu(null);

    const { success, error: delErr } = await softDeleteAction(supabase, target.id);
    if (!success || delErr) {
      setActions(prevActions);
      deletedActionsRef.current = deletedActionsRef.current.filter((a) => a.id !== target.id);
      showToast(`Could not delete task: ${delErr?.message || 'Server error'}`);
      return;
    }

    if (deleteCalendarItem && target.id) {
      try {
        await supabase
          .from('calendar_items')
          .update({ deleted_at: new Date().toISOString() })
          .or(`source_id.eq.${target.id},source_reference.eq.${target.id}`);
        setLinkedCalendarIds((prev) => {
          const next = new Set(prev);
          next.delete(target.id);
          return next;
        });
      } catch {}
    }
    showToast('Task deleted. Dashboard updated.', true);
  };

  // Undo delete
  const handleUndoDelete = async () => {
    const restored = deletedActionsRef.current.pop();
    if (!restored) return;
    const { success, error: resErr } = await restoreAction(supabase, restored.id);
    if (success && !resErr) {
      if (restored.id) {
        try {
          await supabase
            .from('calendar_items')
            .update({ deleted_at: null })
            .or(`source_id.eq.${restored.id},source_reference.eq.${restored.id}`);
          setLinkedCalendarIds((prev) => new Set(prev).add(restored.id));
        } catch {}
      }
      setActions((prev) => [...prev, restored].sort(compareActionsByPriorityAndDue));
      showToast('Task restored.');
    } else {
      showToast(`Could not restore task: ${resErr?.message || 'Server error'}`);
    }
  };

  // Create task
  const handleSaveCreate = async () => {
    if (!createTitle.trim()) return;
    setCreateSaving(true);
    try {
      // Pick first project or null
      const projId = actions[0]?.project_id || null;
      const { data, error: saveErr } = await saveAction(supabase, {
        project_id: projId,
        action_title: createTitle.trim(),
        action_description: createDescription.trim() || null,
        priority: createPriority,
        due_date: createDueDate || null,
        all_day: createAllDay,
        status: 'not_started',
      });
      if (saveErr) {
        showToast(saveErr.message || 'Could not save the action.');
      } else if (data) {
        setActions((prev) => [...prev, data].sort(compareActionsByPriorityAndDue));

        // Also create Calendar item if user checked "Also add a calendar reminder"
        if (createCalendarReminder && user?.id && createDueDate) {
          try {
            await createCalendarItem(supabase, {
              creator_id: user.id,
              type: createKind === 'event' ? 'event' : 'task',
              title: createTitle.trim(),
              description: createDescription.trim() || undefined,
              due_date: createDueDate,
              status: 'open',
              priority: createPriority,
              source_type: 'other',
              source_title: 'Action Command Hub',
              source_reference: data.id,
              visibility: 'private',
            });
          } catch (calErr) {
            console.warn('Failed to add calendar item for created action:', calErr);
          }
        }

        setShowCreateModal(false);
        setCreateTitle('');
        setCreateDescription('');
        setCreateDueDate('');
        setCreateCalendarReminder(false);
      }
    } finally {
      setCreateSaving(false);
    }
  };

  // SVG Doughnut geometry
  const RAD = 46;
  const CIR = 2 * Math.PI * RAD;
  const GAP = 3;
  const C = {
    Completed: '#1E7A4C',
    Overdue: '#B3261E',
    'Due today': '#E2B53C',
    Pending: '#AEBBD3',
  };

  const donutSlices = useMemo(() => {
    const total = bucketCounts.total || 1;
    let offset = 0;
    const slices = [];

    const order: ('Completed' | 'Overdue' | 'Due today' | 'Pending')[] = [
      'Completed',
      'Overdue',
      'Due today',
      'Pending',
    ];

    for (const key of order) {
      let count = 0;
      if (key === 'Completed') count = bucketCounts.completed;
      if (key === 'Overdue') count = bucketCounts.overdue;
      if (key === 'Due today') count = bucketCounts.dueToday;
      if (key === 'Pending') count = bucketCounts.pending;

      if (count > 0 && bucketCounts.total > 0) {
        const len = (count / total) * CIR;
        slices.push({
          key,
          stroke: C[key],
          dashArray: `${Math.max(len - GAP, 1)} ${CIR}`,
          dashOffset: -offset,
          count,
          pct: Math.round((count / total) * 100),
        });
        offset += len;
      }
    }
    return slices;
  }, [bucketCounts, CIR, GAP]);

  // Status tabs: clicking the active tab again returns to all statuses
  // (the old scope tabs used to do this reset).
  const toggleStatusTab = (key: 'due_today' | 'overdue' | 'upcoming' | 'unscheduled' | 'completed') => {
    const isActive = activeTab === key || activeSummaryFilter === key;
    setActiveTab(isActive ? ALL_STATUSES_TAB : key);
    setActiveSummaryFilter(isActive ? null : key);
  };

  const scopeMeta = scopeOption(scope);
  const pickedTeam = scopeUsesTeamPicker(scope) ? userTeams.find((t) => t.id === teamFilter) : undefined;
  const viewingTitle = `Viewing: ${scopeMeta.label}${pickedTeam ? `, ${pickedTeam.name}` : ''}`;
  const viewingDescription = scopeMeta.description;

  return (
    <div className="ach-container">
      {/* Top Header */}
      <div className="ach-top">
        <div>
          <h1 className="ach-heading" style={{ fontSize: '24px' }}>
            Action Command Hub
          </h1>
          <div className="ach-view" aria-live="polite">
            <div className="ach-view-title" title={viewingTitle}>
              <b>{viewingTitle}</b>
            </div>
            <div className="ach-view-desc" title={viewingDescription}>
              {viewingDescription}
            </div>
            <div className="ach-note ach-view-tz">
              Timezone: Australia/Melbourne. Showing live verified records.
            </div>
          </div>
        </div>
        <div className="ach-top-actions">
          <select
            className="ach-scope-select"
            aria-label="Choose which actions to view"
            value={scope}
            onChange={(e) => setScope(e.target.value as ActionHubScope)}
          >
            {ACTION_HUB_SCOPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {userTeams.length >= 2 && (
            <select
              className="ach-scope-select ach-team-select"
              aria-label="Choose which team to view"
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              disabled={!scopeUsesTeamPicker(scope)}
            >
              <option value="all">Team: All my teams</option>
              {userTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {`Team: ${t.name}`}
                </option>
              ))}
            </select>
          )}
          <button
            className="ach-btn-secondary"
            onClick={() => setShowImportModal(true)}
            aria-label="Import action register from CSV"
          >
            Import register
          </button>
          <button
            className="ach-btn-primary"
            onClick={() => setShowCreateModal(true)}
            aria-label="Create new item"
          >
            + Create new item
          </button>
        </div>
      </div>

      {/* Suggested Actions Banner */}
      {!bannerDismissed && candidates.length > 0 && (
        <div className="ach-banner">
          <b>Actions assigned to you were found.</b> Do you want to save them to your Action Command Hub?
          <button
            className="ach-btn-primary"
            style={{ padding: '6px 12px', fontSize: '13px' }}
            onClick={() => setShowReviewPanel(true)}
          >
            Review actions
          </button>
          <button
            className="ach-btn-secondary"
            style={{ padding: '6px 12px', fontSize: '13px' }}
            onClick={() => setBannerDismissed(true)}
          >
            Not now
          </button>
          <button
            className="ach-btn-secondary"
            style={{ padding: '6px 12px', fontSize: '13px' }}
            onClick={async () => {
              for (const c of candidates) {
                await dismissCandidate(supabase, c.id);
              }
              setCandidates([]);
              setBannerDismissed(true);
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Strip: Futuristic MIX (v2) if enabled, otherwise v1 strip */}
      {isSummaryV2 ? (
        <ActionHubSummary
          bucketCounts={bucketCounts}
          activeFilter={activeSummaryFilter}
          onSelectFilter={handleSelectSummaryFilter}
          loading={loading}
          error={error}
          onRetry={loadActions}
        />
      ) : (
      <div className="ach-sum">
        {/* Left: SVG Doughnut Chart */}
        <div className="ach-card ach-dn">
          <svg
            width="132"
            height="132"
            viewBox="-60 -60 120 120"
            role="img"
            aria-label={`Doughnut chart of actions: ${bucketCounts.total} total`}
          >
            <circle r={RAD} fill="none" stroke="#EEF1F7" strokeWidth="16" />
            {donutSlices.map((sl) => (
              <circle
                key={sl.key}
                r={RAD}
                fill="none"
                stroke={sl.stroke}
                strokeWidth="16"
                strokeDasharray={sl.dashArray}
                strokeDashoffset={sl.dashOffset}
                transform="rotate(-90)"
              />
            ))}
            <text
              y="4"
              textAnchor="middle"
              fontFamily="Poppins, Arial, sans-serif"
              fontWeight="700"
              fontSize="24"
              fill="#16263F"
            >
              {bucketCounts.total}
            </text>
            <text
              y="19"
              textAnchor="middle"
              fontFamily="Inter, Arial, sans-serif"
              fontSize="9"
              fill="#5A6478"
            >
              actions
            </text>
          </svg>

          {/* Legend */}
          <div className="ach-lg">
            {(['Completed', 'Overdue', 'Due today', 'Pending'] as const).map((k) => {
              let cnt = 0;
              if (k === 'Completed') cnt = bucketCounts.completed;
              if (k === 'Overdue') cnt = bucketCounts.overdue;
              if (k === 'Due today') cnt = bucketCounts.dueToday;
              if (k === 'Pending') cnt = bucketCounts.pending;
              const pct = bucketCounts.total > 0 ? Math.round((cnt / bucketCounts.total) * 100) : 0;
              return (
                <div className="ach-lg-row" key={k}>
                  <i style={{ background: C[k] }}></i>
                  <span>{k}</span>
                  <span>
                    <b>{cnt}</b>
                    <em>{pct}%</em>
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Counter Grid */}
        <div className="ach-card">
          <div className="ach-cnt">
            <div>
              <b>{bucketCounts.overdue}</b>
              <span>Overdue</span>
            </div>
            <div>
              <b>{bucketCounts.dueToday}</b>
              <span>Due today</span>
            </div>
            <div>
              <b>{bucketCounts.upcoming}</b>
              <span>Upcoming</span>
            </div>
            <div>
              <b>{bucketCounts.unscheduled}</b>
              <span>Unscheduled</span>
            </div>
            <div>
              <b>{bucketCounts.inProgress}</b>
              <span>In progress</span>
            </div>
            <div>
              <b>{bucketCounts.waiting}</b>
              <span>Waiting</span>
            </div>
            <div>
              <b>{bucketCounts.blocked}</b>
              <span>Blocked</span>
            </div>
            <div>
              <b>{bucketCounts.completed}</b>
              <span>Completed</span>
            </div>
          </div>
          <div className="ach-note" style={{ padding: '0 12px 10px' }}>
            Buckets are exclusive: Completed, then Overdue, then Due today, then Pending. In progress and Blocked are filters, not slices.
          </div>
        </div>
      </div>
      )}

      {/* Recently added */}
      <div className="ach-recent" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', margin: '8px 0' }}>
        <button
          type="button"
          className={recentOnly ? 'ach-btn-primary' : 'ach-btn-secondary'}
          aria-pressed={recentOnly}
          data-testid="recently-added-toggle"
          onClick={() => setRecentOnly((v) => !v)}
        >
          Recently added (last 7 days): {recentlyAdded(actions as any, now, 7).length}
        </button>
        {recentOnly && <span className="ach-note">Showing only actions added in the last 7 days, newest first.</span>}
      </div>

      {/* Plans strip */}
      {planSummaries.length > 0 && (
        <section className="ach-plans" aria-label="Plans">
          {planSummaries.map((p) => {
            const isActive = planFilter?.planKey === p.planKey;
            return (
              <div key={p.planKey} className={`ach-plan${isActive ? ' on' : ''}`}>
                <button
                  type="button"
                  className="ach-plan-head"
                  aria-pressed={isActive && !planFilter?.stage}
                  onClick={() => setPlanFilter(isActive && !planFilter?.stage ? null : { planKey: p.planKey })}
                >
                  <b>{p.planLabel}</b>
                  <span>
                    {p.completed} of {p.total} done
                    {p.overdue > 0 ? ` \u00b7 ${p.overdue} overdue` : ''}
                    {p.unscheduled > 0 ? ` \u00b7 ${p.unscheduled} unscheduled` : ''}
                  </span>
                </button>
                <div className="ach-plan-stages">
                  {p.stages.map((s) => {
                    const on = isActive && planFilter?.stage === s.stage;
                    return (
                      <button
                        type="button"
                        key={s.stage}
                        className={on ? 'on' : ''}
                        aria-pressed={on}
                        title={`${s.completed} of ${s.total} done${s.overdue ? `, ${s.overdue} overdue` : ''}`}
                        onClick={() => setPlanFilter(on ? null : { planKey: p.planKey, stage: s.stage })}
                      >
                        {s.stage.split(':')[0]}
                        <i>{s.completed}/{s.total}</i>
                        {s.overdue > 0 && <em>{s.overdue} overdue</em>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {planFilter && (
            <button type="button" className="ach-plan-clear" onClick={() => setPlanFilter(null)}>
              Clear plan filter
            </button>
          )}
        </section>
      )}

      {/* Saved View Tabs */}
      <div className="ach-tabs">
        <button
          className={activeTab === 'due_today' || activeSummaryFilter === 'due_today' ? 'active' : ''}
          onClick={() => toggleStatusTab('due_today')}
        >
          Due today
        </button>
        <button
          className={activeTab === 'overdue' || activeSummaryFilter === 'overdue' ? 'active' : ''}
          onClick={() => toggleStatusTab('overdue')}
        >
          Overdue
        </button>
        <button
          className={activeTab === 'upcoming' || activeSummaryFilter === 'upcoming' ? 'active' : ''}
          onClick={() => toggleStatusTab('upcoming')}
        >
          Upcoming
        </button>
        <button
          className={activeTab === 'unscheduled' || activeSummaryFilter === 'unscheduled' ? 'active' : ''}
          onClick={() => toggleStatusTab('unscheduled')}
        >
          Unscheduled
        </button>
        <button
          className={activeTab === 'completed' || activeSummaryFilter === 'completed' ? 'active' : ''}
          onClick={() => toggleStatusTab('completed')}
        >
          Completed
        </button>
        {showTimelineButton && (
          <div className="ach-timeline-btn-wrapper" style={{ position: 'relative', display: 'inline-block' }}>
            <button
              ref={timelineTriggerRef}
              type="button"
              className="ach-timeline-btn ach-timeline-btn-desktop"
              onClick={(e) => {
                e.stopPropagation();
                handleTimelineGenerateClick('desktop');
              }}
              title={
                !canExportTimeline
                  ? 'Timeline PowerPoint is included in Pro.'
                  : canGenerateTimeline(timelinePickCount)
                  ? 'Generate timeline PowerPoint from your picked actions'
                  : TIMELINE_MESSAGES.none
              }
              aria-haspopup="dialog"
              aria-expanded={isTimelineOpen}
            >
              {!canExportTimeline ? (
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#E2B53C"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{ marginRight: '6px', flexShrink: 0 }}
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              ) : (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#E2B53C"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ marginRight: '6px', flexShrink: 0 }}
              >
                <path d="M4 19L11 5" />
                <path d="M13 19L20 5" />
                <line x1="8.5" y1="14" x2="10" y2="11" stroke="#FFFFFF" strokeDasharray="2 2" strokeWidth="2" />
                <circle cx="11" cy="5" r="1.5" fill="#E2B53C" />
              </svg>
              )}
              <span>Generate timeline</span>
              <span className="ach-timeline-pptx-tag">PPTX</span>
            </button>
            <ActionTimelinePopover
              isOpen={isTimelineOpen}
              onClose={() => setIsTimelineOpen(false)}
              triggerRef={activeTimelineTrigger === 'mobile' ? mobileTimelineTriggerRef : timelineTriggerRef}
              actions={timelinePickedActions}
              viewName="Picked actions"
              filterDescription="chosen in the Action Hub"
              supabase={supabase}
              userId={user?.id}
              canExportTimeline={canExportTimeline}
              onOpenProject={(projId) => navigate(`/projects/${projId}`)}
              onShowToast={(toast) => showToast(toast)}
            />
          </div>
        )}
        <button
          className={activeTab === 'review' ? 'active' : ''}
          onClick={() => setShowReviewPanel(true)}
        >
          Review suggestions <b className="ach-pill ach-pill-me" style={{ marginLeft: '4px' }}>{candidates.length}</b>
        </button>
      </div>

      {/* Timeline report selection note (status region, announced to screen readers) */}
      {showTimelineButton && (
        <div className="ach-tl-bar" role="status" aria-live="polite" data-testid="timeline-selection-bar">
          {timelineNote && (
            <span
              className={`ach-tl-note ${
                timelineNotice === TIMELINE_MESSAGES.max
                  ? 'ach-tl-note-max'
                  : canGenerateTimeline(timelinePickCount) && !timelineNotice
                  ? 'ach-tl-note-ready'
                  : 'ach-tl-note-warn'
              }`}
            >
              {timelineNote}
            </span>
          )}
          {timelinePickCount > 0 && (
            <button type="button" className="ach-tl-clear" onClick={handleTimelineClear}>
              Clear selection
            </button>
          )}
        </div>
      )}

      {/* Toolbar */}
      <div className="ach-tb">
        <input
          placeholder="Search actions"
          aria-label="Search actions"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <button className="ach-btn-secondary">Filters</button>
        <button className="ach-btn-secondary">Sort</button>
        <button className="ach-btn-secondary">Columns (2 hidden)</button>
        {showTimelineButton && (
          <button
            ref={mobileTimelineTriggerRef}
            type="button"
            className="ach-btn-secondary ach-mobile-timeline-btn"
            onClick={() => handleTimelineGenerateClick('mobile')}
            title={
              !canExportTimeline
                ? 'Timeline PowerPoint is included in Pro.'
                : canGenerateTimeline(timelinePickCount)
                ? undefined
                : TIMELINE_MESSAGES.none
            }
          >
            Generate timeline (PowerPoint)
          </button>
        )}
      </div>

      {/* Grid: Desktop Table View */}
      <div className="ach-card ach-table-wrapper" ref={tableWrapperRef} onScroll={handleTableScroll}>
        <table className="ach-table">
          <colgroup>
            <col style={{ width: '38px' }} />
            <col style={{ width: '320px' }} />
            <col style={{ width: '115px' }} />
            <col style={{ width: '135px' }} />
            <col style={{ width: '115px' }} />
            <col style={{ width: '105px' }} />
            <col style={{ width: '130px' }} />
            <col style={{ width: '95px' }} />
            <col style={{ width: '125px' }} />
            <col style={{ width: '100px' }} />
            <col style={{ width: '44px' }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ width: '38px', textAlign: 'center' }}>
                <input type="checkbox" aria-label="Select all" />
              </th>
              <th style={{ width: '320px', whiteSpace: 'normal' }}>Task title</th>
              <th style={{ width: '115px', whiteSpace: 'nowrap' }}>Priority</th>
              <th style={{ width: '135px', whiteSpace: 'nowrap' }}>Status</th>
              <th style={{ width: '115px', whiteSpace: 'nowrap' }}>Assignee</th>
              <th style={{ width: '105px', whiteSpace: 'nowrap' }}>Due</th>
              <th style={{ width: '130px', whiteSpace: 'nowrap' }}>Project</th>
              <th style={{ width: '95px', whiteSpace: 'nowrap' }}>Source</th>
              <th style={{ width: '125px', whiteSpace: 'nowrap' }}>Calendar sync</th>
              <th style={{ width: '100px', whiteSpace: 'nowrap' }}>Updated</th>
              <th style={{ width: '44px' }}></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '24px' }}>
                  Loading actions...
                </td>
              </tr>
            ) : displayedActions.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '24px', color: '#5A6478' }}>
                  No actions found for the selected view.
                </td>
              </tr>
            ) : (
              displayedActions.map((row, rowIdx) => {
                const b = getActionBucket(row, now);
                const isOverdue = b === 'Overdue';
                const pRaw = (row.priority || 'normal').toLowerCase();
                const pLabel = pRaw === 'high' ? 'High' : pRaw === 'medium' ? 'Medium' : pRaw === 'low' ? 'Low' : 'Normal';
                const pClass = pRaw === 'high' ? 'ach-pill-hi' : pRaw === 'medium' ? 'ach-pill-me' : pRaw === 'low' ? 'ach-pill-lo' : 'ach-pill-no';
                const sLabel = row.status === 'completed'
                  ? 'Complete'
                  : row.status === 'in_progress'
                  ? 'In progress'
                  : row.status === 'blocked'
                  ? 'Blocked'
                  : row.status === 'waiting'
                  ? 'Waiting'
                  : 'Not started';

                const isStatusMenuOpen = openMenu === 's-' + row.id;
                const isPriorityMenuOpen = openMenu === 'p-' + row.id;
                const isDotsMenuOpen = openMenu === 'm-' + row.id;
                const canEdit = canUserEditAction(row, user?.id);
                const isBottomRow = rowIdx > 0 && rowIdx >= displayedActions.length - 3;
                const shouldDropUp = isBottomRow || menuPlacement === 'up';

                return (
                  <tr
                    key={row.id}
                    className={timelinePickedSet.has(row.id) ? 'ach-tl-picked' : undefined}
                    style={{
                      position: (isDotsMenuOpen || isPriorityMenuOpen || isStatusMenuOpen) ? 'relative' : undefined,
                      zIndex: (isDotsMenuOpen || isPriorityMenuOpen || isStatusMenuOpen) ? 110 : undefined,
                    }}
                  >
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={row.status === 'completed'}
                        onChange={() => handleToggleComplete(row)}
                        aria-label={`Select task ${row.action_title}`}
                      />
                    </td>
                    <td
                      style={{
                        width: '320px',
                        maxWidth: '360px',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        lineHeight: 1.4,
                        fontWeight: 600,
                        color: 'var(--ach-navy)',
                        letterSpacing: 'normal',
                      }}
                    >
                      <span className="ach-task-title">{row.action_title}</span>
                      {(() => {
                        const pf = parsePlanFields(row as any);
                        const unclear = isUnclearTitle(row.action_title);
                        const stageShown = effectiveStage(row as any, planCtx);
                        const rel = relatedRow(row as any, planCtx);
                        if (!pf.ref && !stageShown && !pf.doneWhen && !unclear) return null;
                        return (
                          <div className="ach-task-meta">
                            {pf.ref && <code>{pf.ref}</code>}
                            {stageShown && <span>{stageShown.split(':')[0]}</span>}
                            {rel && <span title={rel.title}>Refers to {rel.ref}: {rel.title.length > 60 ? rel.title.slice(0, 57) + '...' : rel.title}</span>}
                            {pf.doneWhen && <span title="The test for done">Done when: {pf.doneWhen}</span>}
                            {unclear && row.source_type === 'imported_document' && (
                              <span className="ach-unclear" title="This title may not make sense on its own. Edit it so a stranger could act on it.">Needs a clearer title</span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td style={{ overflow: 'visible', width: '115px' }}>
                      <div className="ach-dd" style={{ position: 'relative', zIndex: isPriorityMenuOpen ? 120 : 1 }}>
                        <button
                          className="ach-ddb"
                          aria-haspopup="listbox"
                          aria-expanded={isPriorityMenuOpen}
                          disabled={!canEdit.allowed}
                          title={canEdit.reason}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleMenu('p-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleToggleMenu('p-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                            }
                          }}
                        >
                          <span className={`ach-pill ${pClass}`}>{pLabel}</span>
                          <span className="ach-car">&#9662;</span>
                        </button>
                        {isPriorityMenuOpen && (
                          <div className={`ach-ddm ${shouldDropUp ? 'ach-ddm-up' : ''}`} role="listbox">
                            {(['high', 'medium', 'normal', 'low'] as ActionPriority[]).map((pr) => {
                              const isSel = pRaw === pr;
                              return (
                                <div
                                  key={pr}
                                  role="option"
                                  aria-selected={isSel}
                                  tabIndex={0}
                                  className={`ach-ddm-item ${isSel ? 'sel' : ''}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSetPriority(row, pr);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleSetPriority(row, pr);
                                    }
                                  }}
                                >
                                  {isSel ? '✓ ' : ''}
                                  {PRIORITY_LABELS[pr]}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </td>
                    <td style={{ overflow: 'visible', width: '135px' }}>
                      <div className="ach-dd" style={{ position: 'relative', zIndex: isStatusMenuOpen ? 120 : 1 }}>
                        <button
                          className={`ach-ddb${timelinePickedSet.has(row.id) ? ' ach-ddb-tl' : ''}`}
                          aria-haspopup="listbox"
                          aria-expanded={isStatusMenuOpen}
                          disabled={!canEdit.allowed}
                          title={canEdit.reason}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleMenu('s-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleToggleMenu('s-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                            }
                          }}
                        >
                          <span>{sLabel}</span>
                          <span className="ach-car">&#9662;</span>
                        </button>
                        {isStatusMenuOpen && (
                          <div className={`ach-ddm ${shouldDropUp ? 'ach-ddm-up' : ''}`} role="listbox">
                            {([
                              ['not_started', 'Not started'],
                              ['in_progress', 'In progress'],
                              ['completed', 'Complete'],
                              ['waiting', 'Waiting on someone else'],
                              ['blocked', 'Blocked'],
                            ] as [ActionStatus, string][]).map(([stVal, stText]) => {
                              const isSel = row.status === stVal;
                              return (
                                <div
                                  key={stVal}
                                  role="option"
                                  aria-selected={isSel}
                                  tabIndex={0}
                                  className={`ach-ddm-item ${isSel ? 'sel' : ''}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSetStatus(row, stVal);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleSetStatus(row, stVal);
                                    }
                                  }}
                                >
                                  {isSel ? '✓ ' : ''}
                                  {stText}
                                </div>
                              );
                            })}
                            {showTimelineButton && (
                              <>
                                <div className="ach-ddm-sep" role="separator" />
                                <div
                                  role="option"
                                  aria-selected={timelinePickedSet.has(row.id)}
                                  tabIndex={0}
                                  className="ach-ddm-item ach-ddm-tl"
                                  data-testid="timeline-pick-item"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleTimelinePick(row.id);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      handleTimelinePick(row.id);
                                    }
                                  }}
                                >
                                  {timelinePickedSet.has(row.id) ? 'Remove from timeline report' : 'Build with timeline report'}
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                      {timelinePickedSet.has(row.id) && <div className="ach-tl-line">In timeline report</div>}
                      {isOverdue && row.status !== 'completed' && (
                        <div className="ach-od-line">&#9888; Overdue</div>
                      )}
                    </td>
                    <td>
                      {row.assigned_user_name || row.owner_name || 'Anthony'}
                      <div className="ach-note" data-testid="action-visibility-label">
                        {visibilityLabel(row)}
                        {row.user_id === user?.id && (row.team_id || row.projects?.team_id) && (
                          <>
                            {' '}
                            <button
                              type="button"
                              className="ach-btn-secondary"
                              style={{ padding: '0 6px', fontSize: '11px' }}
                              onClick={async () => {
                                const next: ActionVisibility = visibilityOf(row) === 'shared' ? 'personal' : 'shared';
                                if (
                                  next === 'shared' &&
                                  (row.assigned_user_name || row.assigned_user_id) &&
                                  row.assigned_user_id !== user?.id &&
                                  !window.confirm(SHARE_ASSIGNEE_CONFIRM)
                                ) {
                                  return;
                                }
                                const { error: visErr } = await setActionVisibility(supabase, row.id, next);
                                if (visErr) showToast(`Could not change visibility: ${visErr.message}`);
                                else await loadActions();
                              }}
                            >
                              {visibilityOf(row) === 'shared' ? 'Make personal' : 'Share with team'}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                    <td>{row.due_date ? row.due_date : 'Unscheduled'}</td>
                    <td>{row.projects?.title || row.projects?.project_name || 'Internal'}</td>
                    <td>{sourceLabel(row as any)}</td>
                    <td>
                      {linkedCalendarIds.has(row.id) ? (
                        <span className="ach-cal-linked-badge" title="Synchronised with Concludo Calendar">
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: '4px' }}>
                            <polyline points="20 6 9 17 4 12"></polyline>
                          </svg>
                          Linked
                        </span>
                      ) : (
                        <span style={{ color: '#8A98AD' }}>Not linked</span>
                      )}
                    </td>
                    <td>{row.updated_at ? row.updated_at.slice(0, 10) : 'Today'}</td>
                    <td style={{ overflow: 'visible', textAlign: 'center' }}>
                      <div className="ach-dd" style={{ position: 'relative', display: 'inline-block', zIndex: isDotsMenuOpen ? 120 : 1 }}>
                        <button
                          className="ach-ddb-dots"
                          aria-label="More actions"
                          aria-haspopup="menu"
                          aria-expanded={isDotsMenuOpen}
                          disabled={!canEdit.allowed}
                          title={canEdit.reason}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleMenu('m-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleToggleMenu('m-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                            }
                          }}
                        >
                          &#8943;
                        </button>
                        {isDotsMenuOpen && (
                          <div className={`ach-ddm ach-ddm-right ${shouldDropUp ? 'ach-ddm-up' : ''}`} role="menu">
                            <div
                              role="menuitem"
                              tabIndex={0}
                              className="ach-ddm-item"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenu(null);
                                handleOpenEditModal(row);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setOpenMenu(null);
                                  handleOpenEditModal(row);
                                }
                              }}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                              </svg>
                              <span>Edit</span>
                            </div>
                            <div
                              role="menuitem"
                              tabIndex={0}
                              className="ach-ddm-item"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenu(null);
                                handleAddToCalendarClick(row);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setOpenMenu(null);
                                  handleAddToCalendarClick(row);
                                }
                              }}
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                                <line x1="16" y1="2" x2="16" y2="6"></line>
                                <line x1="8" y1="2" x2="8" y2="6"></line>
                                <line x1="3" y1="10" x2="21" y2="10"></line>
                              </svg>
                              <span>{linkedCalendarIds.has(row.id) ? 'Re-sync to Calendar' : 'Add to Calendar'}</span>
                            </div>
                            <div
                              role="menuitem"
                              tabIndex={0}
                              className="ach-ddm-item danger"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenu(null);
                                setDeleteModalTask(row);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setOpenMenu(null);
                                  setDeleteModalTask(row);
                                }
                              }}
                            >
                              Delete task
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List (< 768px and 390px viewport) */}
      <div className="ach-mobile-cards">
        {displayedActions.map((row, rowIdx) => {
          const b = getActionBucket(row, now);
          const isOverdue = b === 'Overdue';
          const pRaw = (row.priority || 'normal').toLowerCase();
          const pLabel = pRaw === 'high' ? 'High' : pRaw === 'medium' ? 'Medium' : pRaw === 'low' ? 'Low' : 'Normal';
          const pClass = pRaw === 'high' ? 'ach-pill-hi' : pRaw === 'medium' ? 'ach-pill-me' : pRaw === 'low' ? 'ach-pill-lo' : 'ach-pill-no';
          const sLabel = row.status === 'completed'
            ? 'Complete'
            : row.status === 'in_progress'
            ? 'In progress'
            : row.status === 'blocked'
            ? 'Blocked'
            : row.status === 'waiting'
            ? 'Waiting on someone else'
            : 'Not started';

          const isStatusMenuOpen = openMenu === 's-' + row.id;
          const isPriorityMenuOpen = openMenu === 'p-' + row.id;
          const isDotsMenuOpen = openMenu === 'm-' + row.id;
          const canEdit = canUserEditAction(row, user?.id);
          const isBottomRow = rowIdx > 0 && rowIdx >= displayedActions.length - 3;
          const shouldDropUp = isBottomRow || menuPlacement === 'up';

          return (
            <div
              className={`ach-row-card${timelinePickedSet.has(row.id) ? ' ach-tl-picked' : ''}`}
              key={row.id}
              style={{
                position: (isDotsMenuOpen || isPriorityMenuOpen || isStatusMenuOpen) ? 'relative' : undefined,
                zIndex: (isDotsMenuOpen || isPriorityMenuOpen || isStatusMenuOpen) ? 110 : undefined,
              }}
            >
              <b>{row.action_title}</b>
              <div className="f">
                <div className="ach-dd" style={{ position: 'relative', zIndex: isPriorityMenuOpen ? 120 : 1 }}>
                  <button
                    className="ach-ddb"
                    aria-haspopup="listbox"
                    aria-expanded={isPriorityMenuOpen}
                    disabled={!canEdit.allowed}
                    title={canEdit.reason}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleMenu('p-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleToggleMenu('p-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                      }
                    }}
                  >
                    <span className={`ach-pill ${pClass}`}>{pLabel}</span>
                    <span className="ach-car">&#9662;</span>
                  </button>
                  {isPriorityMenuOpen && (
                    <div className={`ach-ddm ${shouldDropUp ? 'ach-ddm-up' : ''}`} role="listbox">
                      {(['high', 'medium', 'normal', 'low'] as ActionPriority[]).map((pr) => (
                        <div
                          key={pr}
                          role="option"
                          aria-selected={pRaw === pr}
                          tabIndex={0}
                          className={`ach-ddm-item ${pRaw === pr ? 'sel' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetPriority(row, pr);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSetPriority(row, pr);
                            }
                          }}
                        >
                          {pRaw === pr ? '✓ ' : ''}
                          {PRIORITY_LABELS[pr]}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="ach-dd" style={{ position: 'relative', zIndex: isStatusMenuOpen ? 120 : 1 }}>
                  <button
                    className={`ach-ddb${timelinePickedSet.has(row.id) ? ' ach-ddb-tl' : ''}`}
                    aria-haspopup="listbox"
                    aria-expanded={isStatusMenuOpen}
                    disabled={!canEdit.allowed}
                    title={canEdit.reason}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleMenu('s-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleToggleMenu('s-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                      }
                    }}
                  >
                    <span>{sLabel}</span>
                    <span className="ach-car">&#9662;</span>
                  </button>
                  {isStatusMenuOpen && (
                    <div className={`ach-ddm ${shouldDropUp ? 'ach-ddm-up' : ''}`} role="listbox">
                      {([
                        ['not_started', 'Not started'],
                        ['in_progress', 'In progress'],
                        ['completed', 'Complete'],
                        ['waiting', 'Waiting on someone else'],
                        ['blocked', 'Blocked'],
                      ] as [ActionStatus, string][]).map(([stVal, stText]) => (
                        <div
                          key={stVal}
                          role="option"
                          aria-selected={row.status === stVal}
                          tabIndex={0}
                          className={`ach-ddm-item ${row.status === stVal ? 'sel' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetStatus(row, stVal);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSetStatus(row, stVal);
                            }
                          }}
                        >
                          {row.status === stVal ? '✓ ' : ''}
                          {stText}
                        </div>
                      ))}
                      {showTimelineButton && (
                        <>
                          <div className="ach-ddm-sep" role="separator" />
                          <div
                            role="option"
                            aria-selected={timelinePickedSet.has(row.id)}
                            tabIndex={0}
                            className="ach-ddm-item ach-ddm-tl"
                            data-testid="timeline-pick-item"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTimelinePick(row.id);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleTimelinePick(row.id);
                              }
                            }}
                          >
                            {timelinePickedSet.has(row.id) ? 'Remove from timeline report' : 'Build with timeline report'}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <span className="ach-tag">{row.due_date || 'Unscheduled'}</span>
                {timelinePickedSet.has(row.id) && <span className="ach-tl-line ach-tl-line-card">In timeline report</span>}
                {linkedCalendarIds.has(row.id) && (
                  <span className="ach-cal-linked-badge">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: '3px' }}>
                      <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                    Linked
                  </span>
                )}
                {isOverdue && row.status !== 'completed' && (
                  <span className="ach-overdue-badge">&#9888; Overdue</span>
                )}
                <div className="ach-dd" style={{ marginLeft: 'auto', position: 'relative', zIndex: isDotsMenuOpen ? 120 : 1 }}>
                  <button
                    className="ach-ddb-dots"
                    aria-label="More actions"
                    aria-haspopup="menu"
                    aria-expanded={isDotsMenuOpen}
                    disabled={!canEdit.allowed}
                    title={canEdit.reason}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleMenu('m-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleToggleMenu('m-' + row.id, e.currentTarget, rowIdx, displayedActions.length);
                      }
                    }}
                  >
                    &#8943;
                  </button>
                  {isDotsMenuOpen && (
                    <div className={`ach-ddm ach-ddm-right ${shouldDropUp ? 'ach-ddm-up' : ''}`} role="menu">
                      <div
                        role="menuitem"
                        tabIndex={0}
                        className="ach-ddm-item"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenu(null);
                          handleOpenEditModal(row);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenMenu(null);
                            handleOpenEditModal(row);
                          }
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                        <span>Edit</span>
                      </div>
                      <div
                        role="menuitem"
                        tabIndex={0}
                        className="ach-ddm-item"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenu(null);
                          handleAddToCalendarClick(row);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenMenu(null);
                            handleAddToCalendarClick(row);
                          }
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                          <line x1="16" y1="2" x2="16" y2="6"></line>
                          <line x1="8" y1="2" x2="8" y2="6"></line>
                          <line x1="3" y1="10" x2="21" y2="10"></line>
                        </svg>
                        <span>{linkedCalendarIds.has(row.id) ? 'Re-sync to Calendar' : 'Add to Calendar'}</span>
                      </div>
                      <div
                        role="menuitem"
                        tabIndex={0}
                        className="ach-ddm-item danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenu(null);
                          setDeleteModalTask(row);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            setOpenMenu(null);
                            setDeleteModalTask(row);
                          }
                        }}
                      >
                        Delete task
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Review Suggested Actions Drawer */}
      {showReviewPanel && (
        <aside className="ach-panel" aria-label="Review suggested actions">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="ach-heading" style={{ fontSize: '18px' }}>
              Review suggested actions
            </h2>
            <button
              className="ach-btn-secondary"
              style={{ border: 0, fontSize: '16px', padding: '4px 8px' }}
              onClick={() => setShowReviewPanel(false)}
              aria-label="Close review panel"
            >
              ✕
            </button>
          </div>
          <div className="ach-note" style={{ marginTop: '4px' }}>
            Rule-based drafting, may miss or misread items. Suggestions are grouped by the meeting they came from, newest first. Nothing is saved until you press Save. None selected by default.
          </div>

          {groupCandidates(candidates).map((g) => {
            const allOn = g.items.every((c) => !!selectedCandidateIds[c.id]);
            return (
              <section key={g.key} aria-label={`Suggestions from ${g.title}`} style={{ marginTop: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <h3 className="ach-heading" style={{ fontSize: '15px', margin: 0 }}>{g.title} ({g.items.length})</h3>
                    {g.subtitle && <div className="ach-note">{g.subtitle}</div>}
                  </div>
                  <button
                    type="button"
                    className="ach-btn-secondary"
                    style={{ padding: '4px 8px', fontSize: '12px', whiteSpace: 'nowrap' }}
                    onClick={() => {
                      const next = { ...selectedCandidateIds };
                      g.items.forEach((c) => { next[c.id] = !allOn; });
                      setSelectedCandidateIds(next);
                    }}
                  >
                    {allOn ? 'Clear this meeting' : 'Select this meeting'}
                  </button>
                </div>
                {g.items.map((c) => (
            <div className={`ach-row-card ${c.isDuplicate || c.ownerBasis === 'unresolved' ? 'warn' : ''}`} key={c.id}>
              <label style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  checked={!!selectedCandidateIds[c.id]}
                  onChange={(e) =>
                    setSelectedCandidateIds({
                      ...selectedCandidateIds,
                      [c.id]: e.target.checked,
                    })
                  }
                />
                <b>{c.title}</b>
              </label>
              <div className="f">
                <span className="ach-tag">Owner: {c.ownerLabel} ({c.ownerBasis})</span>
                <span className="ach-tag">Suggested priority: {c.priority}</span>
                <span className="ach-tag">Due: {c.dueText}</span>
                <span className="ach-tag">Project: {c.project}</span>
                {c.isDuplicate && <span className="ach-tag warn">Possible duplicate</span>}
              </div>
              <div className="ach-note" style={{ marginTop: '6px' }}>
                &ldquo;{c.quote}&rdquo;
              </div>
              {c.isDuplicate && (
                <div className="f" style={{ marginTop: '8px' }}>
                  <button className="ach-btn-secondary" style={{ padding: '4px 8px', fontSize: '12px' }}>
                    Link to existing
                  </button>
                  <button className="ach-btn-secondary" style={{ padding: '4px 8px', fontSize: '12px' }}>
                    Update existing
                  </button>
                  <button className="ach-btn-secondary" style={{ padding: '4px 8px', fontSize: '12px' }}>
                    Keep separate
                  </button>
                </div>
              )}
            </div>
                ))}
              </section>
            );
          })}

          {reviewHasTeamProject && (
            <div className="ach-note" style={{ marginTop: '12px' }}>
              <label>
                Save as{' '}
                <select
                  value={candidateVisibility}
                  onChange={(e) => setCandidateVisibility(e.target.value as ActionVisibility)}
                  aria-label="Save actions as Personal or Shared"
                >
                  <option value="personal">Personal (only you)</option>
                  <option value="shared">Shared with your team</option>
                </select>
              </label>
              {' '}Applies only to actions in team projects. Default is Personal.
            </div>
          )}
          <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
            <button
              className="ach-btn-primary"
              onClick={async () => {
                const toSave = candidates.filter((c) => selectedCandidateIds[c.id]);
                if (toSave.length === 0) {
                  setShowReviewPanel(false);
                  return;
                }
                let savedCount = 0;
                const alreadyIn: string[] = [];
                for (const c of toSave) {
                  const res = await approveCandidate(supabase, c.rawCandidate || c, { visibility: candidateVisibility });
                  if (res?.error?.code === 'duplicate') alreadyIn.push(c.title || 'Untitled');
                  else if (!res?.error) savedCount += 1;
                }
                setShowReviewPanel(false);
                if (savedCount > 0) setRecentOnly(true);
                await Promise.all([loadActions(), loadCandidates()]);
                if (alreadyIn.length > 0) {
                  const shown = alreadyIn.slice(0, 2).join('; ') + (alreadyIn.length > 2 ? ` and ${alreadyIn.length - 2} more` : '');
                  showToast(
                    `${savedCount > 0 ? `${savedCount} saved. ` : ''}Already in the Action Hub, not saved again: ${shown}`
                  );
                } else if (savedCount > 0) {
                  showToast(`${savedCount} saved. Showing recently added actions, newest first.`);
                }
              }}
            >
              Save selected actions
            </button>
            <button
              className="ach-btn-secondary"
              onClick={async () => {
                const toDismiss = candidates.filter((c) => selectedCandidateIds[c.id]);
                for (const c of toDismiss) {
                  await dismissCandidate(supabase, c.id);
                }
                setShowReviewPanel(false);
                await loadCandidates();
              }}
            >
              Dismiss selected
            </button>
            <button className="ach-btn-secondary" onClick={() => setShowReviewPanel(false)}>
              Not now
            </button>
          </div>
        </aside>
      )}

      {/* Create New Item Modal */}
      {showCreateModal && (
        <div className="ach-modal-backdrop" role="dialog" aria-modal="true" aria-label="Create new item">
          <div className="ach-modal-box">
            <div className="ach-modal-header">
              <h2 className="ach-heading" style={{ fontSize: '18px', margin: 0 }}>
                Create new item
              </h2>
              <button
                type="button"
                className="ach-btn-secondary"
                style={{ padding: '4px 8px', fontSize: '12px' }}
                onClick={() => setShowCreateModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="ach-modal-body">
            <div className="ach-seg">
              <button
                className={createKind === 'task' ? 'active' : ''}
                onClick={() => setCreateKind('task')}
              >
                Task
              </button>
              <button
                className={createKind === 'event' ? 'active' : ''}
                onClick={() => setCreateKind('event')}
              >
                Event
              </button>
              <button
                className={createKind === 'reminder' ? 'active' : ''}
                onClick={() => setCreateKind('reminder')}
              >
                Reminder
              </button>
            </div>
            <div className="ach-note">
              Event and Reminder use the existing Calendar. Anything not supported is disabled with a reason.
            </div>

            <label className="ach-field">
              Title (required)
              <input
                className="ach-field-input"
                placeholder="Prepare Q4 workshop pack"
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
              />
            </label>

            <label className="ach-field">
              Description
              <input
                className="ach-field-input"
                placeholder="Optional"
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
              />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
              <label className="ach-field">
                Priority
                <select
                  className="ach-field-input"
                  value={createPriority}
                  onChange={(e) => setCreatePriority(e.target.value as any)}
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>

              <label className="ach-field">
                Assignee
                <div className="ach-field-input" style={{ background: '#F4F6FA', cursor: 'not-allowed' }}>
                  Anthony Cortez (you)
                </div>
              </label>

              <label className="ach-field">
                Due date
                <input
                  type="date"
                  className="ach-field-input"
                  value={createDueDate}
                  onChange={(e) => setCreateDueDate(e.target.value)}
                />
              </label>

              <label className="ach-field">
                Project
                <select
                  className="ach-field-input"
                  value={createProject}
                  onChange={(e) => setCreateProject(e.target.value)}
                >
                  <option value="General">General</option>
                  {Array.from(new Set(actions.map((a) => a.projects?.title).filter(Boolean))).map((pName) => (
                    <option key={pName} value={pName as string}>{pName}</option>
                  ))}
                </select>
              </label>
            </div>

            <div style={{ marginTop: '10px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                <input
                  type="checkbox"
                  checked={createAllDay}
                  onChange={(e) => setCreateAllDay(e.target.checked)}
                />
                All day
              </label>
            </div>

            <div style={{ marginTop: '6px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                <input
                  type="checkbox"
                  checked={createCalendarReminder}
                  onChange={(e) => setCreateCalendarReminder(e.target.checked)}
                />
                Also add a calendar reminder
              </label>
            </div>

            <div className="ach-banner" style={{ marginTop: '12px' }}>
              <div>
                <b>Preview</b>
                <br />
                Hub task: will be created when you press Save.
                <br />
                Calendar item: {createCalendarReminder ? 'will be created.' : 'will not be created.'}
              </div>
            </div>

            </div>
            <div className="ach-modal-footer" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button className="ach-btn-secondary" onClick={() => setShowCreateModal(false)}>
                Cancel
              </button>
              <button
                className="ach-btn-primary"
                disabled={!createTitle.trim() || createSaving}
                onClick={handleSaveCreate}
              >
                {createSaving ? 'Saving...' : 'Save task'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Action Register Modal (D9) */}
      {showImportModal && (
        <div className="ach-modal-backdrop" role="dialog" aria-modal="true" aria-label="Import action register">
          <div className="ach-modal-box ach-modal-box-wide">
            {/* Header - Fixed at top */}
            <div className="ach-modal-header">
              <h2 className="ach-heading" style={{ fontSize: '18px', margin: 0 }}>
                Import Document or Action Register
              </h2>
              <button
                type="button"
                className="ach-btn-secondary"
                style={{ padding: '4px 10px', fontSize: '12.5px' }}
                onClick={handleCloseImportModal}
              >
                ✕ Close
              </button>
            </div>

            {/* Tabs - Fixed below header */}
            <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid #E4E8EF', paddingBottom: '10px', marginBottom: '14px', flexShrink: 0 }}>
              <button
                className={importTab === 'document' ? 'ach-btn-primary' : 'ach-btn-secondary'}
                style={{ padding: '6px 12px', fontSize: '13px' }}
                onClick={() => setImportTab('document')}
              >
                📄 Document Agent (PDF, Word, Plans, Markdown)
              </button>
              <button
                className={importTab === 'csv' ? 'ach-btn-primary' : 'ach-btn-secondary'}
                style={{ padding: '6px 12px', fontSize: '13px' }}
                onClick={() => setImportTab('csv')}
              >
                📊 CSV Register (Action Plan v1.0)
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="ach-modal-body">
              {/* TAB 1: Document Intelligence Agent */}
              {importTab === 'document' && (
                <div>
                  <p style={{ fontSize: '13px', color: '#5A6478', marginTop: 0, marginBottom: '12px' }}>
                    Import documents that contain actions or tasks (PDF, Word .docx, plan text, markdown). The workspace <b>Document Intelligence Agent</b> reads the document, sorts out tasks and events, and auto-fills dates. If dates are missing, pick a date and choose whether to add them to your Concludo Calendar.
                  </p>

                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.markdown"
                    id="ach-doc-upload"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setDocFile(f);
                      setDocExtracting(true);
                      setDuplicateWarning(null);
                      try {
                        const parsed = await parseUploadedFile(f);
                        setDocRawText(parsed.text);
                        const res = runDocumentActionAgent(parsed.text, f.name);
                        setDocExtractResult(res);
                        setDocActions(res.actions);

                        if (user?.id) {
                          const hash = await computeContentHash(parsed.text);
                          const dup = await checkDuplicateBatch(supabase, user.id, hash);
                          if (dup.isDuplicate) {
                            setDuplicateWarning(
                              `A document with identical content was already imported on ${new Date(
                                dup.importedAt || ''
                              ).toLocaleDateString('en-AU')}. Re-importing may create duplicate actions.`
                            );
                          }
                        }
                      } catch (err: any) {
                        showToast(`Failed to parse document: ${err?.message || 'Unknown error'}`);
                      } finally {
                        setDocExtracting(false);
                      }
                    }}
                  />

                  {docFile ? (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                        background: '#FAFAFC',
                        border: '1px solid #D0D5DD',
                        borderRadius: '8px',
                        marginBottom: '12px',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <span style={{ fontSize: '20px', flexShrink: 0 }}>📄</span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#16263F', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {docFile.name}
                          </div>
                          <div style={{ fontSize: '11px', color: '#5A6478' }}>
                            {(docFile.size / 1024).toFixed(0)} KB • Document Intelligence Agent ready
                          </div>
                        </div>
                      </div>
                      <label
                        htmlFor="ach-doc-upload"
                        className="ach-btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '12px', cursor: 'pointer', flexShrink: 0 }}
                      >
                        Change file
                      </label>
                    </div>
                  ) : (
                    <div
                      style={{ border: '2px dashed #C9D0DC', borderRadius: '8px', padding: '18px 16px', background: '#FAFAFC', textAlign: 'center', marginBottom: '14px', cursor: 'pointer' }}
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const f = e.dataTransfer.files?.[0];
                        if (!f) return;
                        const inputEl = document.getElementById('ach-doc-upload') as HTMLInputElement;
                        if (inputEl) {
                          const dt = new DataTransfer();
                          dt.items.add(f);
                          inputEl.files = dt.files;
                          inputEl.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                      }}
                    >
                      <label
                        htmlFor="ach-doc-upload"
                        style={{ cursor: 'pointer', display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}
                      >
                        <span style={{ fontSize: '24px' }}>📥</span>
                        <span style={{ fontSize: '14px', fontWeight: 600, color: '#16263F' }}>
                          Choose a document (PDF, Word .docx, Markdown, Text)
                        </span>
                        <span style={{ fontSize: '12px', color: '#5A6478' }}>
                          Drag and drop or click to select file. Document Intelligence Agent will analyse immediately.
                        </span>
                      </label>
                    </div>
                  )}

                  {docExtracting && (
                    <div style={{ padding: '16px', textAlign: 'center', background: '#F4F6FA', borderRadius: '6px', marginBottom: '12px' }}>
                      <span style={{ fontSize: '13px', color: '#16263F', fontWeight: 600 }}>
                        🤖 Document Intelligence Agent is reading and extracting actions, tasks, and dates...
                      </span>
                    </div>
                  )}

                  {duplicateWarning && (
                    <div style={{ background: '#FDF6E2', border: '1px solid #E2B53C', borderRadius: '6px', padding: '10px 14px', marginBottom: '12px', fontSize: '12.5px', color: '#16263F' }}>
                      ⚠️ {duplicateWarning}
                    </div>
                  )}

                  {docExtractResult && docExtractResult.actions.length === 0 && (
                    <div style={{ background: '#FDF6E2', border: '1px solid #E2B53C', borderRadius: '6px', padding: '14px', marginBottom: '12px', fontSize: '13px', color: '#16263F' }}>
                      <div style={{ fontWeight: 600, marginBottom: '4px' }}>
                        ⚠️ No action items were detected in {docFile?.name || 'this document'}
                      </div>
                      <div style={{ fontSize: '12px', color: '#5A6478' }}>
                        The workspace Document Intelligence Agent scanned the document but found no checkboxes, action table rows, or task lists. Please ensure your document contains an action register, checklist, or next steps table.
                      </div>
                    </div>
                  )}

                  {docExtractResult && docExtractResult.actions.length > 0 && (
                    <div>
                      {/* Agent Status Badge */}
                      <div style={{ background: '#EAF3EC', border: '1px solid #1E7A4C', borderRadius: '6px', padding: '10px 12px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#1E7A4C' }}>
                            ✓ Assigned: {docExtractResult.agentUsed.name}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#2B4D36' }}>
                            Extracted {docActions.length} action items ({docActions.filter(a => a.dueDate).length} dated, {docActions.filter(a => !a.dueDate).length} undated)
                            {docExtractResult.gatesCount > 0 ? ` • ${docExtractResult.gatesCount} decision gates detected` : ''}
                          </div>
                        </div>
                        <span style={{ fontSize: '11px', background: '#1E7A4C', color: '#fff', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>
                          Agent Active
                        </span>
                      </div>

                      {/* Missing Date Picker & Calendar Prompt */}
                      {docActions.some((a) => !a.dueDate) && (
                        <div style={{ background: '#FBF0D0', border: '1px solid #E2B53C', borderRadius: '6px', padding: '12px 14px', marginBottom: '12px' }}>
                          <div style={{ fontWeight: 600, color: '#16263F', fontSize: '13px', marginBottom: '4px' }}>
                            📅 {docActions.filter((a) => !a.dueDate).length} items have no date stated in the document
                          </div>
                          <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: '#4A5568' }}>
                            Pick a target date to continue, or apply dates individually below.
                          </p>
                          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <label style={{ fontSize: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              Target date:
                              <input
                                type="date"
                                 value={docPromptDate}
                                style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #C9D0DC', fontSize: '12px' }}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDocPromptDate(val);
                                  if (val) {
                                    setDocActions((prev) =>
                                      prev.map((a) => (a.dueDate ? a : { ...a, dueDate: val, dueBasis: 'user_picked', addToCalendar: docGlobalCalendar }))
                                    );
                                  }
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              className="ach-btn-secondary"
                              style={{ padding: '4px 10px', fontSize: '11.5px' }}
                              onClick={() => {
                                if (!docPromptDate) return;
                                setDocActions((prev) =>
                                  prev.map((a) => (a.dueDate ? a : { ...a, dueDate: docPromptDate, dueBasis: 'user_picked', addToCalendar: docGlobalCalendar }))
                                );
                                showToast(`Applied ${docPromptDate} to undated items.`);
                              }}
                            >
                              Apply to all undated
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Concludo Calendar Integration Option */}
                      <div style={{ background: '#F4F6FA', border: '1px solid #C9D0DC', borderRadius: '6px', padding: '10px 14px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '12.5px', color: '#16263F' }}>
                            🗓️ Add to Concludo Calendar?
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#5A6478' }}>
                            Automatically sync scheduled tasks and events to your workspace calendar with timeline tracking.
                          </div>
                        </div>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 600, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={docGlobalCalendar}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setDocGlobalCalendar(checked);
                              setDocActions((prev) => prev.map((a) => (a.dueDate ? { ...a, addToCalendar: checked } : a)));
                            }}
                          />
                          Sync dated items to Concludo Calendar
                        </label>
                      </div>

                      {/* Actions Table with Per-Item Edits */}
                      <div style={{ maxHeight: '340px', overflowY: 'auto', overflowX: 'auto', border: '1px solid #E4E8EF', borderRadius: '6px', fontSize: '12px', marginBottom: '8px' }}>
                        <table style={{ width: '100%', minWidth: '720px', borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ background: '#F4F6FA', borderBottom: '1px solid #E4E8EF', textAlign: 'left', position: 'sticky', top: 0, zIndex: 2 }}>
                              <th style={{ padding: '8px 10px', width: '55px', background: '#F4F6FA' }}>ID</th>
                              <th style={{ padding: '8px 10px', minWidth: '280px', background: '#F4F6FA' }}>Task / Event</th>
                              <th style={{ padding: '8px 10px', width: '140px', background: '#F4F6FA' }}>Owner</th>
                              <th style={{ padding: '8px 10px', width: '135px', background: '#F4F6FA' }}>Date</th>
                              <th style={{ padding: '8px 10px', width: '95px', textAlign: 'center', background: '#F4F6FA' }}>To Calendar?</th>
                            </tr>
                          </thead>
                          <tbody>
                            {docActions.map((act, idx) => (
                              <tr key={idx} style={{ borderBottom: '1px solid #F0F2F7', background: !act.dueDate ? '#FFFDF5' : '#FFFFFF' }}>
                                <td style={{ padding: '8px 10px', fontWeight: 600, color: '#5A6478', verticalAlign: 'top' }}>{act.id}</td>
                                <td style={{ padding: '8px 10px', verticalAlign: 'top' }}>
                                  <input
                                    type="text"
                                    value={act.title}
                                    style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E4E8EF', padding: '4px 6px', borderRadius: '4px', fontSize: '12px' }}
                                    onFocus={(e) => (e.target.style.borderColor = '#16263F')}
                                    onBlur={(e) => (e.target.style.borderColor = '#E4E8EF')}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      setDocActions((prev) => prev.map((item, i) => (i === idx ? { ...item, title: v } : item)));
                                    }}
                                  />
                                  {act.stage && <span style={{ fontSize: '11px', color: '#5A6478', display: 'block', marginTop: '3px' }}>Stage: {act.stage}</span>}
                                </td>
                                <td style={{ padding: '8px 10px', verticalAlign: 'top' }}>
                                  <input
                                    type="text"
                                    value={act.owner}
                                    style={{ width: '100%', boxSizing: 'border-box', border: '1px solid #E4E8EF', padding: '4px 6px', borderRadius: '4px', fontSize: '11.5px' }}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      setDocActions((prev) => prev.map((item, i) => (i === idx ? { ...item, owner: v } : item)));
                                    }}
                                  />
                                </td>
                                <td style={{ padding: '8px 10px', verticalAlign: 'top' }}>
                                  <input
                                    type="date"
                                    value={act.dueDate}
                                    style={{ width: '100%', boxSizing: 'border-box', border: !act.dueDate ? '1px solid #E2B53C' : '1px solid #E4E8EF', padding: '4px 6px', borderRadius: '4px', fontSize: '11.5px', background: !act.dueDate ? '#FDF6E2' : '#FFFFFF' }}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      setDocActions((prev) =>
                                        prev.map((item, i) => (i === idx ? { ...item, dueDate: v, dueBasis: v ? 'user_picked' : 'none', addToCalendar: v ? docGlobalCalendar : false } : item))
                                      );
                                    }}
                                  />
                                </td>
                                <td style={{ padding: '8px 10px', textAlign: 'center', verticalAlign: 'top' }}>
                                  <input
                                    type="checkbox"
                                    checked={act.addToCalendar}
                                    disabled={!act.dueDate}
                                    onChange={(e) => {
                                      const c = e.target.checked;
                                      setDocActions((prev) => prev.map((item, i) => (i === idx ? { ...item, addToCalendar: c } : item)));
                                    }}
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: CSV Action Register (D9) */}
              {importTab === 'csv' && (
                <div>
                  <p style={{ fontSize: '13px', color: '#5A6478', marginTop: 0, marginBottom: '12px' }}>
                    Upload an action plan CSV with stated and derived items. Each row carries its origin tag.
                  </p>

                  <div style={{ marginBottom: '14px' }}>
                    <input
                      type="file"
                      accept=".csv"
                      aria-label="Upload CSV file"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setImportFileName(f.name);
                        setDuplicateWarning(null);
                        const r = new FileReader();
                        r.onload = (ev) => {
                          const txt = ev.target?.result as string;
                          if (txt) {
                            setImportRawCsv(txt);
                            const parsed = parseActionRegisterCsv(txt);
                            setImportRows(parsed);
                            if (user?.id) {
                              computeContentHash(txt).then((hash) => {
                                checkDuplicateBatch(supabase, user.id, hash).then((dup) => {
                                  if (dup.isDuplicate) {
                                    setDuplicateWarning(
                                      `A batch with this exact CSV content was already imported on ${new Date(
                                        dup.importedAt || ''
                                      ).toLocaleDateString('en-AU')}. Re-importing may create duplicate actions.`
                                    );
                                  }
                                });
                              });
                            }
                          }
                        };
                        r.readAsText(f);
                      }}
                    />
                  </div>

                  {duplicateWarning && (
                    <div style={{ background: '#FDF6E2', border: '1px solid #E2B53C', borderRadius: '6px', padding: '10px 14px', marginBottom: '12px', fontSize: '12.5px', color: '#16263F' }}>
                      ⚠️ {duplicateWarning}
                    </div>
                  )}

                  {importRows.length > 0 && (
                    <div>
                      <div style={{ maxHeight: '300px', overflowY: 'auto', overflowX: 'auto', border: '1px solid #E4E8EF', borderRadius: '6px', fontSize: '12px', marginTop: '10px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                          <thead>
                            <tr style={{ background: '#F4F6FA', borderBottom: '1px solid #E4E8EF', textAlign: 'left', position: 'sticky', top: 0, zIndex: 2 }}>
                              <th style={{ padding: '8px 10px', background: '#F4F6FA' }}>ID</th>
                              <th style={{ padding: '8px 10px', background: '#F4F6FA' }}>Action</th>
                              <th style={{ padding: '8px 10px', background: '#F4F6FA' }}>Owner</th>
                              <th style={{ padding: '8px 10px', background: '#F4F6FA' }}>Due</th>
                              <th style={{ padding: '8px 10px', background: '#F4F6FA' }}>Origin</th>
                            </tr>
                          </thead>
                          <tbody>
                            {importRows.slice(0, 20).map((r, idx) => (
                              <tr key={idx} style={{ borderBottom: '1px solid #F0F2F7' }}>
                                <td style={{ padding: '8px 10px', fontWeight: 600 }}>{r.id}</td>
                                <td style={{ padding: '8px 10px' }}>{r.action}</td>
                                <td style={{ padding: '8px 10px' }}>{r.owner || 'Unassigned'}</td>
                                <td style={{ padding: '8px 10px' }}>{r.due_date || r.due_text || 'Not stated'}</td>
                                <td style={{ padding: '8px 10px' }}>
                                  <span style={{
                                    display: 'inline-block',
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    background: r.origin === 'Stated in plan' ? '#EAF3EC' : '#FBF0D0',
                                    color: r.origin === 'Stated in plan' ? '#1E7A4C' : '#BC8A1C',
                                    fontWeight: 500,
                                    fontSize: '11px',
                                  }}>
                                    {r.origin}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {importRows.length > 20 && (
                          <div style={{ padding: '8px 10px', color: '#5A6478', textAlign: 'center', background: '#FAFAFC' }}>
                            + {importRows.length - 20} more rows
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {lastBatchId && (
                <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #E4E8EF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', color: '#5A6478' }}>
                    {lastBatchUndone ? 'Batch undone (soft-deleted)' : `Last imported batch: ${lastBatchId}`}
                  </span>
                  {!lastBatchUndone ? (
                    <button
                      type="button"
                      className="ach-btn-secondary"
                      style={{ color: '#A32A2A', borderColor: '#E8A0A0' }}
                      onClick={handleUndoBatch}
                    >
                      Undo import batch
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ach-btn-secondary"
                      style={{ color: '#16263F', borderColor: '#E2B53C' }}
                      onClick={handleRestoreBatch}
                    >
                      Restore import batch
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Footer - Fixed at bottom */}
            <div className="ach-modal-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ fontSize: '12px', color: '#5A6478', maxWidth: '60%' }}>
                {importTab === 'document' ? (
                  docActions.length > 0 ? (
                    <span>
                      <b>{docActions.length}</b> actions ready •{' '}
                      <b>{docActions.filter((a) => a.addToCalendar && a.dueDate).length}</b> will sync to Calendar
                    </span>
                  ) : (
                    <span>Select or drop a plan document to analyse with Document Intelligence Agent.</span>
                  )
                ) : (
                  importRows.length > 0 ? (
                    <span>
                      <b>{importRows.length}</b> actions ready ({importRows.filter((r) => r.origin === 'Stated in plan').length} stated, {importRows.filter((r) => r.origin === 'Derived by reviewer').length} derived)
                    </span>
                  ) : (
                    <span>Upload an action plan CSV (Action Plan v1.0 format).</span>
                  )
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="ach-btn-secondary"
                  onClick={handleCloseImportModal}
                >
                  Cancel
                </button>
                {importTab === 'document' ? (
                  <button
                    type="button"
                    className="ach-btn-primary"
                    disabled={docSaving || docActions.length === 0}
                    onClick={handleImportDocumentActions}
                  >
                    {docSaving ? 'Importing with Agent...' : `Import ${docActions.length} actions to Hub`}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ach-btn-primary"
                    disabled={importing || importRows.length === 0}
                    onClick={handleImportCsvActions}
                  >
                    {importing ? 'Importing...' : `Import ${importRows.length} actions`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Section 1.4) */}
      {deleteModalTask && (
        <div className="ach-modal-backdrop" role="dialog" aria-modal="true" aria-label="Delete task">
          <div className="ach-modal-box" style={{ width: '460px', maxWidth: 'calc(100vw - 32px)' }}>
            <div className="ach-modal-header">
              <h2 className="ach-heading" style={{ fontSize: '18px', margin: 0 }}>
                Delete this task?
              </h2>
              <button
                type="button"
                className="ach-btn-secondary"
                style={{ padding: '4px 8px', fontSize: '12px' }}
                onClick={() => setDeleteModalTask(null)}
              >
                ✕
              </button>
            </div>
            <div className="ach-modal-body">
              <p style={{ fontSize: '13px', color: 'var(--ach-navy)', lineHeight: 1.5, margin: '8px 0 12px 0' }}>
                &ldquo;{deleteModalTask.action_title}&rdquo; will be removed from your Actions, the Dashboard and any linked project view. You can restore it for 30 days.
              </p>
              {(deleteModalTask.source_type === 'calendar' || Boolean(deleteModalTask.source_id)) && (
                <div style={{ margin: '12px 0' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--ach-slate)' }}>
                    <input
                      type="checkbox"
                      checked={deleteCalendarItem}
                      onChange={(e) => setDeleteCalendarItem(e.target.checked)}
                    />
                    Also remove linked calendar item
                  </label>
                </div>
              )}
            </div>
            <div className="ach-modal-footer" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button className="ach-btn-secondary" onClick={() => setDeleteModalTask(null)}>
                Cancel
              </button>
              <button
                className="ach-btn-primary"
                style={{ background: 'var(--ach-red)', color: '#ffffff' }}
                onClick={handleDeleteTask}
              >
                Delete task
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Toast (Section 2.8) */}
      {toastState && (
        <div className="ach-toast" role="status">
          <span>{toastState.msg}</span>
          {toastState.undo && (
            <button onClick={handleUndoDelete}>Undo</button>
          )}
          {toastState.actionText && toastState.onAction && (
            <button
              type="button"
              onClick={() => {
                toastState.onAction?.();
                setToastState(null);
              }}
              style={{
                marginLeft: '10px',
                background: '#E2B53C',
                color: '#16263F',
                border: 'none',
                padding: '3px 8px',
                borderRadius: '4px',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {toastState.actionText}
            </button>
          )}
          {toastState.secondaryActionText && toastState.onSecondaryAction && (
            <button
              type="button"
              onClick={() => {
                toastState.onSecondaryAction?.();
              }}
              style={{
                marginLeft: '6px',
                background: 'rgba(255, 255, 255, 0.15)',
                color: '#FFFFFF',
                border: '1px solid rgba(255, 255, 255, 0.3)',
                padding: '3px 8px',
                borderRadius: '4px',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {toastState.secondaryActionText}
            </button>
          )}
        </div>
      )}

      {/* Modal: Add to Calendar Date Selection (Auto-filled from Action Item) */}
      {calendarPromptTask && (
        <div
          className="ach-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add to Concludo Calendar"
          onClick={() => setCalendarPromptTask(null)}
        >
          <div
            className="ach-modal-box"
            style={{ maxWidth: '480px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ach-modal-header">
              <h2 className="ach-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>📅 Add to Concludo Calendar</span>
              </h2>
              <button
                className="ach-btn-secondary"
                style={{ padding: '4px 8px', fontSize: '12px' }}
                onClick={() => setCalendarPromptTask(null)}
              >
                ✕
              </button>
            </div>
            <div className="ach-modal-body" style={{ padding: '16px' }}>
              <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#5A6478', lineHeight: 1.4 }}>
                This action item is currently unscheduled. Details are auto-filled from the action item below. Select a date to schedule it in Concludo Calendar:
              </p>

              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '12px', marginBottom: '16px' }}>
                <div style={{ fontWeight: 600, fontSize: '14px', color: '#0B1B3D', marginBottom: '6px' }}>
                  {calendarPromptTask.action_title}
                </div>
                <div style={{ fontSize: '12px', color: '#5A6478', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  {(calendarPromptTask.owner_name || calendarPromptTask.assigned_user_name) && (
                    <span><strong>Assignee:</strong> {calendarPromptTask.owner_name || calendarPromptTask.assigned_user_name}</span>
                  )}
                  {calendarPromptTask.priority && (
                    <span><strong>Priority:</strong> {calendarPromptTask.priority}</span>
                  )}
                  {calendarPromptTask.projects?.title && (
                    <span><strong>Project:</strong> {calendarPromptTask.projects.title}</span>
                  )}
                </div>
              </div>

              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#0B1B3D', marginBottom: '6px' }}>
                Schedule Date
              </label>
              <input
                type="date"
                className="ach-input"
                style={{ width: '100%' }}
                value={calendarPromptDate}
                onChange={(e) => setCalendarPromptDate(e.target.value)}
              />
            </div>
            <div className="ach-modal-footer">
              <button
                className="ach-btn-secondary"
                onClick={() => setCalendarPromptTask(null)}
              >
                Cancel
              </button>
              <button
                className="ach-btn-primary"
                disabled={!calendarPromptDate || calendarSaving}
                onClick={handleConfirmCalendarPrompt}
              >
                {calendarSaving ? 'Adding...' : 'Add to Calendar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Action Item */}
      {editModalTask && (
        <div
          className="ach-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ach-edit-modal-title"
          onClick={() => setEditModalTask(null)}
        >
          <div
            className="ach-modal-box"
            style={{ maxWidth: "560px", width: "100%" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ach-modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    padding: "3px 8px",
                    fontSize: "11px",
                    fontWeight: 600,
                    background: "#EEF1F7",
                    color: "var(--ach-navy)",
                    borderRadius: "4px",
                    border: "1px solid var(--ach-line)",
                  }}
                >
                  Edit action
                </div>
                <h2 id="ach-edit-modal-title" style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "var(--ach-navy)" }}>
                  Edit Action Item
                </h2>
              </div>
              <button
                className="ach-btn-secondary"
                style={{ padding: "4px 8px", fontSize: "12px" }}
                onClick={() => setEditModalTask(null)}
                aria-label="Close edit dialog"
              >
                ✕
              </button>
            </div>

            <div className="ach-modal-body" style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "14px" }}>
              {editError && (
                <div
                  style={{
                    padding: "8px 12px",
                    background: "#FDE8E8",
                    color: "#9B1C1C",
                    borderRadius: "6px",
                    fontSize: "12px",
                  }}
                >
                  {editError}
                </div>
              )}

              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "var(--ach-navy)",
                    marginBottom: "4px",
                  }}
                >
                  Action title <span style={{ color: "#D32F2F" }}>*</span>
                </label>
                <textarea
                  className="ach-input"
                  value={editTaskTitle}
                  onChange={(e) => setEditTaskTitle(e.target.value)}
                  rows={2}
                  style={{
                    width: "100%",
                    resize: "vertical",
                    padding: "8px 10px",
                    fontSize: "13px",
                    borderRadius: "6px",
                    border: "1px solid var(--ach-line)",
                    fontFamily: "Inter, Arial, sans-serif",
                  }}
                  placeholder="Enter action title"
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--ach-navy)",
                      marginBottom: "4px",
                    }}
                  >
                    Due date
                  </label>
                  <input
                    type="date"
                    className="ach-input"
                    value={editTaskDueDate}
                    onChange={(e) => setEditTaskDueDate(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "7px 10px",
                      fontSize: "13px",
                      borderRadius: "6px",
                      border: "1px solid var(--ach-line)",
                    }}
                  />
                  {editTaskDueDate && (
                    <button
                      type="button"
                      onClick={() => setEditTaskDueDate("")}
                      style={{
                        background: "none",
                        border: "none",
                        color: "#5A6478",
                        fontSize: "11px",
                        cursor: "pointer",
                        padding: "2px 0",
                        textDecoration: "underline",
                      }}
                    >
                      Clear due date (make unscheduled)
                    </button>
                  )}
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--ach-navy)",
                      marginBottom: "4px",
                    }}
                  >
                    Assignee
                  </label>
                  <input
                    type="text"
                    className="ach-input"
                    value={editTaskAssignee}
                    onChange={(e) => setEditTaskAssignee(e.target.value)}
                    placeholder="e.g. Anthony Cortez"
                    style={{
                      width: "100%",
                      padding: "7px 10px",
                      fontSize: "13px",
                      borderRadius: "6px",
                      border: "1px solid var(--ach-line)",
                    }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--ach-navy)",
                      marginBottom: "4px",
                    }}
                  >
                    Priority
                  </label>
                  <select
                    value={editTaskPriority}
                    onChange={(e) => setEditTaskPriority(e.target.value as ActionPriority)}
                    style={{
                      width: "100%",
                      padding: "7px 10px",
                      fontSize: "13px",
                      borderRadius: "6px",
                      border: "1px solid var(--ach-line)",
                      background: "#ffffff",
                    }}
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="normal">Normal</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--ach-navy)",
                      marginBottom: "4px",
                    }}
                  >
                    Status
                  </label>
                  <select
                    value={editTaskStatus}
                    onChange={(e) => setEditTaskStatus(e.target.value as ActionStatus)}
                    style={{
                      width: "100%",
                      padding: "7px 10px",
                      fontSize: "13px",
                      borderRadius: "6px",
                      border: "1px solid var(--ach-line)",
                      background: "#ffffff",
                    }}
                  >
                    <option value="not_started">Not started</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Complete</option>
                    <option value="waiting">Waiting on someone else</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>
              </div>

              <div
                style={{
                  background: "#F4F7FC",
                  padding: "10px 12px",
                  borderRadius: "6px",
                  border: "1px solid #D9E1EC",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <input
                  type="checkbox"
                  id="edit-sync-cal-toggle"
                  checked={editSyncCalendar}
                  onChange={(e) => setEditSyncCalendar(e.target.checked)}
                  style={{ width: "15px", height: "15px", accentColor: "var(--ach-navy)", cursor: "pointer" }}
                />
                <label
                  htmlFor="edit-sync-cal-toggle"
                  style={{ fontSize: "12px", color: "var(--ach-navy)", cursor: "pointer", margin: 0 }}
                >
                  Sync changes to Concludo Calendar
                </label>
              </div>
            </div>

            <div className="ach-modal-footer">
              <button
                className="ach-btn-secondary"
                onClick={() => setEditModalTask(null)}
                disabled={editSaving}
              >
                Cancel
              </button>
              <button
                className="ach-btn-primary"
                onClick={handleSaveEdit}
                disabled={editSaving}
                style={{ minWidth: "110px" }}
              >
                {editSaving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActionHubPage;

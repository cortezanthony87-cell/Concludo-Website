/* Concludo Meeting Output Studio v2
   Three steps: Add sources, Review, Document..
   Nothing is sent anywhere: all processing runs in the browser. */
// @ts-nocheck
/* Concludo Meeting Output Studio v2, mountable module.
   mountMeetingStudio(root, options) renders the three-step studio into root and returns an unmount function.
   Styles are scoped under .cmo (meeting-output.css). Nothing is sent anywhere unless options.onSave is supplied. */
import * as CE from '../../lib/intelligence/meetingEngine';
import { fromEngineRecord, renderDeckHtml, renderDeckPptx, validateDeck } from '../../lib/outputs/deck';
import { SAMPLE_TRANSCRIPT, SAMPLE_DOC } from './samples';
import { emailBodyHtml, emailBodyText } from '../../lib/outputs/followUpEmailFormat';
import { planTimeline, fromEngineModel, renderTimeline, timelineFileName, STATUS as TL_STATUS } from '../../lib/outputs/timeline/timelineDeck';
import { sanitizePptxPackageBlob } from '../../lib/outputs/timeline/renderTimelinePptx';
import { triggerFileDownload } from '../../lib/utils/downloadFile';
import tlBgCover from '../../lib/outputs/timeline/assets/bg_cover.jpg';
import tlBgRoadmap from '../../lib/outputs/timeline/assets/bg_roadmap.jpg';
import tlBgGrid from '../../lib/outputs/timeline/assets/bg_grid.jpg';
import tlBgRidge from '../../lib/outputs/timeline/assets/bg_ridge.jpg';
import tlBgAttention from '../../lib/outputs/timeline/assets/bg_attention.jpg';
import tlBgClose from '../../lib/outputs/timeline/assets/bg_close.jpg';

export function mountMeetingStudio(root, opts = {}) {
  root.classList.add('cmo');
  if (opts.embedded) root.classList.add('cmo-embedded');
  const A = { lockup: opts.logo || '/brand/Concludo_lockup_horizontal_760w.png', lockupRev: opts.logoReversed || '/brand/Concludo_logo_horizontal_reversed_for_dark.png' };
  const listeners = [];
  let finishPrint = null;
  let previewMode = 'fit';
  let previewFrame = 0;
  const fitPreview = () => {
    const host = root.querySelector('#pages');
    if (!host) return;
    const style = getComputedStyle(host);
    const width = host.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    host.querySelectorAll('.page').forEach((page) => {
      // A transform preserves A4 typesetting exactly. The frame reserves its
      // scaled footprint, so pages neither overlap nor leave phantom scroll space.
      let frame = page.parentElement;
      if (!frame.classList.contains('page-frame')) {
        frame = document.createElement('div');
        frame.className = 'page-frame';
        page.before(frame);
        frame.appendChild(page);
      }
      const scale = previewMode === 'actual' ? 1 : Math.min(1, Math.max(0.1, width / page.offsetWidth));
      frame.style.width = `${page.offsetWidth * scale}px`;
      frame.style.height = `${page.offsetHeight * scale}px`;
      page.style.transform = `scale(${scale})`;
    });
  };
  const schedulePreview = () => {
    cancelAnimationFrame(previewFrame);
    previewFrame = requestAnimationFrame(fitPreview);
  };
  const previewObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(schedulePreview) : null;
  previewObserver?.observe(root);
  const on = (target, type, fn) => { target.addEventListener(type, fn); listeners.push([target, type, fn]); };
  const scroller = () => {
    let el = root.parentElement;
    while (el && el !== document.body) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight) return el;
      el = el.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  };
  const getY = () => scroller().scrollTop;
  const setY = (y, smooth) => scroller().scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' });
  const $ = (s, r = root) => r.querySelector(s);
  const ratingLabel = (v) => (v === 'not_rated' || !v) ? 'Not rated' : String(v);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (iso, wd) => (iso ? CE.fmtDate(iso, { weekday: !!wd }) : '');
  const short = (iso) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-AU', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : '');
  const shortTxt = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n)).replace(/[,;:]$/, '') + '…');
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b || a + 's'}`;

  /* ----------------------------------------------------------- icons */
  const P = {
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
    notes: '<path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4M8 12h8M8 16h6"/>',
    file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 20h16"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    board: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M7 9h6M7 12h10"/>',
    stack: '<rect x="4" y="3" width="13" height="16" rx="2"/><path d="M8 21h10a2 2 0 0 0 2-2V7"/><path d="M7.5 8h6M7.5 11.5h6M7.5 15h4"/>',
    one: '<path d="M6 3h12v18H6z"/><path d="M9 7h6M9 11h6M9 15h3"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    gavel: '<path d="M14 5l5 5M11 8l5 5M9 10l5 5-3 3-5-5zM4 20l6-6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    quote: '<path d="M7 7h4v4H7zM7 11c0 3-1 4-3 5M15 7h4v4h-4zM15 11c0 3-1 4-3 5"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    timeline: '<circle cx="5" cy="18" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 16l3.5-3.5M14 10.5L17 7.5"/>',
  };
  const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

  /* ----------------------------------------------------------- state */
  let BUILDING = false;
  const S = {
    step: 1,
    tab: 'paste',
    draft: '',
    draftNotes: '',
    sources: [],
    meta: { title: '', meetingType: '', meetingDate: '', organisation: '', project: '' },
    detected: {},
    model: null,
    filter: 'all',
    section: 'bottom',
    template: 'full',
    emailAudience: opts.model?.followUp?.audience || 'client',
    correctionDeadline: opts.model?.followUp?.correctionDeadline || '',
    deckAudience: 'client',
    deckQuotes: false,
    deckPreparedWith: true,
    deckFonts: 'brand',
    error: '',
    outline: [],
    draftingMethod: opts.draftingMethod || null,
    draftingReason: null,
    speakerNames: {},
    speakerIgnore: {},
    ignoredSpeakers: [],
    speakerApplied: "",
  };
  const CAN_FILE = opts.canFile !== false;
  const CAN_DRAFT_EMAIL = opts.canDraftEmail !== false;
  const CAN_EXPORT_DECK = opts.canExportDeck !== false;
  // Full report sections that are Pro and above. Each also needs its written release before it appears:
  //   timelineReleased: true only after Anthony writes "release the timeline"
  //   deckReleased:     true only after Anthony writes "release the deck"
  const CAN_EXPORT_TIMELINE = opts.canExportTimeline === true;
  const SHOW_TIMELINE = CAN_EXPORT_TIMELINE && opts.timelineReleased === true;
  const SHOW_DECK = CAN_EXPORT_DECK && opts.deckReleased === true;
  const IS_FUTURISTIC = opts.futuristicInput === true;
  const deckSlots = [];
  const MEETING_TYPES = ['Leadership meeting', 'Board meeting', 'Steering committee', 'Project kick-off', 'Client meeting', 'Status meeting', 'Workshop', 'Meeting'];

  const allSources = () => {
    const list = [...S.sources];
    if (S.draft.trim()) list.unshift({ name: 'Pasted transcript', kind: 'transcript', text: S.draft });
    if (S.draftNotes.trim()) list.push({ name: 'Pasted notes', kind: 'notes', text: S.draftNotes });
    return list;
  };

  /* Speaker labels from recorders and pens read "Speaker 0", "Speaker 1". Names are only as good as the device, so the
     person can name them here before the record is built, or leave them as they are. Nothing is guessed. */
  const SPEAKER_LINE = /^\s*(?:\[?(?:\d{1,2}:)?\d{1,2}:\d{2}\]?\s+)?(Speaker\s+[A-Za-z0-9]+)(?=\s*(?:\[?(?:\d{1,2}:)?\d{1,2}:\d{2}\]?)?\s*(?::|$))/;
  const detectSpeakers = () => {
    const counts = new Map();
    allSources().filter((x) => x.kind !== 'document').forEach((x) => {
      x.text.split(/\r?\n/).forEach((line) => {
        const m = line.match(SPEAKER_LINE);
        if (m) { const k = m[1].replace(/\s+/g, ' '); counts.set(k, (counts.get(k) || 0) + 1); }
      });
    });
    return [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  };
  /* Pens and recorders write "Speaker 0 00:07". The basic reader cannot take a digit as a name, so for that path the
     labels become letters in order of how much each spoke (the same idea the full drafting uses). Quotes are untouched. */
  const lettersForLabels = (srcs) => {
    const counts = new Map();
    srcs.filter((x) => x.kind !== 'document').forEach((x) => x.text.split(/\r?\n/).forEach((line) => {
      const m = line.match(SPEAKER_LINE);
      if (m && /^Speaker\s+\d+$/i.test(m[1].replace(/\s+/g, ' '))) { const k = m[1].replace(/\s+/g, ' '); counts.set(k, (counts.get(k) || 0) + 1); }
    }));
    const order = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 26);
    const map = new Map(order.map((k, i) => [k, 'Speaker ' + String.fromCharCode(65 + i)]));
    return map;
  };
  const normaliseSpeakerLabels = (srcs) => {
    const map = lettersForLabels(srcs);
    if (!map.size) return srcs;
    return srcs.map((x) => {
      if (x.kind === 'document') return x;
      const text = x.text.split(/\r?\n/).map((line) => {
        const m = line.match(SPEAKER_LINE);
        if (!m) return line;
        const to = map.get(m[1].replace(/\s+/g, ' '));
        return to ? line.replace(m[1], to) : line;
      }).join('\n');
      return { ...x, text };
    });
  };
  /* Review step: speaker labels from a recorder or pen are numbers or letters, and which is which is hard to know before
     reading the record. So names are added here, with the lines each speaker said shown beside the box. */
  const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const labelRe = /^Speaker\b/i;
  const speakerEvidence = (m) => {
    const by = new Map();
    const add = (name, ev, id) => {
      if (!name) return;
      if (!by.has(name)) by.set(name, []);
      if (ev && ev.quote) by.get(name).push({ id, quote: ev.quote });
    };
    (m.participants || []).forEach((p) => add(p.name));
    [m.decisions, m.actions, m.risks, m.openItems].forEach((xs) => (xs || []).forEach((x) => {
      (x.evidence || []).forEach((ev) => add(ev.speaker, ev, x.id));
      add(x.owner); add(x.calledBy); add(x.raisedBy); add(x.resolver);
    }));
    return by;
  };
  const replaceSpeakers = (node, map) => {
    const names = Object.keys(map).sort((a, b) => b.length - a.length);
    if (!names.length) return 0;
    const re = new RegExp('(?<![A-Za-z0-9])(' + names.map(reEsc).join('|') + ')(?![A-Za-z0-9])', 'g');
    let n = 0;
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach((k) => {
        const v = o[k];
        if (typeof v === 'string') {
          if (k === 'quote' || k === 'display_quote') return;
          const out = v.replace(re, (mm) => { n += 1; return map[mm]; });
          if (out !== v) o[k] = out;
        } else walk(v);
      });
    };
    walk(node);
    return n;
  };
  function speakerCard(m) {
    const by = speakerEvidence(m);
    const labelled = [...by.keys()].filter((k) => labelRe.test(k) && !(S.ignoredSpeakers || []).includes(k)).sort();
    if (!labelled.length) return '';
    return `<section class="cmo-speakers" id="sec-speakers" aria-label="Who is who"><h3>Who is who?</h3>
      <p>Your recorder or pen labelled the speakers and can be wrong. Read what each one said, then add a name if you are sure. Leave a box empty to keep the label. If a label is only background noise and nobody was really there, tick \"Not in the meeting\" to remove it from the attendance. Names are applied to the whole record, so if the meeting had many people you can leave them all as they are.</p>
      ${S.speakerApplied ? `<div class="cmo-speaker-ok" role="status">${esc(S.speakerApplied)}</div>` : ''}
      <div class="cmo-speaker-list">${labelled.map((name) => {
        const seen = new Set();
        const quotes = (by.get(name) || []).filter((q) => (seen.has(q.quote) ? false : seen.add(q.quote))).sort((a, b) => b.quote.length - a.quote.length).slice(0, 3);
        return `<div class="cmo-speaker-row"><label>${esc(name)}<input type="text" data-speaker="${esc(name)}" value="${esc(S.speakerNames[name] || '')}" placeholder="Leave as ${esc(name)}" maxlength="60" autocomplete="off"></label>
          <label class="cmo-speaker-ignore"><input type="checkbox" data-speaker-ignore="${esc(name)}" ${S.speakerIgnore[name] ? 'checked' : ''}><span>Not in the meeting (background noise or a recorder error)</span></label>
          <div class="cmo-speaker-quotes">${quotes.length ? quotes.map((q) => `<blockquote><span class="cmo-speaker-ref">${esc(q.id || '')}</span> ${esc(shortTxt(q.quote, 170))}</blockquote>`).join('') : '<small>No quoted lines from this speaker in the record yet.</small>'}</div></div>`;
      }).join('')}</div>
      <div class="cmo-speaker-actions"><button class="btn primary sm" data-act="apply-speakers" type="button">${ic('check')}<span>Apply names</span></button></div>
    </section>`;
  }

  /* ----------------------------------------------------------- shell */
  function render() {
    if (S.step === 1 && IS_FUTURISTIC) {
      root.classList.add('cmo-futuristic-step1');
    } else {
      root.classList.remove('cmo-futuristic-step1');
    }
    const app = root;
    const steps = [
      [1, 'Add sources'],
      [2, 'Review'],
      [3, 'Document'],
    ];
    const canGo = (n) => n === 1 || !!S.model;
    app.innerHTML = `
      <header class="topbar">
        <div class="brand">${opts.embedded ? '' : `<img src="${A.lockup}" alt="Concludo">`}<div class="crumb">${opts.embedded ? '' : 'Workspace &nbsp;/&nbsp; '}<b>Meeting output</b></div></div>
        <nav class="stepper" aria-label="Progress">
          ${steps
            .map(([n, l], i) => `${i ? '<span class="step-sep"></span>' : ''}<button class="step ${S.step === n ? 'active' : S.step > n ? 'done' : ''}" data-go="${n}" ${canGo(n) ? '' : 'disabled'} aria-current="${S.step === n ? 'step' : 'false'}"><span class="n">${S.step > n ? ic('check') : n}</span><span class="l">${l}</span></button>`)
            .join('')}
        </nav>
        <div class="top-actions">${S.model ? `<button class="btn sm" data-act="save">${ic('save')}<span>Save to project</span></button>` : ''}</div>
      </header>
      <main id="main">${S.step === 1 ? viewImport() : S.step === 2 ? viewReview() : viewDocument()}</main>`;
    if (S.step === 3) buildDocument();
    if (S.step === 2) observeSections();
  }

  /* ======================================================= STEP 1: IMPORT */
  function viewImportClassic() {
    const srcs = allSources();
    const words = srcs.reduce((a, s) => a + s.text.split(/\s+/).filter(Boolean).length, 0);
    const speakerLinesBase = (S.draft.match(/^\s*(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)?[A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3}\s*(?:\([^)]*\))?\s*:\s+\S/gm) || []).length;
    const speakerLines = Math.max(speakerLinesBase, detectSpeakers().reduce((a, [, k]) => a + k, 0));
    const stamps = (S.draft.match(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g) || []).length;
    const det = (k) => (S.detected[k] && S.meta[k] === S.detected[k] ? '<span class="detected">Detected</span>' : '');
    return `<div class="wrap">
      <div class="page-head">
        <div><div class="eyebrow">Step 1 of 3</div><h1>Add the meeting</h1>
        <p>Paste a transcript, add your notes or import files. Concludo works from what you give it, whatever recorded the meeting. Nothing leaves this browser until you save.</p></div>
        <button class="btn" data-act="sample">${ic('spark')}<span>Load fictional sample</span></button>
      </div>
      <div class="import-grid">
        <section class="card">
          <div class="card-b">
            <div class="tabs" role="tablist">
              <button class="tab ${S.tab === 'paste' ? 'active' : ''}" data-tab="paste" role="tab">${ic('paste')}Paste transcript</button>
              <button class="tab ${S.tab === 'notes' ? 'active' : ''}" data-tab="notes" role="tab">${ic('notes')}Add notes</button>
              <button class="tab ${S.tab === 'files' ? 'active' : ''}" data-tab="files" role="tab">${ic('upload')}Import files</button>
            </div>
            <div style="margin-top:14px">
            ${S.tab === 'paste'
              ? `<div class="cmo-preview-banner" style="background:rgba(226,181,60,0.12);border:1px solid rgba(226,181,60,0.38);border-radius:8px;padding:10px 14px;margin-bottom:12px;display:flex;align-items:center;gap:10px;color:#f3c958;font-size:0.86rem;line-height:1.45;"><span style="font-weight:700;display:inline-flex;align-items:center;gap:6px;">${ic('alert')}Preview.</span><span>Use sample information only. Do not paste real client conversations.</span></div><label class="sr" for="draft">Transcript</label><textarea id="draft" class="paste" data-bind="draft" placeholder="Paste a transcript with speaker names, for example:\n\n[00:03:02] Mara Ellis: Decision: we cut over to the new CRM on Monday 16 November.\n[00:03:48] Tom Nguyen: I'll run two training sessions the week of the 9th.">${esc(S.draft)}</textarea>
                 <div class="signals">${S.draft.trim() ? `<span class="tag ${speakerLines >= 2 ? 'ok' : 'line'}">${ic(speakerLines >= 2 ? 'check' : 'alert')}${speakerLines >= 2 ? `${speakerLines} speaker lines` : 'No speaker labels found'}</span><span class="tag ${stamps ? 'ok' : 'line'}">${stamps ? `${stamps} timestamps` : 'No timestamps'}</span><span>${S.draft.split(/\s+/).filter(Boolean).length.toLocaleString()} words</span>` : '<span>Speaker names and timestamps make owners and evidence more precise. Neither is required.</span>'}</div>`
              : S.tab === 'notes'
              ? `<label class="sr" for="notes">Notes</label><textarea id="notes" class="paste" data-bind="draftNotes" placeholder="Meeting notes, minutes or a summary. Lines that start with Decision:, Action:, Risk: or Open question: are read exactly as written.">${esc(S.draftNotes)}</textarea>`
              : `<div class="drop" id="drop"><div class="big">${ic('upload')}</div><b>Drop files here, or choose files</b><span>Transcripts (.vtt, .srt, .txt), notes (.md, .txt) and documents (.docx, .pdf)</span><button class="btn sm" data-act="pick" style="margin-top:6px">Choose files</button><input type="file" id="file" multiple accept=".txt,.md,.vtt,.srt,.csv,.json,.docx,.pdf" hidden></div>`}
            </div>
            ${srcs.length ? `<div class="sources">${srcs
              .map((s, i) => `<div class="src"><div class="ic">${ic(s.kind === 'document' ? 'doc' : s.kind === 'notes' ? 'notes' : 'paste')}</div><div><div class="nm">${esc(s.name)}</div><div class="sub">${s.kind === 'transcript' ? 'Transcript' : s.kind === 'notes' ? 'Notes' : 'Supporting document'} · ${s.text.split(/\s+/).filter(Boolean).length.toLocaleString()} words</div></div>
                <select data-kind="${i}" aria-label="Source type" class="btn sm" style="font-weight:500"><option value="transcript" ${s.kind === 'transcript' ? 'selected' : ''}>Transcript</option><option value="notes" ${s.kind === 'notes' ? 'selected' : ''}>Notes</option><option value="document" ${s.kind === 'document' ? 'selected' : ''}>Document</option></select>
                <button class="btn ghost sm" data-rm="${i}" aria-label="Remove ${esc(s.name)}">${ic('trash')}</button></div>`)
              .join('')}</div>` : ''}
            ${S.error ? `<div class="err">${esc(S.error)}</div>` : ''}
          </div>
        </section>
        <aside class="card">
          <div class="card-h"><h2>Meeting details</h2><span class="tag line">${words.toLocaleString()} words in</span></div>
          <div class="card-b">
            <div class="field"><label for="m-title">Title ${det('title')}</label><input id="m-title" data-meta="title" value="${esc(S.meta.title)}" placeholder="Found in the source if stated"></div>
            <div class="row2">
              <div class="field"><label for="m-date">Date ${det('meetingDate')}</label><input id="m-date" type="date" data-meta="meetingDate" value="${esc(S.meta.meetingDate)}"></div>
              <div class="field"><label for="m-type">Type ${det('meetingType')}</label><select id="m-type" data-meta="meetingType"><option value="">Detect from source</option>${[...new Set([S.meta.meetingType, ...MEETING_TYPES].filter(Boolean))].map((t) => `<option ${t === S.meta.meetingType ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
            </div>
            <div class="field"><label for="m-org">Organisation ${det('organisation')}</label><input id="m-org" data-meta="organisation" value="${esc(S.meta.organisation)}" placeholder="Optional"></div>
            <div class="field"><label for="m-proj">Project ${det('project')}</label><input id="m-proj" data-meta="project" value="${esc(S.meta.project)}" placeholder="Optional"></div>
            <button class="btn primary lg${BUILDING ? ' cmo-building' : ''}" style="width:100%" data-act="generate" ${srcs.length && !BUILDING ? '' : 'disabled'} ${BUILDING ? 'aria-busy="true"' : ''}>${BUILDING ? '<span class="cmo-spin" aria-hidden="true"></span><span>Building your record…</span>' : `${ic('spark')}<span>Build the meeting record</span>`}</button>
            ${BUILDING ? buildingNote() : ''}
            <div class="note">Concludo proposes. You confirm. Every item it finds links back to the line it came from, and anything not said in the meeting is shown as a gap, not filled in.</div>
          </div>
        </aside>
      </div>
      <div class="how">
        <div><b><span>1</span>Add sources</b><p>Transcripts, notes and documents from any recorder or platform.</p></div>
        <div><b><span>2</span>Review</b><p>Confirm, edit or exclude each decision, action, risk and open item.</p></div>
        <div><b><span>3</span>Document</b><p>A board-ready record in four templates, plus a follow-up email draft.</p></div>
      </div>
    </div>`;
  }

  function viewImportFuturistic() {
    const srcs = allSources();
    const words = srcs.reduce((a, s) => a + s.text.split(/\s+/).filter(Boolean).length, 0);
    const speakerLinesBase = (S.draft.match(/^\s*(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)?[A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){0,3}\s*(?:\([^)]*\))?\s*:\s+\S/gm) || []).length;
    const speakerLines = Math.max(speakerLinesBase, detectSpeakers().reduce((a, [, k]) => a + k, 0));
    const stamps = (S.draft.match(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g) || []).length;
    const det = (k) => (S.detected[k] && S.meta[k] === S.detected[k] ? '<span class="detected">Detected</span>' : '');
    const wordPillText = words === 1 ? '1 word in' : `${words.toLocaleString()} words in`;

    return `<div class="cmo-fut-wrap">
      <div class="cmo-fut-top">
        <div>
          <div class="cmo-fut-eyebrow"><i></i>STEP 1 OF 3</div>
          <h1>Add the meeting</h1>
          <p class="cmo-fut-sub">Paste a transcript, add your notes or import files. Concludo works from what you give it, whatever recorded the meeting. Nothing leaves this browser until you save.</p>
        </div>
        <div class="cmo-fut-top-right">
          <button class="cmo-fut-btn-s" data-act="sample" type="button">${ic('spark')}<span>Load fictional sample</span></button>
        </div>
      </div>

      <div class="cmo-fut-import-grid">
      <section class="cmo-fut-card">
        <div class="cmo-fut-tabs" role="tablist" aria-label="Meeting source tabs">
          <button class="cmo-fut-tab ${S.tab === 'paste' ? 'on' : ''}" data-tab="paste" role="tab" id="cmo-tab-paste" aria-controls="cmo-panel-paste" aria-selected="${S.tab === 'paste' ? 'true' : 'false'}" tabindex="${S.tab === 'paste' ? '0' : '-1'}">${ic('paste')}<span>Paste transcript</span></button>
          <button class="cmo-fut-tab ${S.tab === 'notes' ? 'on' : ''}" data-tab="notes" role="tab" id="cmo-tab-notes" aria-controls="cmo-panel-notes" aria-selected="${S.tab === 'notes' ? 'true' : 'false'}" tabindex="${S.tab === 'notes' ? '0' : '-1'}">${ic('notes')}<span>Add notes</span></button>
          <button class="cmo-fut-tab ${S.tab === 'files' ? 'on' : ''}" data-tab="files" role="tab" id="cmo-tab-files" aria-controls="cmo-panel-files" aria-selected="${S.tab === 'files' ? 'true' : 'false'}" tabindex="${S.tab === 'files' ? '0' : '-1'}">${ic('upload')}<span>Import files</span></button>
        </div>
        <div class="cmo-fut-tabcontent" id="cmo-panel-${S.tab}" role="tabpanel" aria-labelledby="cmo-tab-${S.tab}">
          ${S.tab === 'paste'
            ? `<div class="cmo-preview-banner" style="background:rgba(226,181,60,0.12);border:1px solid rgba(226,181,60,0.38);border-radius:8px;padding:10px 14px;margin-bottom:12px;display:flex;align-items:center;gap:10px;color:#f3c958;font-size:0.86rem;line-height:1.45;"><span style="font-weight:700;display:inline-flex;align-items:center;gap:6px;">${ic('alert')}Preview.</span><span>Use sample information only. Do not paste real client conversations.</span></div><div class="cmo-fut-ta-box">
                 <div class="cmo-fut-scan" aria-hidden="true"></div>
                 <label class="sr" for="draft">Transcript</label>
                 <textarea id="draft" class="cmo-fut-paste" data-bind="draft" placeholder="Paste a transcript with speaker names, for example:&#10;&#10;[00:03:02] Mara Ellis: Decision: we cut over to the new CRM on Monday 16 November.&#10;[00:03:48] Tom Nguyen: I'll run two training sessions the week of the 9th.">${esc(S.draft)}</textarea>
               </div>`
            : S.tab === 'notes'
            ? `<div class="cmo-fut-ta-box">
                 <div class="cmo-fut-scan" aria-hidden="true"></div>
                 <label class="sr" for="notes">Notes</label>
                 <textarea id="notes" class="cmo-fut-paste" data-bind="draftNotes" placeholder="Meeting notes, minutes or a summary. Lines that start with Decision:, Action:, Risk: or Open question: are read exactly as written.">${esc(S.draftNotes)}</textarea>
               </div>`
            : `<div class="cmo-fut-drop drop" id="drop">
                 <div class="big">${ic('upload')}</div>
                 <b>Drop files here, or choose files</b>
                 <span>Transcripts (.vtt, .srt, .txt), notes (.md, .txt) and documents (.docx, .pdf)</span>
                 <button class="cmo-fut-btn-s sm" data-act="pick" type="button" style="margin-top:6px">Choose files</button>
                 <input type="file" id="file" multiple accept=".txt,.md,.vtt,.srt,.csv,.json,.docx,.pdf" hidden>
               </div>`
          }
        </div>
        <div class="cmo-fut-hint">
          ${S.tab === 'paste' && S.draft.trim()
            ? `<span class="tag ${speakerLines >= 2 ? 'ok' : 'line'}">${ic(speakerLines >= 2 ? 'check' : 'alert')}${speakerLines >= 2 ? `${speakerLines} speaker lines` : 'No speaker labels found'}</span><span class="tag ${stamps ? 'ok' : 'line'}">${stamps ? `${stamps} timestamps` : 'No timestamps'}</span><span>${S.draft.split(/\s+/).filter(Boolean).length.toLocaleString()} words</span>`
            : `<span>Speaker names and timestamps make owners and evidence more precise. Neither is required.</span>`}
        </div>
        ${srcs.length ? `<div class="sources" style="margin-top:16px">${srcs
          .map((s, i) => `<div class="src"><div class="ic">${ic(s.kind === 'document' ? 'doc' : s.kind === 'notes' ? 'notes' : 'paste')}</div><div><div class="nm">${esc(s.name)}</div><div class="sub">${s.kind === 'transcript' ? 'Transcript' : s.kind === 'notes' ? 'Notes' : 'Supporting document'} · ${s.text.split(/\s+/).filter(Boolean).length.toLocaleString()} words</div></div>
            <select data-kind="${i}" aria-label="Source type" class="btn sm" style="font-weight:500"><option value="transcript" ${s.kind === 'transcript' ? 'selected' : ''}>Transcript</option><option value="notes" ${s.kind === 'notes' ? 'selected' : ''}>Notes</option><option value="document" ${s.kind === 'document' ? 'selected' : ''}>Document</option></select>
            <button class="btn ghost sm" data-rm="${i}" aria-label="Remove ${esc(s.name)}">${ic('trash')}</button></div>`)
          .join('')}</div>` : ''}
        ${S.error ? `<div class="err" style="margin-top:12px">${esc(S.error)}</div>` : ''}
      </section>

      <aside class="cmo-fut-card cmo-fut-card-gold">
        <div class="cmo-fut-dh">
          <h2>Meeting details</h2>
          <span class="cmo-fut-pill" id="wc">${wordPillText}</span>
        </div>
        <div class="cmo-fut-grid">
          <div class="cmo-fut-f full">
            <label for="m-title">Title ${det('title')}</label>
            <input id="m-title" class="cmo-fut-in" data-meta="title" value="${esc(S.meta.title)}" placeholder="Found in the source if stated">
          </div>
          <div class="cmo-fut-f">
            <label for="m-date">Date ${det('meetingDate')}</label>
            <input id="m-date" class="cmo-fut-in" type="date" data-meta="meetingDate" value="${esc(S.meta.meetingDate)}">
          </div>
          <div class="cmo-fut-f">
            <label for="m-type">Type ${det('meetingType')}</label>
            <select id="m-type" class="cmo-fut-in" data-meta="meetingType">
              <option value="">Detect from source</option>
              ${[...new Set([S.meta.meetingType, ...MEETING_TYPES].filter(Boolean))].map((t) => `<option ${t === S.meta.meetingType ? 'selected' : ''}>${esc(t)}</option>`).join('')}
            </select>
          </div>
          <div class="cmo-fut-f">
            <label for="m-org">Organisation ${det('organisation')}</label>
            <input id="m-org" class="cmo-fut-in" data-meta="organisation" value="${esc(S.meta.organisation)}" placeholder="Optional">
          </div>
          <div class="cmo-fut-f">
            <label for="m-proj">Project ${det('project')}</label>
            <input id="m-proj" class="cmo-fut-in" data-meta="project" value="${esc(S.meta.project)}" placeholder="Optional">
          </div>
        </div>
        <button class="cmo-fut-cta ${srcs.length && !BUILDING ? 'ready' : ''}${BUILDING ? ' cmo-building' : ''}" data-act="generate" ${srcs.length && !BUILDING ? '' : 'disabled'} ${BUILDING ? 'aria-busy="true"' : ''} type="button">
          ${BUILDING ? '<span class="cmo-spin" aria-hidden="true"></span><span>Building your record…</span>' : `${ic('spark')}<span>Build the meeting record</span>`}
        </button>
        ${BUILDING ? buildingNote() : ''}
        <div class="cmo-fut-note">
          Concludo proposes. You confirm. Every item it finds links back to the line it came from, and anything not said in the meeting is shown as a gap, not filled in.
        </div>
      </aside>
      </div>
    </div>`;
  }

  function viewImport() {
    if (!IS_FUTURISTIC) {
      return viewImportClassic();
    }
    return viewImportFuturistic();
  }

  let detectTimer;
  function detectMeta() {
    clearTimeout(detectTimer);
    detectTimer = setTimeout(() => {
      const srcs = allSources();
      if (!srcs.length) return;
      try {
        const m = CE.analyseMeeting(srcs, {});
        const map = { title: m.meta.title !== 'Meeting outcome' ? m.meta.title : '', meetingDate: m.signals.dateConfirmed ? m.meta.meetingDate : '', meetingType: m.meta.meetingType !== 'Meeting' ? m.meta.meetingType : '', organisation: m.meta.organisation || '', project: m.meta.project || '' };
        let changed = false;
        Object.entries(map).forEach(([k, v]) => {
          if (v && (!S.meta[k] || S.meta[k] === S.detected[k])) {
            if (S.meta[k] !== v) changed = true;
            S.meta[k] = v;
            S.detected[k] = v;
          }
        });
        if (changed) {
          const ae = document.activeElement;
          const id = ae && ae.id;
          const pos = ae && ae.selectionStart;
          render();
          if (id && $('#' + id)) {
            $('#' + id).focus();
            try { $('#' + id).setSelectionRange(pos, pos); } catch (e) { /* not a text field */ }
          }
        }
      } catch (e) { /* not enough content yet */ }
    }, 350);
  }

  function buildingNote() {
    return '<div class="cmo-building-note" role="status" aria-live="polite"><strong>Building your record. This can take 1 to 2 minutes.</strong> Please do not click Build again, refresh or close this page. Every extra click starts another run.</div>';
  }

  async function generate() {
    if (BUILDING) return;
    BUILDING = true;
    S.error = '';
    S.ignoredSpeakers = []; S.speakerIgnore = {}; S.speakerApplied = '';
    render();
    try {
      const meta = {};
      Object.entries(S.meta).forEach(([k, v]) => v && (meta[k] = v));
      const srcs = allSources();
      if (opts.draftMeetingRecord) {
        try {
          const res = await opts.draftMeetingRecord(srcs, meta);
          if (res && res.drafting_method === 'model' && res.record) {
            S.model = CE.buildModelFromRecord(res.record, srcs, meta);
            S.draftingMethod = 'model';
            S.draftingReason = null;
          } else if (res && res.model) {
            S.model = res.model;
            S.draftingMethod = res.draftingMethod || 'model';
            S.draftingReason = res.reason || null;
          } else {
            S.model = CE.analyseMeeting(normaliseSpeakerLabels(srcs), meta);
            S.draftingMethod = 'basic';
            S.draftingReason = res && res.reason ? res.reason : null;
          }
        } catch (err) {
          S.model = CE.analyseMeeting(normaliseSpeakerLabels(srcs), meta);
          S.draftingMethod = 'basic';
          S.draftingReason = 'model_api_unavailable';
        }
      } else {
        S.model = CE.analyseMeeting(normaliseSpeakerLabels(srcs), meta);
        S.draftingMethod = 'basic';
        S.draftingReason = null;
      }
      S.step = 2;
      S.section = 'bottom';
      setY(0);
    } catch (e) {
      S.error = e.message || 'Could not read the sources.';
    }
    BUILDING = false;
    render();
  }

  async function readFile(f) {
    if (opts.parseFile) {
      const p = await opts.parseFile(f);
      const t = (p.type || '').toLowerCase();
      return { name: p.name || f.name, kind: ['vtt', 'srt'].includes(t) || /transcript/i.test(f.name) ? 'transcript' : t === 'md' ? 'notes' : 'document', text: p.text || '' };
    }
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (['txt', 'md', 'vtt', 'srt', 'csv', 'json', 'log'].includes(ext) || f.type.startsWith('text/')) {
      let text = await f.text();
      if (ext === 'vtt' || ext === 'srt') text = text.replace(/<v\s+([^>]+)>/gi, '$1: ').replace(/<[^>]+>/g, '');
      return { name: f.name, kind: ['vtt', 'srt'].includes(ext) || /transcript/i.test(f.name) ? 'transcript' : ext === 'md' ? 'notes' : 'document', text };
    }
    if (ext === 'docx') {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js');
      const r = await window.mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() });
      return { name: f.name, kind: /transcript/i.test(f.name) ? 'transcript' : 'document', text: r.value };
    }
    if (ext === 'pdf') {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
      const lib = window.pdfjsLib;
      lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      const pdf = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
      let text = '';
      for (let p = 1; p <= pdf.numPages; p++) {
        const c = await (await pdf.getPage(p)).getTextContent();
        let last = null;
        c.items.forEach((it) => {
          if (last !== null && Math.abs(it.transform[5] - last) > 2) text += '\n';
          text += it.str;
          last = it.transform[5];
        });
        text += '\n\n';
      }
      return { name: f.name, kind: /transcript/i.test(f.name) ? 'transcript' : 'document', text };
    }
    throw new Error(`${f.name}: this file type is not supported. Use .txt, .md, .vtt, .srt, .docx or .pdf.`);
  }
  const loadScript = (src) =>
    new Promise((res, rej) => {
      if (document.querySelector(`script[src="${src}"]`)) return res();
      const s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = () => rej(new Error('Word and PDF import needs an internet connection. Paste the text instead.'));
      document.head.appendChild(s);
    });
  async function addFiles(files) {
    S.error = '';
    for (const f of files) {
      try {
        const s = await readFile(f);
        if (!s.text.trim()) throw new Error(`${f.name} has no readable text. If it is a scanned PDF, paste the text instead.`);
        S.sources.push(s);
      } catch (e) {
        S.error = e.message;
      }
    }
    render();
    detectMeta();
  }

  /* ======================================================= STEP 2: REVIEW */
  function needsAttention(kind, x) {
    if (kind === 'actions') return x.gaps.some((g) => g !== 'Definition of done not stated');
    if (kind === 'decisions') return x.status === 'conditional';
    if (kind === 'risks') return x.rating === 'high' || !x.mitigation;
    if (kind === 'open') return true;
    return false;
  }
  function viewReview() {
    const m = S.model;
    const groups = [
      ['decisions', 'Decisions', m.decisions],
      ['actions', 'Actions', m.actions],
      ['risks', 'Risks', m.risks],
      ['open', 'Open items', m.openItems],
    ];
    const all = groups.flatMap((g) => g[2]);
    const reviewed = all.filter((x) => x.review !== 'proposed').length;
    const attn = groups.reduce((a, [k, , xs]) => a + xs.filter((x) => x.review !== 'excluded' && needsAttention(k, x)).length, 0);
    const gate = m.gate;
    const navItem = (id, label, n, dot) => `<a href="#sec-${id}" data-sec="${id}" class="${S.section === id ? 'active' : ''}"><span>${label}</span><span class="cnt">${dot ? '<i class="dot" title="Needs attention"></i>' : ''}${n ?? ''}</span></a>`;
    return `<div class="wrap">
      <div class="page-head">
        <div><div class="eyebrow">Step 2 of 3</div><h1>${esc(m.meta.title)}</h1>
        <p>${esc([m.meta.meetingType, fmt(m.meta.meetingDate, true), m.meta.organisation].filter(Boolean).join(' · '))}. Concludo proposes, you decide: confirm, edit or exclude each item. The document only uses what you keep.</p></div>
        <div style="display:flex;gap:8px"><button class="btn" data-go="1">${ic('back')}<span>Sources</span></button><button class="btn primary" data-go="3"><span>Build the document</span>${ic('arrow')}</button></div>
      </div>
      <div class="review-grid">
        <aside class="side">
          <nav class="nav" aria-label="Sections">
            ${navItem('bottom', 'Bottom line')}
            ${groups.map(([k, l, xs]) => navItem(k, l, xs.filter((x) => x.review !== 'excluded').length, xs.some((x) => x.review !== 'excluded' && needsAttention(k, x)))).join('')}
            ${navItem('figures', 'Key figures', m.figures.length)}
            ${navItem('sources', 'Sources', m.sources.length)}
          </nav>
          <div class="progress"><div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:600"><span>Reviewed</span><span>${reviewed} of ${all.length}</span></div><div class="bar"><i style="width:${all.length ? (reviewed / all.length) * 100 : 0}%"></i></div><button class="btn sm" style="width:100%;margin-top:6px" data-act="confirm-all">${ic('check')}<span>Confirm all remaining</span></button></div>
        </aside>
        <div>
          ${S.draftingMethod === 'basic' && S.draftingReason === 'missing_meeting_date' && opts.canUseModelDrafting
            ? `<div class="warn">${ic('alert')}<span>Add the meeting date to use full drafting.</span></div>`
            : S.draftingMethod === 'basic' && S.draftingReason === 'limit_reached'
            ? `<div class="warn">${ic('alert')}<span>You have used this month's full drafts. Drafted with the basic method. Review each item carefully.</span></div>`
            : S.draftingMethod === 'basic' && S.draftingReason && S.draftingReason !== 'flag_off' && S.draftingReason !== 'missing_meeting_date'
            ? `<div class="warn">${ic('alert')}<span>Drafted with the basic method. Review each item carefully.</span></div>`
            : ''}
          ${m.warnings.map((w) => `<div class="warn">${ic('alert')}<span>${esc(w)}</span></div>`).join('')}
          <div class="toolbar"><div class="chipset"><button class="chip ${S.filter === 'all' ? 'on' : ''}" data-filter="all">All items</button><button class="chip ${S.filter === 'attn' ? 'on' : ''}" data-filter="attn">Needs attention (${attn})</button></div><span style="font-size:12.5px;color:var(--slate)">Edits update the record and the document straight away.</span></div>
          ${speakerCard(m)}
          <section class="section" id="sec-bottom"><header><div><h2>Bottom line</h2><p>Written from the items below. It updates as you review.</p></div></header><div class="answer">${esc(m.bottomLine)}</div></section>
          ${sectionDecisions(m)}${sectionActions(m)}${sectionRisks(m)}${sectionOpen(m)}
          <section class="section" id="sec-figures"><header><div><h2>Key figures</h2><p>Amounts, percentages and counts stated in the sources.</p></div></header>${m.figures.length ? `<div class="figs">${m.figures.map((f) => `<div class="fig"><b>${esc(f.value)}</b><p>${esc(f.context)}</p><p style="font-size:11.5px">${esc(CE.cite(f.evidence))}</p></div>`).join('')}</div>` : '<p class="note">No figures stated.</p>'}</section>
          <section class="section" id="sec-sources"><header><div><h2>Sources</h2><p>What this record was built from.</p></div></header><div class="sources" style="margin-top:0">${m.sources.map((s) => `<div class="src" style="grid-template-columns:34px 1fr auto"><div class="ic"><span class="id">${s.id}</span></div><div><div class="nm">${esc(s.name)}</div><div class="sub">${s.kind === 'document' ? 'Supporting document' : s.kind === 'notes' ? 'Notes' : 'Transcript'} · ${s.words.toLocaleString()} words${s.speakers ? ` · ${s.speakers} speakers` : ''}${s.firstTimestamp ? ` · ${s.firstTimestamp} to ${s.lastTimestamp}` : ''}</div></div></div>`).join('')}</div></section>
        </div>
        <aside class="side">
          <div class="card quality"><div class="card-h"><h2>Record quality</h2></div><div class="card-b">
            <div class="status ${gate.status === 'Ready to circulate' ? 'ready' : gate.status === 'Not ready' ? 'not' : ''}">${ic(gate.status === 'Ready to circulate' ? 'check' : 'alert')}${gate.status}</div>
            <ul class="checks">${gate.checks.map((c) => `<li><span class="ck ${c.pass ? 'y' : 'n'}">${ic(c.pass ? 'check' : 'x')}</span><span>${esc(c.label)}<small>${esc(c.detail)}</small></span></li>`).join('')}</ul>
            <div class="mini-stats"><div><b>${m.stats.decisions}</b><span>Decisions</span></div><div><b>${m.stats.actions}</b><span>Actions</span></div><div><b>${m.stats.openItems}</b><span>Open items</span></div><div><b>${m.stats.highRisks}</b><span>High risks</span></div></div>
          </div></div>
        </aside>
      </div>
    </div>`;
  }
  const evid = (e) => (e ? `<div class="quote">“${esc(e.quote)}”<span class="src-l">${esc(CE.cite(e))}</span></div>` : '');
  const decideBtns = (kind, x) => `<div class="decide"><button class="btn ${x.review === 'confirmed' ? 'on-c' : ''}" data-rev="${kind}:${x.id}:confirmed">${ic('check')}${x.review === 'confirmed' ? 'Confirmed' : 'Confirm'}</button><button class="btn ${x.review === 'excluded' ? 'on-x' : ''}" data-rev="${kind}:${x.id}:excluded">${x.review === 'excluded' ? 'Excluded' : 'Exclude'}</button></div>`;
  const show = (kind, x) => S.filter === 'all' || (x.review !== 'excluded' && needsAttention(kind, x));
  const cls = (x) => `item ${x.review}`;
  function sectionDecisions(m) {
    const xs = m.decisions.filter((x) => show('decisions', x));
    return `<section class="section" id="sec-decisions"><header><div><h2>Decisions</h2><p>What the meeting settled. Conditional decisions wait on an approval.</p></div></header><div class="items">${xs.length ? xs.map((d) => `<article class="${cls(d)}"><span class="id">${d.id}</span><div><div class="txt">${esc(d.statement)}</div>
      <div class="meta"><span class="tag ${d.status === 'conditional' ? 'gold' : ''}">${d.status === 'conditional' ? 'Conditional' : 'Agreed'}</span>${d.condition ? `<span class="tag line">${esc(d.condition)}</span>` : ''}${d.calledBy ? `<span class="tag line">Called by ${esc(d.calledBy)}</span>` : ''}<span class="tag line">${d.confidence === 'explicit' ? 'Stated as a decision' : 'Inferred, check wording'}</span></div>
      <div class="edit"><label style="flex:1">Decision wording<input data-edit="decisions:${d.id}:statement" value="${esc(d.statement)}" style="width:100%"></label></div>${evid(d.evidence[0])}</div>${decideBtns('decisions', d)}</article>`).join('') : '<p class="note">Nothing needs attention here.</p>'}</div></section>`;
  }
  function sectionActions(m) {
    const xs = m.actions.filter((x) => show('actions', x));
    const people = m.participants.map((p) => p.name);
    return `<section class="section" id="sec-actions"><header><div><h2>Actions</h2><p>Who does what, by when. Gaps are flagged, never filled in.</p></div></header><div class="items">${xs.length ? xs.map((a) => `<article class="${cls(a)}"><span class="id">${a.id}</span><div><div class="txt">${esc(a.task)}</div>
      <div class="meta">${a.gaps.filter((g) => g !== 'Definition of done not stated').map((g) => `<span class="tag high">${ic('alert')}${esc(g)}</span>`).join('') || '<span class="tag ok">' + ic('check') + 'Owned and dated</span>'}${a.dueText ? `<span class="tag line">Said: “${esc(a.dueText)}”</span>` : ''}<span class="tag line">${a.horizon === 'now' ? 'This week' : a.horizon === 'next' ? 'Within 30 days' : a.horizon === 'later' ? 'Later' : 'Undated'}</span></div>
      <div class="edit"><label style="flex:1;min-width:220px">Task<input data-edit="actions:${a.id}:task" value="${esc(a.task)}" style="width:100%"></label>
      <label>Owner<select data-edit="actions:${a.id}:owner" class="${a.owner ? '' : 'miss'}"><option value="">Not named</option>${people.map((p) => `<option ${p === a.owner ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      <label>Due<input type="date" data-edit="actions:${a.id}:due" value="${a.due || ''}" class="${a.due ? '' : 'miss'}"></label>${a.due ? '' : `<label>Why no date<select data-edit="actions:${a.id}:dueStatus" class="${a.dueStatus ? '' : 'miss'}"><option value="">No reason recorded</option>${CE.DUE_STATUS_OPTIONS.map((o) => `<option ${o === a.dueStatus ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`}</div>${evid(a.evidence[0])}</div>${decideBtns('actions', a)}</article>`).join('') : '<p class="note">Nothing needs attention here.</p>'}</div></section>`;
  }
  function sectionRisks(m) {
    const xs = m.risks.filter((x) => show('risks', x));
    return `<section class="section" id="sec-risks"><header><div><h2>Risks</h2><p>Ratings are indicative, read from the wording used. Adjust them if you know better.</p></div></header><div class="items">${xs.length ? xs.map((r) => `<article class="${cls(r)}"><span class="id">${r.id}</span><div><div class="txt">${esc(CE.riskHeadline(r.risk))}</div>
      <div class="meta"><span class="tag ${r.rating}">${ratingLabel(r.rating).replace(/^./, (c) => c.toUpperCase())} · L${r.likelihood} × C${r.consequence}</span>${r.mitigation ? `<span class="tag line">Response: ${esc(r.mitigation)}</span>` : '<span class="tag high">' + ic('alert') + 'No response on record</span>'}${r.raisedBy ? `<span class="tag line">Raised by ${esc(r.raisedBy)}</span>` : ''}</div>
      <div class="edit"><label>Likelihood<select data-edit="risks:${r.id}:likelihood">${[1, 2, 3, 4, 5].map((n) => `<option ${n === r.likelihood ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Consequence<select data-edit="risks:${r.id}:consequence">${[1, 2, 3, 4, 5].map((n) => `<option ${n === r.consequence ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>${evid(r.evidence[0])}</div>${decideBtns('risks', r)}</article>`).join('') : '<p class="note">Nothing needs attention here.</p>'}</div></section>`;
  }
  function sectionOpen(m) {
    const xs = m.openItems.filter((x) => show('open', x));
    return `<section class="section" id="sec-open"><header><div><h2>Open items</h2><p>Approvals pending, items parked and questions left unresolved.</p></div></header><div class="items">${xs.length ? xs.map((o) => `<article class="${cls(o)}"><span class="id">${o.id}</span><div><div class="txt">${esc(o.question)}</div><div class="meta"><span class="tag ${o.kind === 'approval' ? 'gold' : ''}">${o.kind === 'approval' ? 'Approval needed' : o.kind === 'deferred' ? 'Parked' : 'Unresolved'}</span>${o.raisedBy ? `<span class="tag line">Raised by ${esc(o.raisedBy)}</span>` : ''}</div>${evid(o.evidence[0])}</div>${decideBtns('open', o)}</article>`).join('') : '<p class="note">Nothing open.</p>'}</div></section>`;
  }
  let io;
  function observeSections() {
    if (io) io.disconnect();
    io = new IntersectionObserver((ents) => {
      ents.forEach((e) => {
        if (e.isIntersecting) {
          const id = e.target.id.replace('sec-', '');
          if (S.section !== id) {
            S.section = id;
            root.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.sec === id));
          }
        }
      });
    }, { rootMargin: '-90px 0px -70% 0px' });
    root.querySelectorAll('.section').forEach((s) => io.observe(s));
  }
  const listFor = (kind) => ({ decisions: S.model.decisions, actions: S.model.actions, risks: S.model.risks, open: S.model.openItems }[kind]);
  function rerenderKeepScroll() {
    const y = getY();
    render();
    setY(y);
  }

  /* ======================================================= STEP 3: DOCUMENT */
  // Client deck is hidden from the selector until explicit written release ("release the deck").
  // The follow-up email is not a document template: it sits apart and is never part of the report or its PDF.
  const TEMPLATES = [
    ['full', 'Full report', 'Every document in one PDF', 'stack'],
    ['board', 'Board briefing', 'Full record for directors and leadership', 'board'],
    ['exec', 'Executive summary', 'One page: the answer, decisions, next steps', 'one'],
    ['actions', 'Action plan', 'Five-field schedule, timeline and gaps', 'list'],
    ['decisions', 'Decision pack', 'Each decision with its evidence and links', 'gavel'],
    ...(SHOW_TIMELINE ? [['timeline', 'Action timeline', 'The road ahead, week by week, and what needs attention', 'timeline']] : []),
  ];
  const EMAIL_TEMPLATE = ['email', 'Follow-up email', 'Copy and paste into your mail app', 'mail'];
  const tplButton = ([k, n, d, i]) => {
    const locked = (k === 'deck' && !CAN_EXPORT_DECK) || (k === 'email' && !CAN_DRAFT_EMAIL);
    return `<button class="tpl ${S.template === k ? 'on' : ''} ${locked ? 'locked' : ''}" data-tpl="${k}"><span class="ti">${ic(i)}</span><span><b>${n}${locked ? ' <span style="font-size:10px;color:var(--gold-deep);font-weight:600">PRO</span>' : ''}</b><span>${d}</span></span></button>`;
  };
  function docActions() {
    if (S.template === 'deck') return CAN_EXPORT_DECK ? `<span id="deck-acts-slot"></span>` : '';
    if (S.template === 'email') return CAN_DRAFT_EMAIL ? `<button class="btn sm" data-act="copy-email-subject">${ic('copy')}<span>Copy subject</span></button><button class="btn sm" data-act="dl-email-txt">${ic('download')}<span>Download .txt</span></button><button class="btn sm navy" data-act="copy-email-body">${ic('copy')}<span>Copy email body</span></button>` : '';
    if (!CAN_FILE) return `<span style="font-size:12px;color:var(--slate)">PDF export runs in the Workspace</span><button class="btn sm navy" data-act="copy-md">${ic('copy')}<span>Copy as text</span></button>`;
    const tl = (S.template === 'full' || S.template === 'timeline') && SHOW_TIMELINE ? `<button class="btn sm" data-act="dl-timeline-pptx" hidden>${ic('download')}<span>Timeline .pptx</span></button>` : '';
    return `<button class="btn sm" data-act="copy-md">${ic('copy')}<span>Copy as text</span></button><button class="btn sm" data-act="dl-md">${ic('download')}<span>Markdown</span></button>${tl}<button class="btn sm navy" data-act="print">${ic('print')}<span>${S.template === 'full' ? 'Save full report as PDF' : 'Print or save PDF'}</span></button>`;
  }
  function viewDocument() {
    const t = [...TEMPLATES, EMAIL_TEMPLATE].find((x) => x[0] === S.template) || TEMPLATES[0];
    return `<div class="doc-shell">
      <aside class="doc-side">
        <h3>Documents</h3>
        <div class="tpls">${TEMPLATES.map(tplButton).join('')}</div>
        <h3 style="margin-top:16px">Sent separately</h3>
        <div class="tpls">${tplButton(EMAIL_TEMPLATE)}</div>
        <p class="note" style="margin:8px 0 0">The follow-up email is never part of the report or its PDF.</p>
        <h3>On this document</h3>
        <ul class="outline" id="outline"></ul>
        <div class="note cmo-hide-viewer" style="margin-top:18px">Built from ${plural(S.model.stats.decisions, 'decision')}, ${plural(S.model.stats.actions, 'action')}, ${plural(S.model.stats.risks, 'risk')} and ${plural(S.model.stats.openItems, 'open item')} you kept. <a href="#" data-go="2">Back to review</a></div>
      </aside>
      <section class="doc-main">
        <div class="doc-bar"><div class="t">${t[1]}<span id="pgcount"></span></div><div class="acts">
          ${S.template !== 'email' ? `<label class="preview-size">Preview<select data-preview-size aria-label="Document preview size"><option value="fit" ${previewMode === 'fit' ? 'selected' : ''}>Fit width</option><option value="actual" ${previewMode === 'actual' ? 'selected' : ''}>Actual size (100%)</option></select></label>` : ''}
          ${docActions()}
        </div></div>
        <div class="pages" id="pages"></div>
      </section>
    </div>`;
  }

  /* --------------------------------------- shared document pieces */
  const keep = (x) => x.review !== 'excluded';
  function docData() {
    const m = S.model;
    return { m, D: m.decisions.filter(keep), Ac: m.actions.filter(keep), R: m.risks.filter(keep), Q: m.openItems.filter(keep) };
  }
  function consentHtml(m) {
    const c = m && m.consent;
    if (!c || !c.asked_by) return '<div class="d-lead">Recording consent</div><p class="d-intro">No recording consent request was found in this source.</p>';
    const note = c.note ? ` ${esc(String(c.note).replace(/\.+\s*$/, ''))}.` : '';
    const quote = c.source_quote ? `<span class="cite">“${esc(c.source_quote)}”</span>` : '';
    return `<div class="d-lead">Recording consent</div><div class="people"><div><b>Asked by ${esc(c.asked_by)}</b><span>${c.answered_by ? `Answered by ${esc(c.answered_by)}.` : 'No answer recorded.'}${note}</span>${quote}</div></div>`;
  }
  const citeShort = (e) => (e ? `${e.sourceId} · line ${e.line}${e.timestamp ? ` · ${e.timestamp}` : ''}${e.speaker ? ` · ${e.speaker}` : ''}` : '');
  function coverHtml(kind) {
    const m = S.model;
    const draft = m.gate.status !== 'Ready to circulate' || [...m.decisions, ...m.actions, ...m.risks, ...m.openItems].some((x) => x.review === 'proposed');
    return `<div class="cover"><img class="lg" src="${A.lockupRev}" alt="Concludo"><div class="stamp">${draft ? 'Draft for review' : 'Reviewed record'}</div>
      <div class="kick">${esc(kind)}</div><h1>${esc(m.meta.title)}</h1><div class="sub">${esc([m.meta.organisation, m.meta.meetingType, fmt(m.meta.meetingDate)].filter(Boolean).join('  ·  '))}</div></div>
      <div class="meta-strip">
        <div><span>Date</span><b>${esc(fmt(m.meta.meetingDate))}</b><small>${esc(new Date(m.meta.meetingDate + 'T00:00:00Z').toLocaleDateString('en-AU', { weekday: 'long', timeZone: 'UTC' }))}${m.signals.dateConfirmed ? '' : ', assumed'}</small></div>
        <div><span>Chair</span><b>${esc(m.meta.chair || 'Not recorded')}</b><small>${esc((m.participants.find((p) => p.name === m.meta.chair) || {}).role || '')}</small></div>
        <div><span>Attendance</span><b>${m.participants.filter((p) => p.present).length} present</b><small>${plural(m.participants.filter((p) => !p.present).length, 'apology', 'apologies')}</small></div>
        <div><span>Sources</span><b>${plural(m.sources.length, 'source')}</b><small>${esc(m.meta.duration || m.sources.map((s) => s.id).join(', '))}</small></div>
      </div>`;
  }
  const H = (no, title, intro, id) => `<div class="d-h" data-anchor="${id}" data-label="${esc(title)}"><span class="no">${no}</span><h2>${esc(title)}</h2></div>${intro ? `<p class="d-intro">${esc(intro)}</p>` : ''}`;
  const pillDue = (a) => (a.due ? `${short(a.due)}${a.dueApprox ? ' (approx.)' : ''}` : `<span class="miss">${a.dueStatus ? esc(a.dueStatus) : 'Not stated'}</span>`);
  const owner = (a) => (a.owner ? esc(a.owner) : '<span class="miss">Not named</span>');
  const horizonLabel = { now: 'This week', next: '30 days', later: 'Later', undated: 'Undated' };

  function kpis({ D, Ac, R, Q }) {
    const cond = D.filter((d) => d.status === 'conditional').length;
    const owned = Ac.filter((a) => a.owner).length;
    const dated = Ac.filter((a) => a.due).length;
    const high = R.filter((r) => r.rating === 'high').length;
    const appr = Q.filter((q) => q.kind === 'approval').length;
    return `<div class="kpis">
      <div class="kpi"><b>${D.length}</b><span>Decisions</span><small>${cond ? `${cond} conditional` : 'All agreed'}</small></div>
      <div class="kpi"><b>${Ac.length}</b><span>Actions</span><small>${owned} owned, ${dated} dated</small></div>
      <div class="kpi g"><b>${Q.length}</b><span>Open items</span><small>${appr ? `${appr} need approval` : 'None need approval'}</small></div>
      <div class="kpi ${high ? 'r' : ''}"><b>${R.length}</b><span>Risks raised</span><small>${high} rated high</small></div></div>`;
  }
  function askBox() {
    const recs = S.model.recommendations.filter((r) => r.priority !== 'Medium').slice(0, 5);
    if (!recs.length) return '';
    return `<div class="ask"><h3>${ic('shield')}What this record asks of you</h3><ol>${recs.map((r) => `<li><b>${esc(r.title)}</b><br><small>${esc(r.why)}</small></li>`).join('')}</ol></div>`;
  }
  function gateRow() {
    const g = S.model.gate;
    return `<div class="status-row"><div class="gate"><span>Record status</span><b>${esc(g.status)}</b><small>${g.checks.filter((c) => c.pass).length} of ${g.checks.length} quality checks met</small></div>
      <div class="gchecks">${g.checks.map((c) => `<div><i class="${c.pass ? 'y' : 'n'}">${c.pass ? '✓' : '!'}</i><span>${esc(c.label)}<small>${esc(c.detail)}</small></span></div>`).join('')}</div></div>`;
  }
  function timeline(Ac) {
    const m = S.model;
    const dated = Ac.filter((a) => a.due).sort((a, b) => a.due.localeCompare(b.due));
    const start = m.meta.meetingDate;
    const dayN = (iso) => Math.round((Date.parse(iso) - Date.parse(start)) / 86400000);
    const span = Math.max(14, ...dated.map((a) => dayN(a.due) + 3));
    const x = (d) => `${Math.min(100, Math.max(0, (d / span) * 100))}%`;
    const bands = [[0, 7, 'This week', '#EAEFF6'], [7, Math.min(30, span), '30 days', '#F4F6FA'], ...(span > 30 ? [[30, span, 'Later', '#FBFCFE']] : [])];
    const byDay = {};
    dated.forEach((a) => (byDay[a.due] = (byDay[a.due] || []).concat(a)));
    const pins = Object.entries(byDay).map(([iso, list]) => list.map((a, k) => `<div class="tl-pin ${a.owner ? '' : 'gap'}" style="left:${x(dayN(iso))};bottom:${6.6 + 4.6 * k}mm"><b>${a.id}</b></div>`).join('')).join('');
    const ticks = [];
    const step = span <= 21 ? 7 : 14;
    for (let d = 0; d <= span; d += step) ticks.push(`<span class="tl-tick" style="left:${x(d)}">${short(new Date(Date.parse(start) + d * 86400000).toISOString().slice(0, 10))}</span>`);
    const und = Ac.filter((a) => !a.due);
    return `<div class="tl"><div class="tl-track">${bands.map(([a, b, l, c]) => `<div class="tl-band" style="left:${x(a)};width:calc(${x(b)} - ${x(a)});background:${c}"><span>${l}</span></div>`).join('')}<div class="tl-axis"></div><div class="tl-meet" style="left:0" title="Meeting"></div>${pins}${ticks.join('')}</div>
      <div class="tl-key"><span><b>●</b> Meeting, ${short(start)}</span><span>Pins show action IDs on their due date. Red pins have no owner.</span>${und.length ? `<span><b>Undated:</b> ${und.map((a) => a.id).join(', ')}</span>` : ''}</div></div>`;
  }
  function heatmap(R) {
    const tint = (l, c) => {
      const s = l * c;
      return s >= 15 ? '#F3D2CE' : s >= 9 ? '#F8E7B9' : '#DCEEE5';
    };
    let cells = '';
    for (let l = 5; l >= 1; l--) {
      cells += `<div class="ax">${l}</div>`;
      for (let c = 1; c <= 5; c++) cells += `<div class="c" style="background:${tint(l, c)}">${R.filter((r) => r.likelihood === l && r.consequence === c).map((r) => `<b>${r.id}</b>`).join('')}</div>`;
    }
    cells += '<div></div>' + [1, 2, 3, 4, 5].map((c) => `<div class="ax">${c}</div>`).join('');
    return `<div><div class="hm">${cells}</div><div class="hm-l"><span>↑ Likelihood</span><span>Consequence →</span></div><div class="hm-note">Indicative ratings, read from the wording used in the meeting and adjusted in review.</div></div>`;
  }
  function evidenceTable({ D, Ac, R, Q }) {
    const rows = [...D, ...Ac, ...R, ...Q].map((x) => {
      const e = x.evidence[0];
      return `<tr><td class="idc">${x.id}</td><td>“${esc(e.quote)}”</td><td class="muted" style="white-space:nowrap">${esc(e.sourceId)} · L${e.line}${e.timestamp ? `<br>${e.timestamp}` : ''}</td><td class="muted">${esc(e.speaker || '')}</td></tr>`;
    });
    return { type: 'table', pre: '', head: '<tr><th style="width:10mm">Ref</th><th>Quote</th><th style="width:20mm">Source</th><th style="width:26mm">Speaker</th></tr>', rows };
  }
  const allItems = () => [...(S.model.decisions || []), ...(S.model.actions || []), ...(S.model.risks || []), ...(S.model.openItems || [])];
  const pending = () => allItems().filter((x) => x.review === 'proposed').length;
  const confirmed = () => allItems().filter((x) => x.review === 'confirmed').length;
  const reviewLine = () => {
    const p = pending();
    const c = confirmed();
    const total = allItems().length;
    if (p > 0) return `Draft: ${plural(p, 'item has', 'items have')} not yet been confirmed by a person.`;
    if (total > 0 && c > 0) return 'All items are marked as reviewed. This record stays a draft until it is approved for circulation.';
    return 'Draft record for review. Outcomes have not been confirmed by a person.';
  };
  const fine = () => `<div class="fineprint">Prepared with Concludo from the sources listed in this record. Items were extracted from those sources. ${reviewLine()} Nothing in this record is added from outside the sources; where the meeting did not state an owner, a date or a response, the record says so. Risk ratings and meeting measures are indicative and meeting level only: Concludo does not score individuals.${/fictional/i.test(S.model.meta.organisation || '') ? ' This record uses a fictional sample meeting.' : ''}</div>`;

  /* --------------------------------------- templates -> blocks */
  function tplBoard() {
    const d = docData();
    const { m, D, Ac, R, Q } = d;
    const b = [];
    b.push({ html: `<div class="bl" data-anchor="summary" data-label="Bottom line"><span class="lab">The bottom line</span>${esc(m.bottomLine)}</div>` });
    b.push({ html: kpis(d) });
    b.push({ html: askBox() });
    b.push({ html: gateRow() });
    b.push({ type: 'table', pre: H(1, 'Decisions', 'What the meeting settled, in the words used. Conditional decisions are not final until the approval shown is given.', 'decisions'), label: 'Decisions', head: '<tr><th style="width:10mm">ID</th><th>Decision and evidence</th><th style="width:24mm">Status</th><th style="width:27mm">Called by</th></tr>', rows: D.map((x) => `<tr><td class="idc">${x.id}</td><td><span class="main">${esc(x.statement)}</span><span class="q">“${esc(x.evidence[0].quote)}”</span><span class="cite">${esc(citeShort(x.evidence[0]))}</span></td><td><span class="pill ${x.status === 'conditional' ? 'cd' : 'ag'}">${x.status === 'conditional' ? 'Conditional' : 'Agreed'}</span>${x.condition ? `<span class="q" style="font-style:normal">${esc(x.condition)}</span>` : ''}</td><td>${esc(x.calledBy || '')}</td></tr>`), empty: 'No decisions were recorded.' });
    b.push({ html: H(2, 'Action plan', `${plural(Ac.length, 'action')} agreed: ${Ac.filter((a) => a.horizon === 'now').length} due this week, ${Ac.filter((a) => a.horizon === 'next').length} within 30 days, ${Ac.filter((a) => a.horizon === 'later').length} later and ${Ac.filter((a) => a.horizon === 'undated').length} without a date.`, 'actions') + timeline(Ac), keepNext: true });
    b.push({ type: 'table', label: 'Action plan', pre: '', head: '<tr><th style="width:10mm">ID</th><th>Action</th><th style="width:27mm">Owner</th><th style="width:22mm">Due</th><th style="width:30mm">Gaps</th></tr>', rows: Ac.map((a) => { const g = a.gaps.filter((x) => x !== 'Definition of done not stated'); return `<tr><td class="idc">${a.id}</td><td><span class="main">${esc(a.task)}</span><span class="cite">${esc(citeShort(a.evidence[0]))}</span></td><td>${owner(a)}</td><td>${pillDue(a)}</td><td><div class="gaps">${g.length ? g.map((x) => `<em>${esc(x)}</em>`).join('') : '<em class="okk">None</em>'}</div></td></tr>`; }), empty: 'No actions were recorded.' });
    const high = R.filter((r) => r.rating === 'high').length;
    const med = R.filter((r) => r.rating === 'medium').length;
    b.push({ html: H(3, 'Risks', 'Exposures raised in the meeting, with the response on record. Ratings are indicative.', 'risks') + `<div class="risk-wrap">${heatmap(R)}<div class="risk-sum"><div><b>${high}</b>rated high</div><div><b>${med}</b>rated medium</div><div><b>${R.filter((r) => !r.mitigation).length}</b>without a response on record</div><div><b>${R.filter((r) => r.mitigation && /owner not named/.test(r.mitigation)).length}</b>with a response that has no owner</div></div></div>`, keepNext: true });
    b.push({ type: 'table', label: 'Risks', pre: '', head: '<tr><th style="width:10mm">ID</th><th>Risk</th><th style="width:22mm">Rating</th><th style="width:52mm">Response on record</th></tr>', rows: R.map((r) => `<tr><td class="idc">${r.id}</td><td><span class="main">${esc(CE.riskHeadline(r.risk))}</span><span class="cite">${r.evidence[0].speaker ? 'Raised by ' : 'From '}${esc(citeShort(r.evidence[0]))}</span></td><td><span class="pill ${r.rating}">${ratingLabel(r.rating)}</span><span class="cite">L${r.likelihood} × C${r.consequence}</span></td><td>${r.mitigation ? esc(r.mitigation) : '<span class="miss">None stated</span>'}</td></tr>`), empty: 'No risks were raised.' });
    b.push({ type: 'table', label: 'Open items', pre: H(4, 'Open items and approvals', 'What the meeting did not settle. These seed the next agenda.', 'open'), head: '<tr><th style="width:10mm">ID</th><th>Item</th><th style="width:28mm">Type</th><th style="width:27mm">Raised by</th></tr>', rows: Q.map((q) => `<tr><td class="idc">${q.id}</td><td><span class="main">${esc(q.question)}</span><span class="cite">${esc(citeShort(q.evidence[0]))}</span></td><td><span class="pill ${q.kind === 'approval' ? 'cd' : 'ag'}">${q.kind === 'approval' ? 'Approval' : q.kind === 'deferred' ? 'Parked' : 'Unresolved'}</span></td><td>${esc(q.raisedBy || '')}</td></tr>`), empty: 'Nothing was left open.' });
    // A figure the speaker corrected in the meeting is settled, not a doubt: leave corrections out.
    const stvItems = (m.statements_to_verify || []).filter((x) => !/\b(?:replacing|replaces|correcting|corrected|correction|instead of the earlier)\b/i.test(x.statement || ''));
    if (stvItems.length) b.push({ type: 'table', label: 'Statements to verify', pre: H('4a', 'Statements to verify', 'Claims or figures in the meeting that were not backed by a source. Check them before relying on them.', 'verify'), head: '<tr><th style="width:10mm">ID</th><th>Statement</th><th style="width:34mm">Said by</th></tr>', rows: stvItems.map((x, i) => `<tr><td class="idc">V${String(i + 1).padStart(2, '0')}</td><td><span class="main">${esc(x.statement)}</span>${x.why_check ? `<span class="cite">${esc(x.why_check)}</span>` : ''}</td><td>${esc(x.said_by || 'Not recorded')}</td></tr>`), empty: '' });
    const recs = m.recommendations;
    b.push({ html: H(5, 'Recommended next steps', 'Derived only from gaps in this record: missing owners, dates, approvals and responses. Concludo proposes; the meeting owner decides.', 'recs'), keepNext: true });
    for (let i = 0; i < recs.length; i += 3) b.push({ html: `<div class="recs">${recs.slice(i, i + 3).map((r) => `<div class="rec"><span class="p ${r.priority}">${r.priority}</span><div><b>${esc(r.title)}</b><small>${esc(r.why)}</small></div></div>`).join('')}</div>` });
    if (!recs.length) b.push({ html: '<p class="d-intro">No gaps found. The record is complete.</p>' });
    b.push({ html: H(6, 'Record quality', 'How well the meeting produced a usable record. Meeting level only: no individual is scored.', 'quality') + `<div class="two"><div><div class="d-lead">Measured from the record</div><div class="hl">${m.health.dimensions.map((h) => `<div class="hl-row"><span>${esc(h.name)}</span><span class="trk"><i style="width:${h.score ?? 0}%"></i></span><span class="v">${h.score === null ? 'n/a' : h.score}</span><small>${esc(h.basis)}</small></div>`).join('')}</div><p class="hm-note">Not scored from a transcript alone: ${esc(m.health.notScored.join(', ').toLowerCase())}.</p></div>
      <div><div class="d-lead">Attendance</div><div class="people">${m.participants.map((p) => `<div><b>${esc(p.name)}</b><span>${esc(p.role || '')}${p.present ? '' : ', apology'}</span></div>`).join('')}</div>${consentHtml(m)}<div class="d-lead">Sources</div><div class="people">${m.sources.map((s) => `<div><b>${s.id} · ${esc(s.name)}</b><span>${s.words.toLocaleString()} words</span></div>`).join('')}</div></div></div>` });
    const ev = evidenceTable(d);
    ev.label = 'Evidence appendix';
    ev.pre = H('A', 'Evidence appendix', 'Every item above, traced to the line it came from.', 'evidence');
    ev.pageBreak = true;
    b.push(ev);
    b.push({ html: fine() });
    return { kind: 'Board briefing · Meeting outcome record', blocks: b };
  }

  function tplExec(fit = 0) {
    const cap = [{ d: 5, n: 4, r: 3, u: 5, len: 95 }, { d: 4, n: 3, r: 3, u: 4, len: 85 }, { d: 4, n: 3, r: 2, u: 3, len: 75 }, { d: 3, n: 3, r: 2, u: 3, len: 65 }][Math.min(fit, 3)];
    const more = (shown, total) => (total > shown ? `<div class="cmo-more">+${total - shown} more in the Board briefing</div>` : '');
    const d = docData();
    const { m, D, Ac, R, Q } = d;
    const next = Ac.filter((a) => a.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, cap.n);
    const allNext = Ac.filter((a) => a.due).length;
    const unsettled = [...Q.map((q) => `${q.id}: ${q.question}`), ...Ac.filter((a) => !a.owner).map((a) => `${a.id} has no owner: ${a.task}`)];
    const b = [
      { html: `<div class="bl" data-anchor="summary" data-label="The answer"><span class="lab">The answer</span>${esc(m.bottomLine)}</div>` },
      { html: kpis(d) },
      { html: `<div class="cols"><div><div class="d-lead" data-anchor="decisions" data-label="Key decisions">Key decisions</div><div class="list">${D.slice(0, cap.d).map((x) => `<div><span class="idc">${x.id}</span><span><b>${esc(shortTxt(x.statement.replace(/,?\s*subject to.*$/i, ''), cap.len - 10))}</b><small>${x.status === 'conditional' ? `Conditional: ${esc(x.condition)}` : `Agreed · ${esc(x.calledBy || '')}`}</small></span></div>`).join('') || '<div><span></span><span>None recorded.</span></div>'}</div>${more(Math.min(cap.d, D.length), D.length)}</div>
        <div><div class="d-lead" data-anchor="next" data-label="Next steps">Next steps</div><div class="list">${next.map((a) => `<div><span class="idc">${a.id}</span><span><b>${esc(a.task)}</b><small>${a.owner ? esc(a.owner) : '<span style="color:var(--sig-high)">No owner</span>'} · ${esc(short(a.due))}${a.dueApprox ? ' (approx.)' : ''}</small></span></div>`).join('') || '<div><span></span><span>No dated actions.</span></div>'}</div>${more(next.length, allNext)}</div></div>` },
      { html: `<div class="cols"><div><div class="d-lead" data-anchor="risks" data-label="Critical risks">Critical risks</div><div class="list">${R.slice(0, cap.r).map((r) => `<div><span class="idc">${r.id}</span><span><b>${esc(shortTxt(r.risk.split(/(?<=\.)\s+/).reduce((a, b) => (b.length > a.length ? b : a)), cap.len))}</b><small><span class="pill ${r.rating}">${ratingLabel(r.rating)}</span> &nbsp;${r.mitigation ? 'Response: ' + esc(shortTxt(r.mitigation, 60)) : '<span style="color:var(--sig-high)">No response on record</span>'}</small></span></div>`).join('') || '<div><span></span><span>None raised.</span></div>'}</div>${more(Math.min(cap.r, R.length), R.length)}</div>
        <div>${unsettled.length ? `<div class="unsettled" data-anchor="unsettled" data-label="What was not settled" style="margin-top:4mm"><h3>What was not settled</h3><ul>${unsettled.slice(0, cap.u).map((u) => `<li>${esc(shortTxt(u, cap.len))}</li>`).join('')}</ul>${more(Math.min(cap.u, unsettled.length), unsettled.length)}</div>` : ''}</div></div>` },
      { html: `<div class="fineprint">Prepared with Concludo from ${plural(m.sources.length, 'source')}. ${reviewLine()} Nothing is added from outside the sources. The full record, with evidence for every item, is in the Board briefing.${/fictional/i.test(m.meta.organisation || '') ? ' Fictional sample meeting.' : ''}</div>` },
    ];
    return { kind: 'Executive summary · One page', blocks: b, compact: true, fitLevels: 4 };
  }

  function tplActions() {
    const d = docData();
    const { m, Ac, R } = d;
    const b = [
      { html: `<div class="bl" data-anchor="summary" data-label="Delivery brief"><span class="lab">Delivery brief</span>${plural(Ac.length, 'action')} came out of this meeting. ${Ac.filter((a) => a.horizon === 'now').length} are due this week and ${Ac.filter((a) => a.horizon === 'next').length} within 30 days. ${Ac.filter((a) => !a.owner).length ? `${plural(Ac.filter((a) => !a.owner).length, 'action has', 'actions have')} no owner. ` : ''}${Ac.filter((a) => !a.due).length ? `${plural(Ac.filter((a) => !a.due).length, 'action has', 'actions have')} no date.` : 'Every action is dated.'}</div>` },
      { html: H(1, 'Timeline', '', 'timeline') + timeline(Ac), keepNext: false },
      { type: 'table', label: 'Action schedule', pre: H(2, 'Five-field action schedule', 'Task, owner, due date, definition of done and source. Blank fields were not stated in the meeting.', 'schedule'), head: '<tr><th style="width:10mm">ID</th><th>Task</th><th style="width:26mm">Owner</th><th style="width:21mm">Due</th><th style="width:40mm">Definition of done</th></tr>', rows: Ac.map((a) => `<tr><td class="idc">${a.id}<br><span class="pill ${a.horizon}" style="margin-top:1mm">${horizonLabel[a.horizon]}</span></td><td><span class="main">${esc(a.task)}</span><span class="q">“${esc(a.evidence[0].quote)}”</span><span class="cite">${esc(citeShort(a.evidence[0]))}</span></td><td>${owner(a)}</td><td>${pillDue(a)}${a.dueText ? `<span class="cite">Said: ${esc(a.dueText)}</span>` : ''}</td><td>${a.doneDefinition ? esc(a.doneDefinition) : '<span class="muted">Not stated. Agree with the owner.</span>'}</td></tr>`) },
      { type: 'table', pre: H(3, 'Gaps to close', 'Owner and date gaps first. Each one is a reason an action could stall.', 'gaps'), head: '<tr><th style="width:10mm">ID</th><th>Gap</th><th>Action</th></tr>', rows: Ac.flatMap((a) => a.gaps.filter((g) => g !== 'Definition of done not stated').map((g) => `<tr><td class="idc">${a.id}</td><td class="miss">${esc(g)}</td><td>${esc(a.task)}</td></tr>`)), empty: 'No owner or date gaps.' },
      { type: 'table', pre: H(4, 'Actions that answer a risk', 'Where an action was agreed in response to a risk raised in the meeting.', 'linked'), head: '<tr><th style="width:10mm">Risk</th><th>Risk raised</th><th style="width:62mm">Response</th></tr>', rows: R.filter((r) => r.mitigation).map((r) => `<tr><td class="idc">${r.id}</td><td>${esc(CE.riskHeadline(r.risk))}<span class="cite"><span class="pill ${r.rating}">${ratingLabel(r.rating)}</span></span></td><td>${esc(r.mitigation)}</td></tr>`), empty: 'No risk responses recorded.' },
      { html: fine() },
    ];
    void m;
    return { kind: 'Action plan · Now, next, later', blocks: b };
  }

  function tplDecisions() {
    const d = docData();
    const { m, D, Ac, Q } = d;
    const turnBefore = (e) => {
      const src = S.model.sources.find((s) => s.id === e.sourceId);
      return src;
    };
    void turnBefore;
    const b = [{ html: `<div class="bl" data-anchor="summary" data-label="Summary"><span class="lab">Decision summary</span>${plural(D.length, 'decision was', 'decisions were')} recorded at this meeting. ${D.filter((x) => x.status === 'conditional').length ? `${D.filter((x) => x.status === 'conditional').length} ${D.filter((x) => x.status === 'conditional').length === 1 ? 'is' : 'are'} conditional and not final until the approval shown is given.` : 'All are agreed without conditions.'} Rationale and alternatives are shown only where the meeting stated them.</div>` }];
    D.forEach((x, i) => {
      const e = x.evidence[0];
      const toks = (t) => new Set((t.toLowerCase().match(/[a-z0-9$]+/g) || []).map((w) => w.replace(/'s$/, '')).filter((w) => w.length > 3 && !['that', 'this', 'with', 'from', 'until', 'subject', 'before', 'after', 'will', 'have'].includes(w)));
      const dt = toks(x.statement);
      const related = Ac.filter((a) => a.evidence.some((ae) => ae.sourceId === e.sourceId && ae.line > e.line && ae.line - e.line <= 4) && [...toks(a.task)].some((w) => dt.has(w)));
      const approvals = Q.filter((q) => q.kind === 'approval' && q.evidence.some((qe) => qe.line === e.line && qe.sourceId === e.sourceId));
      b.push({ html: `<div class="dcard" ${i === 0 ? 'data-anchor="register" data-label="Decision register"' : ''}><div class="dh"><b>${x.id}</b><span class="pill ${x.status === 'conditional' ? 'cd' : 'ag'}">${x.status === 'conditional' ? 'Conditional' : 'Agreed'}</span></div><div class="db"><div class="st">${esc(x.statement)}</div>
        <dl class="dgrid"><dt>Called by</dt><dd>${esc(x.calledBy || 'Not recorded')}, ${esc(fmt(m.meta.meetingDate))}</dd>
        <dt>Condition</dt><dd>${x.condition ? esc(x.condition) : '<span class="ns">None stated</span>'}</dd>
        <dt>Evidence</dt><dd>“${esc(e.quote)}”<span class="cite" style="display:block;color:var(--slate);font-size:7pt">${esc(citeShort(e))}</span></dd>
        <dt>Linked actions</dt><dd>${related.length ? related.map((a) => `${a.id}: ${esc(a.task)} (${a.owner ? esc(a.owner) : 'no owner'})`).join('<br>') : '<span class="ns">None agreed on the same topic</span>'}</dd>
        <dt>Approval pending</dt><dd>${approvals.length ? approvals.map((q) => `${q.id}: ${esc(q.question.split(', needed before')[0])}`).join('<br>') : '<span class="ns">None</span>'}</dd>
        <dt>Not on record</dt><dd><span class="ns">Rationale and review trigger. Add both before filing if this decision may be revisited.</span></dd></dl></div></div>` });
    });
    b.push({ html: fine() });
    return { kind: 'Decision pack · Governance record', blocks: b };
  }


  function buildStudioDeckPayload() {
    const m = S.model;
    const review = {};
    [...m.decisions, ...m.actions, ...m.risks, ...m.openItems].forEach((x) => {
      review[x.id] = x.review;
    });
    const unapproved = m.gate.status !== 'Ready to circulate' && [...m.decisions, ...m.actions, ...m.risks, ...m.openItems].some((x) => x.review === 'proposed');
    const ctx = {
      review,
      approval: unapproved ? null : { by: m.meta.chair || 'Reviewed and approved', atISO: new Date().toISOString() },
      audience: S.deckAudience || 'client',
      version: 1,
      preparedBy: { name: m.meta.chair || 'Reviewer', organisation: m.meta.organisation || null },
      clientOrganisation: m.meta.organisation || null,
      outcomeConfirmed: true,
      nothingLeftOpenConfirmed: false,
      nextMeeting: null,
      correctionDeadline: { label: S.correctionDeadline || CE.defaultCorrectionDeadline(m.meta.meetingDate), contact: m.meta.chair || 'Chair' },
    };
    return fromEngineRecord(m, ctx);
  }
  /* --------------------------------------- action timeline (A4 section of the full report) */
  const tlInput = () => fromEngineModel(S.model);
  const tlPlan = () => planTimeline(tlInput());
  const tlDot = (k) => `<i class="tl-dot" style="background:#${TL_STATUS[k].color}"></i>`;
  const tlDate = (iso) => (iso ? short(iso) : 'Date to be agreed');
  function tplTimeline() {
    const input = tlInput();
    const plan = planTimeline(input);
    const kinds = new Set(plan.slides.map((x) => x.kind));
    const b = [];
    const nm = plan.nm;
    b.push({ html: `<div class="bl" data-anchor="tl-summary" data-label="Timeline"><span class="lab">The timeline</span>${plural(plan.open.length, 'open action')}, ${plan.openDated.length} with a date${plan.undated.length ? ` and ${plan.undated.length} still to be dated` : ''}. ${nm ? `Next meeting ${fmt(nm.date, true)}${nm.timeLabel ? `, ${esc(nm.timeLabel)}` : ''}.` : 'No next meeting was set.'}</div><p class="d-intro">Drawn from the reviewed record of ${esc(input.sourceLabel)}. Only dates stated or confirmed in review appear; approximate dates show as to be agreed. The editable PowerPoint version downloads separately.</p>` });
    // The road ahead: every dated item in order, with a proportional strip.
    const road = plan.slides.find((x) => x.kind === 'road');
    if (road) {
      const items = [...plan.openDated.map((a) => ({ ...a })), ...(nm ? [{ id: 'Next meeting', title: 'Next meeting', owner: null, due: nm.date, b: 'meeting' }] : [])].sort((x, y) => x.due.localeCompare(y.due));
      // Pins are evenly spaced in date order (the table below gives every date), so labels never collide.
      const pins = items.slice(0, 8);
      const first = input.refDate;
      const pos = (i) => `${(100 * (i + 1.5)) / (pins.length + 1.5)}%`;
      const strip = `<div class="tl-road"><div class="tl-line"></div><div class="tl-pin start" style="left:5%"><i style="background:#16263F"></i><span>Meeting<br>${esc(short(first))}</span></div>${pins.map((a, i) => `<div class="tl-pin ${i % 2 ? 'lo' : 'hi'}" style="left:${pos(i)}"><i style="background:#${TL_STATUS[a.b].color}"></i><span><b>${esc(a.id === 'Next meeting' ? 'Next meeting' : a.id)}</b><br>${esc(short(a.due))}</span></div>`).join('')}</div>${items.length > pins.length ? `<p class="d-intro">${items.length - pins.length} more dated items are in the table below.</p>` : ''}`;
      b.push({ html: H(1, 'The road ahead', 'Every dated item from this meeting, in order.', 'tl-road') + strip, keepNext: true });
      b.push({ type: 'table', label: 'The road ahead', pre: '', head: '<tr><th style="width:24mm">Date</th><th style="width:16mm">ID</th><th>What happens</th><th style="width:32mm">Owner</th></tr>', rows: items.map((a) => `<tr><td>${tlDot(a.b)}${esc(fmt(a.due, true))}</td><td class="idc">${esc(a.id === 'Next meeting' ? 'Meeting' : a.id)}</td><td><span class="main">${esc(a.title)}</span></td><td>${a.b === 'meeting' ? (nm.timeLabel ? esc(nm.timeLabel) : '') : a.owner ? esc(a.owner) : '<span class="miss">Not named</span>'}</td></tr>`) });
    }
    // Week by week: owners across the weeks the actions fall in.
    const weeks = plan.slides.find((x) => x.kind === 'weeks');
    if (weeks) {
      const owners = plan.slides.filter((x) => x.kind === 'weeks').flatMap((x) => x.owners);
      const wk = Array.from({ length: weeks.weeks }, (_, i) => new Date(Date.parse(weeks.start) + i * 7 * 86400000).toISOString().slice(0, 10));
      const cell = (o, w0) => {
        const w1 = new Date(Date.parse(w0) + 6 * 86400000).toISOString().slice(0, 10);
        const hits = plan.openDated.filter((a) => (a.owner || 'Owner to be agreed') === o && a.due >= w0 && a.due <= w1);
        const meet = nm && nm.date >= w0 && nm.date <= w1;
        return `<td>${hits.map((a) => `<div class="tl-chip">${tlDot(a.b)}<b>${esc(a.id)}</b> ${esc(short(a.due))}</div>`).join('')}${meet && o === owners[0] ? `<div class="tl-chip meet">${tlDot('meeting')}Next meeting</div>` : ''}</td>`;
      };
      b.push({ type: 'table', label: 'Week by week', pre: H(2, 'Week by week', 'Who is doing what, and in which week.', 'tl-weeks'), head: `<tr><th style="width:30mm">Owner</th>${wk.map((w) => `<th>Week of ${esc(short(w))}</th>`).join('')}</tr>`, rows: owners.map((o) => `<tr><td><b>${esc(o)}</b></td>${wk.map((w) => cell(o, w)).join('')}</tr>`) });
    }
    // By horizon
    const hz = plan.slides.find((x) => x.kind === 'horizon');
    if (hz) b.push({ html: H(3, 'By horizon', 'From this week to what still needs a date.', 'tl-horizon') + `<div class="tl-cols">${hz.cols.map((c) => `<div class="tl-col"><h4>${tlDot(c.k)}${esc(c.title)} <span>${c.items.length}</span></h4>${c.items.map((a) => `<div class="tl-it"><b>${esc(a.id)}</b> ${esc(a.title)}<small>${a.owner ? esc(a.owner) : 'Owner to be agreed'}${a.due ? `, ${esc(short(a.due))}` : ''}</small></div>`).join('') || '<div class="tl-it muted">Nothing here</div>'}</div>`).join('')}</div>` });
    // Needs attention
    const att = plan.slides.find((x) => x.kind === 'attention');
    if (att) b.push({ type: 'table', label: 'Needs attention', pre: H(4, 'Needs attention', 'Still without a date or an owner. Concludo never guesses either.', 'tl-attention'), head: '<tr><th style="width:16mm">ID</th><th>Action</th><th style="width:34mm">What is missing</th></tr>', rows: att.cards.flatMap((c) => c.items.map((a) => `<tr><td class="idc">${esc(a.id)}</td><td><span class="main">${esc(a.title)}</span></td><td><span class="miss">${esc(c.badge(a))}</span></td></tr>`)) });
    // Before the next meeting
    const nx = plan.slides.find((x) => x.kind === 'nextMeeting');
    if (nx) b.push({ html: H(5, 'Before the next meeting', `${fmt(nx.nm.date, true)}${nx.nm.timeLabel ? `, ${nx.nm.timeLabel}` : ''}`, 'tl-next') + `<div class="tl-cols three"><div class="tl-col"><h4>Due before it</h4>${nx.before.map((a) => `<div class="tl-it"><b>${esc(short(a.due))}</b> ${esc(a.title)}</div>`).join('') || '<div class="tl-it muted">Nothing is due before it</div>'}</div><div class="tl-col"><h4>Bring these questions</h4>${(nx.questions || []).map((q) => `<div class="tl-it">${esc(q.text)}${q.resolver ? `<small>${esc(q.resolver)}</small>` : ''}</div>`).join('') || '<div class="tl-it muted">No open questions</div>'}</div><div class="tl-col"><h4>Still needs a date</h4>${plan.undated.map((a) => `<div class="tl-it"><b>${esc(a.id)}</b> ${esc(a.title)}</div>`).join('') || '<div class="tl-it muted">Every action has a date</div>'}</div></div>` });
    void kinds;
    return { kind: 'Action timeline · From the meeting record', blocks: b };
  }

  /* --------------------------------------- full report: which parts, in which order */
  function reportParts() {
    const parts = [
      { key: 'board', label: 'Board briefing', desc: 'The full record, with evidence for every item', make: tplBoard },
      { key: 'exec', label: 'Executive summary', desc: 'One page: the answer, decisions and next steps', make: tplExec },
      { key: 'actions', label: 'Action plan', desc: 'Schedule, owners, dates and gaps', make: tplActions },
      { key: 'decisions', label: 'Decision pack', desc: 'Each decision with its evidence and links', make: tplDecisions },
    ];
    const notes = [];
    if (SHOW_TIMELINE) {
      const plan = tlPlan();
      if (plan.eligible) parts.push({ key: 'timeline', label: 'Action timeline', desc: 'The road ahead, week by week, and what needs attention', make: tplTimeline });
      else notes.push(`Action timeline: not needed for this meeting. ${plan.reason}`);
    } else if (opts.timelineReleased === true && !CAN_EXPORT_TIMELINE) notes.push('Action timeline: included in Pro and above.');
    if (SHOW_DECK) {
      const payload = buildStudioDeckPayload();
      let rendered = null;
      if (validateDeck(payload).ok) { try { rendered = renderDeckHtml(payload, { fonts: S.deckFonts || 'brand', quotes: !!S.deckQuotes, preparedWith: S.deckPreparedWith !== false }); } catch (e) { rendered = null; } }
      if (rendered) parts.push({ key: 'deck', label: 'Client presentation', desc: 'The client deck, two slides to a page', deckHtml: rendered.html });
      else notes.push('Client presentation: added once every item has been reviewed.');
    } else if (opts.deckReleased === true && !CAN_EXPORT_DECK) notes.push('Client presentation: included in Pro and above.');
    notes.push('Follow-up email: kept separate. It is never part of this report.');
    return { parts, notes };
  }

  /* --------------------------------------- paginator */
  async function buildDocument() {
    const host = $('#pages');
    if (!host) return;
    if (S.template === 'deck') {
      if (!CAN_EXPORT_DECK) {
        host.innerHTML = `<div class="email-card email-locked"><p style="font-size:15px;color:var(--navy);font-weight:500;margin:32px 24px;text-align:center">Client decks are included in Pro and Team.</p></div>`;
        $('#outline').innerHTML = '';
        $('#pgcount').textContent = '';
        const actsSlot = $('#deck-acts-slot');
        if (actsSlot) actsSlot.innerHTML = '';
        return;
      }
      const payload = buildStudioDeckPayload();
      const val = validateDeck(payload);
      const actsSlot = $('#deck-acts-slot');
      if (actsSlot) {
        if (!val.ok) {
          actsSlot.innerHTML = `<span style="font-size:12px;font-weight:600;color:var(--sig-high)">${esc(val.errors[0])}</span>`;
        } else {
          actsSlot.innerHTML = `<button class="btn sm navy" data-act="dl-deck-pptx">${ic('download')}<span>Download PowerPoint</span></button><button class="btn sm" data-act="print-deck">${ic('print')}<span>Print or save PDF</span></button>`;
        }
      }
      const deckOptions = {
        fonts: S.deckFonts || 'brand',
        quotes: !!S.deckQuotes,
        preparedWith: S.deckPreparedWith !== false,
      };
      let rendered;
      try {
        rendered = renderDeckHtml(payload, deckOptions);
      } catch (err) {
        // When unapproved or items still proposed, construct a valid preview payload from confirmed items or sample items so user can see preview
        const previewPayload = JSON.parse(JSON.stringify(payload));
        previewPayload.approval = previewPayload.approval || { by: 'Review in progress', atISO: new Date().toISOString() };
        [...previewPayload.decisions, ...previewPayload.actions, ...previewPayload.openQuestions, ...previewPayload.risks].forEach((x) => {
          if (x.review === 'proposed') x.review = 'confirmed';
        });
        rendered = renderDeckHtml(previewPayload, deckOptions);
      }
      const bodyContent = rendered.html.replace(/^[\s\S]*?<body[^>]*>/i, '').replace(/<\/body>[\s\S]*$/i, '');
      host.innerHTML = `<div class="deck-ctrls" style="width:100%;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:12px 18px;margin-bottom:16px;border:1px solid var(--border);border-radius:8px;background:var(--sand-50, #FDFCFB)">
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:12px;font-weight:600;color:var(--slate);text-transform:uppercase;letter-spacing:0.04em">Audience</span>
            <div class="seg-btn" style="display:inline-flex;border:1px solid var(--border);border-radius:6px;overflow:hidden">
              <button class="btn sm ${payload.audience === 'client' ? 'navy' : ''}" data-act="set-deck-aud" data-aud="client" style="border-radius:0;border:none">Client</button>
              <button class="btn sm ${payload.audience === 'internal' ? 'navy' : ''}" data-act="set-deck-aud" data-aud="internal" style="border-radius:0;border:none">Internal</button>
            </div>
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--navy);font-weight:500;cursor:pointer">
            <input type="checkbox" data-act="toggle-deck-quotes" ${S.deckQuotes ? 'checked' : ''} />
            <span>Verbatim quotes</span>
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--navy);font-weight:500;cursor:pointer">
            <input type="checkbox" data-act="toggle-deck-prep" ${S.deckPreparedWith !== false ? 'checked' : ''} />
            <span>Prepared with Concludo</span>
          </label>
          <div style="display:flex;align-items:center;gap:6px">
            <span style="font-size:12px;font-weight:600;color:var(--slate);text-transform:uppercase;letter-spacing:0.04em">Fonts</span>
            <select data-act="set-deck-fonts" style="padding:4px 8px;font-size:12.5px;border-radius:6px;border:1px solid var(--border)">
              <option value="brand" ${S.deckFonts !== 'safe' ? 'selected' : ''}>Brand fonts</option>
              <option value="safe" ${S.deckFonts === 'safe' ? 'selected' : ''}>System fonts</option>
            </select>
          </div>
        </div>
      </div><div class="deck-pages-host" style="width:100%;display:flex;flex-direction:column;align-items:center;gap:20px">${bodyContent}</div>`;

      const deckPages = host.querySelectorAll('.pg');
      $('#pgcount').textContent = `${deckPages.length} slides · 16:9`;
      const out = [];
      deckPages.forEach((p, i) => {
        const titleEl = p.querySelector('h1') || p.querySelector('.ctitle');
        const titleText = titleEl ? titleEl.textContent.trim() : (i === 0 ? 'Cover' : `Slide ${i + 1}`);
        out.push({ label: titleText, page: i + 1, el: p });
      });
      $('#outline').innerHTML = out.map((o, k) => `<li><a href="#" data-jump="${k}">${esc(o.label)}<span>s. ${o.page}</span></a></li>`).join('');
      S.outline = out;

      const style = getComputedStyle(host);
      const hostWidth = host.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      deckPages.forEach((page) => {
        let frame = page.parentElement;
        if (!frame.classList.contains('page-frame')) {
          frame = document.createElement('div');
          frame.className = 'page-frame';
          page.before(frame);
          frame.appendChild(page);
        }
        const pw = 1280;
        const ph = 720;
        page.style.width = `${pw}px`;
        page.style.height = `${ph}px`;
        page.style.transformOrigin = 'top left';
        const scale = previewMode === 'actual' ? 1 : Math.min(1, Math.max(0.1, (hostWidth - 40) / pw));
        frame.style.width = `${pw * scale}px`;
        frame.style.height = `${ph * scale}px`;
        page.style.transform = `scale(${scale})`;
      });
      return;
    }
    if (S.template === 'email') {
      if (!CAN_DRAFT_EMAIL) {
        host.innerHTML = `<div class="email-card email-locked"><p style="font-size:15px;color:var(--navy);font-weight:500;margin:32px 24px;text-align:center">Follow-up email drafts are included in Pro and Team.</p></div>`;
        $('#outline').innerHTML = '';
        $('#pgcount').textContent = '';
        return;
      }
      S.emailAudience = S.emailAudience || S.model?.followUp?.audience || 'client';
      S.correctionDeadline = S.correctionDeadline || S.model?.followUp?.correctionDeadline || CE.defaultCorrectionDeadline(S.model.meta.meetingDate);
      const e = CE.followUpEmail(S.model, { audience: S.emailAudience, correctionDeadline: S.correctionDeadline });
      const present = S.model.participants.filter((p) => p.present);
      const absent = S.model.participants.filter((p) => !p.present);
      const fmtP = (p) => (S.emailAudience === 'client' && p.role ? `${p.name} (${p.role})` : p.name);
      const presentNames = present.map(fmtP).join(', ');
      const absentNames = absent.map(fmtP).join(', ');
      host.innerHTML = `<div class="email-card">
        <div class="email-ctrls" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:12px 18px;border-bottom:1px solid var(--border);background:var(--sand-50, #FDFCFB)">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:12px;font-weight:600;color:var(--slate);text-transform:uppercase;letter-spacing:0.04em">Audience</span>
            <div class="seg-btn" style="display:inline-flex;border:1px solid var(--border);border-radius:6px;overflow:hidden">
              <button class="btn sm ${S.emailAudience === 'client' ? 'navy' : ''}" data-act="set-audience" data-aud="client" style="border-radius:0;border:none">Client</button>
              <button class="btn sm ${S.emailAudience === 'internal' ? 'navy' : ''}" data-act="set-audience" data-aud="internal" style="border-radius:0;border:none">Internal</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <label for="cmo-deadline-inp" style="font-size:12px;font-weight:600;color:var(--slate);text-transform:uppercase;letter-spacing:0.04em">Correction deadline</label>
            <input id="cmo-deadline-inp" class="cmo-input" data-field="correction-deadline" value="${esc(S.correctionDeadline)}" style="width:220px;padding:4px 8px;font-size:13px;height:30px" />
          </div>
        </div>
        <div class="eh">
          <div><b>To</b>${esc(presentNames || 'Not recorded')}</div>
          ${absentNames ? `<div><b>Cc</b>${esc(absentNames)}</div>` : ''}
          <div><b>Subject</b>${esc(e.subject)}</div>
        </div>
        <div class="email-body" data-email-body>${emailBodyHtml(e.body)}</div>
        <div class="ef">Draft only. Concludo never sends email. Copy the body into your mail app, check it, then send. Section titles stay bold when pasted.</div>
      </div>`;
      $('#outline').innerHTML = '';
      $('#pgcount').textContent = '';
      return;
    }
    await (document.fonts ? document.fonts.ready : Promise.resolve());
    host.innerHTML = '';
    deckSlots.length = 0;
    const full = S.template === 'full';
    const report = full ? reportParts() : { parts: [{ key: S.template, make: { board: tplBoard, exec: tplExec, actions: tplActions, decisions: tplDecisions, timeline: tplTimeline }[S.template] }], notes: [] };
    const all = [];
    const footLeft = `${esc(S.model.meta.organisation || 'Concludo')} · ${esc(fmt(S.model.meta.meetingDate))} · Commercial in confidence`;
    const pageShell = (headHtml, compact) => {
      const p = document.createElement('div');
      p.className = 'page' + (compact ? ' compact' : '');
      p.innerHTML = `${headHtml}<div class="pg-body"></div><div class="pg-foot"><span>${footLeft}</span><span class="pn"></span></div>`;
      host.appendChild(p);
      return p;
    };
    const runHead = (kind) => `<div class="pg-run"><img src="${A.lockup}" alt="Concludo"><div class="rt">${esc(kind.split(' · ')[0])}<br><b>${esc(S.model.meta.title)}</b></div></div>`;
    // Contents page first in the full report. Page numbers are filled in once every part is laid out.
    let toc = null;
    if (full) {
      const p = pageShell(coverHtml('Full meeting report · Every document in one file'));
      p.dataset.part = 'contents';
      toc = p.querySelector('.pg-body');
      all.push(p);
    }
    for (const part of report.parts) {
      part.firstPage = all.length + 1;
      if (part.deckHtml) { all.push(...layoutDeck(part)); continue; }
      const pages = layoutSpec(part.make);
      pages.forEach((p) => (p.dataset.part = part.key));
      all.push(...pages);
    }
    if (toc) {
      toc.innerHTML = `<div class="d-h" data-anchor="contents" data-label="Contents"><span class="no">&nbsp;</span><h2>Contents</h2></div>
        <p class="d-intro">This report holds every meeting document in one file, in this order.</p>
        <div class="toc">${report.parts.map((pt, i) => `<div class="toc-row"><span class="n">${i + 1}</span><span><b>${esc(pt.label)}</b><small>${esc(pt.desc)}</small></span><span class="pg">Page ${pt.firstPage}</span></div>`).join('')}</div>
        ${report.notes.length ? `<div class="toc-notes">${report.notes.map((n) => `<div>${esc(n)}</div>`).join('')}</div>` : ''}
        ${fine()}`;
    }
    const total = all.length;
    all.forEach((p, i) => { p.querySelector('.pn').textContent = `Page ${i + 1} of ${total}`; p.id = `pg-${i + 1}`; });
    // outline: parts in the full report, sections otherwise
    const out = [];
    if (full) all.forEach((p, i) => { const pt = p.dataset.part; if (pt && (i === 0 || all[i - 1].dataset.part !== pt)) out.push({ label: pt === 'contents' ? 'Contents' : report.parts.find((x) => x.key === pt).label, page: i + 1, el: p }); });
    else all.forEach((p, i) => p.querySelectorAll('[data-anchor]').forEach((a) => out.push({ label: a.dataset.label, page: i + 1, el: a })));
    $('#outline').innerHTML = out.map((o, k) => `<li><a href="#" data-jump="${k}">${esc(o.label)}<span>p. ${o.page}</span></a></li>`).join('');
    S.outline = out;
    $('#pgcount').textContent = `${total} page${total === 1 ? '' : 's'} · A4`;
    const tlBtn = root.querySelector('[data-act="dl-timeline-pptx"]');
    if (tlBtn) tlBtn.hidden = !report.parts.some((x) => x.key === 'timeline');
    fitPreview();

    function layoutSpec(make) {
      let fit = 0;
      let spec = make(fit);
      for (;;) {
        const pages = [];
        const newPage = (first) => {
          const p = pageShell(first ? coverHtml(spec.kind) : runHead(spec.kind), spec.compact);
          pages.push(p);
          return p.querySelector('.pg-body');
        };
        const over = (body) => body.scrollHeight > body.clientHeight + 1;
        let body = newPage(true);
        const frag = (html) => {
          const t = document.createElement('div');
          t.innerHTML = html;
          return t;
        };
        const moveKeep = (fromBody, toBody) => {
          const last = fromBody.lastElementChild;
          if (last && last.dataset.keep === '1' && fromBody.children.length > 1) toBody.appendChild(last);
        };
        for (const blk of spec.blocks) {
          if (blk.type === 'table') {
            if (blk.pageBreak && body.children.length) body = newPage(false);
            const mk = (cont) => frag(`${cont ? `<div class="d-h"><h2 style="font-size:9.5pt;color:var(--slate)">${esc(blk.label || 'Continued')}, continued</h2></div>` : blk.pre}<table class="dt"><thead>${blk.head}</thead><tbody></tbody></table>`);
            let wrap = mk(false);
            body.appendChild(wrap);
            if (!blk.rows.length) {
              wrap.querySelector('table').outerHTML = `<p class="d-intro">${esc(blk.empty || 'None.')}</p>`;
              if (over(body)) { body.removeChild(wrap); const nb = newPage(false); moveKeep(body, nb); body = nb; body.appendChild(wrap); }
              continue;
            }
            let tb = wrap.querySelector('tbody');
            let placedHere = 0;
            for (const r of blk.rows) {
              const tmp = document.createElement('tbody');
              tmp.innerHTML = r;
              const tr = tmp.firstElementChild;
              tb.appendChild(tr);
              if (over(body)) {
                tb.removeChild(tr);
                const nb = newPage(false);
                if (placedHere === 0) {
                  body.removeChild(wrap);
                  moveKeep(body, nb);
                  body = nb;
                  body.appendChild(wrap);
                } else {
                  body = nb;
                  wrap = mk(true);
                  body.appendChild(wrap);
                  tb = wrap.querySelector('tbody');
                }
                tb.appendChild(tr);
                placedHere = 0;
              }
              placedHere++;
            }
          } else {
            if (!blk.html) continue;
            const el = frag(blk.html);
            if (blk.keepNext) el.dataset.keep = '1';
            body.appendChild(el);
            if (over(body) && body.children.length > 1) {
              body.removeChild(el);
              const nb = newPage(false);
              moveKeep(body, nb);
              body = nb;
              body.appendChild(el);
            }
          }
        }
        if (spec.fitLevels && pages.length > 1 && fit < spec.fitLevels - 1) { pages.forEach((p) => p.remove()); fit++; spec = make(fit); continue; }
        return pages;
      }
    }

    // Client deck slides, two to an A4 page. Each slide sits in a shadow root so the deck's own styles
    // cannot reach the report and the report's styles cannot reach the slides.
    function layoutDeck(part) {
      const doc = new DOMParser().parseFromString(part.deckHtml, 'text/html');
      // The deck's own @page rule (16:9) must not reach the A4 report, so it is removed here.
      const css = [...doc.querySelectorAll('style')].map((x) => x.textContent).join('\n').replace(/@page\s*\{[^}]*\}/g, '');
      const slides = [...doc.querySelectorAll('section.pg')].map((x) => x.outerHTML);
      const pages = [];
      let body = null;
      let scale = 1;
      let width = 0;
      const startPage = () => {
        const p = pageShell(pages.length === 0 ? coverHtml('Client presentation · The client deck') : runHead('Client presentation'));
        p.dataset.part = part.key;
        pages.push(p);
        body = p.querySelector('.pg-body');
        const bs = getComputedStyle(body);
        width = Math.floor(body.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight));
        scale = width / 1280;
      };
      startPage();
      slides.forEach((html) => {
        const place = () => {
          const k = deckSlots.length;
          deckSlots.push(`<style>${css}\n:host{display:block}.slot{width:${width}px;height:${Math.round(720 * scale)}px;overflow:hidden;border:1px solid #DCE2EC;border-radius:4px;margin:0 0 5mm}.slot>.pg{zoom:${scale};break-after:auto!important;page-break-after:auto!important;break-inside:avoid}</style><div class="slot">${html}</div>`);
          const slot = document.createElement('div');
          slot.className = 'deck-slot';
          slot.dataset.deckSlot = String(k);
          body.appendChild(slot);
          slot.attachShadow({ mode: 'open' }).innerHTML = deckSlots[k];
          return slot;
        };
        const slot = place();
        if (body.scrollHeight > body.clientHeight + 1 && body.children.length > 1) {
          slot.remove();
          deckSlots.pop();
          startPage();
          place();
        }
      });
      return pages;
    }
  }

  /* ======================================================= events */
  on(root, 'click', async (ev) => {
    const t = ev.target.closest('[data-go],[data-act],[data-tab],[data-rm],[data-rev],[data-filter],[data-tpl],[data-sec],[data-jump]');
    if (!t) return;
    if (t.dataset.go) {
      ev.preventDefault();
      const n = +t.dataset.go;
      if (n === 1 || S.model) { S.step = n; setY(0); render(); }
      return;
    }
    if (t.dataset.tab) { S.tab = t.dataset.tab; render(); return; }
    if (t.dataset.rm) { S.sources.splice(+t.dataset.rm - (S.draft.trim() ? 1 : 0), 1); if (S.draft.trim() && +t.dataset.rm === 0) S.draft = ''; render(); return; }
    if (t.dataset.filter) { S.filter = t.dataset.filter; rerenderKeepScroll(); return; }
    if (t.dataset.tpl) { S.template = t.dataset.tpl; render(); setY(0); return; }
    if (t.dataset.sec) { ev.preventDefault(); const el = $('#sec-' + t.dataset.sec); if (el) el.scrollIntoView({ behavior: 'smooth' }); return; }
    if (t.dataset.jump) { ev.preventDefault(); const o = S.outline[+t.dataset.jump]; if (o) { const sc = scroller(); const top = o.el.getBoundingClientRect().top - (sc === document.scrollingElement ? 0 : sc.getBoundingClientRect().top) + sc.scrollTop - 140; setY(top, true); } return; }
    if (t.dataset.rev) {
      const [kind, id, val] = t.dataset.rev.split(':');
      const x = listFor(kind).find((i) => i.id === id);
      x.review = x.review === val ? 'proposed' : val;
      CE.refresh(S.model);
      rerenderKeepScroll();
      return;
    }
    const act = t.dataset.act;
    if (act === 'sample') {
      S.sources = [{ name: 'cutover-plan-notes.md', kind: 'document', text: SAMPLE_DOC }];
      S.draft = SAMPLE_TRANSCRIPT;
      S.draftNotes = '';
      S.tab = 'paste';
      S.meta = { title: '', meetingType: '', meetingDate: '', organisation: '', project: '' };
      S.detected = {};
      render();
      detectMeta();
    }
    if (act === 'pick') $('#file').click();
    if (act === 'generate') generate();
    if (act === 'apply-speakers') {
      const map = {};
      root.querySelectorAll('[data-speaker]').forEach((el) => {
        const v = String(el.value || '').replace(new RegExp('[' + String.fromCharCode(8211, 8212) + ']', 'g'), '-').trim();
        if (v) map[el.getAttribute('data-speaker')] = v;
      });
      const ignored = [...root.querySelectorAll('[data-speaker-ignore]')].filter((el) => el.checked).map((el) => el.getAttribute('data-speaker-ignore')).filter((nm) => !map[nm]);
      const n = replaceSpeakers(S.model, map);
      let ownerless = 0;
      if (ignored.length) {
        S.model.participants = (S.model.participants || []).filter((pp) => !ignored.includes(pp.name));
        [S.model.decisions, S.model.actions, S.model.risks, S.model.openItems].forEach((xs) => (xs || []).forEach((x) => {
          ['owner', 'calledBy', 'raisedBy', 'resolver'].forEach((k) => { if (ignored.includes(x[k])) { x[k] = ''; if (k === 'owner') ownerless += 1; } });
        }));
        S.ignoredSpeakers = [...new Set([...(S.ignoredSpeakers || []), ...ignored])];
        S.model.ignoredSpeakers = [...S.ignoredSpeakers];
      }
      S.speakerNames = {};
      S.speakerIgnore = {};
      const parts = [];
      if (Object.keys(map).length) parts.push(`Names applied in ${n} places.`);
      if (ignored.length) parts.push(`${ignored.join(' and ')} removed from the attendance.${ownerless ? ` ${ownerless === 1 ? '1 action now has' : ownerless + ' actions now have'} no owner, so add one.` : ''}`);
      S.speakerApplied = parts.length ? `${parts.join(' ')} Check the items below.` : 'No names entered. Labels kept as they are.';
      CE.refresh(S.model);
      rerenderKeepScroll();
    }
    if (act === 'confirm-all') {
      [...S.model.decisions, ...S.model.actions, ...S.model.risks, ...S.model.openItems].forEach((x) => x.review === 'proposed' && (x.review = 'confirmed'));
      CE.refresh(S.model);
      rerenderKeepScroll();
    }
    if (act === 'print') {
      if (finishPrint) finishPrint();
      // Print outside the fixed-height Workspace shell, which clips after page one.
      const portal = document.createElement('div');
      portal.className = 'cmo cmo-print-root';
      portal.appendChild($('.pages').cloneNode(true));
      portal.querySelectorAll('[data-deck-slot]').forEach((el) => { if (!el.shadowRoot) el.attachShadow({ mode: 'open' }).innerHTML = deckSlots[+el.dataset.deckSlot] || ''; });
      const prevTitle = document.title;
      document.title = `${(S.model.meta.title || 'Meeting').replace(/[\/:*?"<>|]+/g, ' ')} ${S.template === 'full' ? 'Full report' : ([...TEMPLATES].find((x) => x[0] === S.template) || ['', ''])[1]}`;
      document.body.appendChild(portal);
      document.documentElement.classList.add('cmo-printing');
      const pg = document.createElement('style');
      pg.textContent = '@page { size: A4; margin: 0; }';
      document.head.appendChild(pg);
      const done = () => {
        document.documentElement.classList.remove('cmo-printing');
        pg.remove(); portal.remove(); document.title = prevTitle;
        window.removeEventListener('afterprint', done);
        finishPrint = null;
      };
      finishPrint = done;
      window.addEventListener('afterprint', done);
      try { window.print(); } catch (error) { done(); throw error; }
    }

    if (act === 'set-deck-aud') { S.deckAudience = t.dataset.aud === 'internal' ? 'internal' : 'client'; buildDocument(); }
    if (act === 'toggle-deck-quotes') { S.deckQuotes = t.checked; buildDocument(); }
    if (act === 'toggle-deck-prep') { S.deckPreparedWith = t.checked; buildDocument(); }
    if (act === 'set-deck-fonts') { S.deckFonts = t.value; buildDocument(); }
    if (act === 'print-deck') {
      const payload = buildStudioDeckPayload();
      const val = validateDeck(payload);
      if (!val.ok) { toast(val.errors[0]); return; }
      const rendered = renderDeckHtml(payload, { fonts: S.deckFonts || 'brand', quotes: !!S.deckQuotes, preparedWith: S.deckPreparedWith !== false });
      const w = window.open('', '_blank');
      if (w) {
        w.document.open();
        w.document.write(rendered.html);
        w.document.close();
        w.focus();
        setTimeout(() => w.print(), 350);
      } else {
        toast('Popup blocked. Allow popups to print PDF.');
      }
    }
    if (act === 'dl-deck-pptx') {
      const payload = buildStudioDeckPayload();
      const val = validateDeck(payload);
      if (!val.ok) { toast(val.errors[0]); return; }
      toast('Generating PowerPoint deck...');
      try {
        const { default: PptxGenJS } = await import('pptxgenjs');
        const { data, fileName } = await renderDeckPptx(PptxGenJS, payload, { fonts: S.deckFonts || 'brand', quotes: !!S.deckQuotes, preparedWith: S.deckPreparedWith !== false }, 'blob');
        const sanitizedBlob = await sanitizePptxPackageBlob(data);
        triggerFileDownload(sanitizedBlob, fileName);
        toast('PowerPoint downloaded');
      } catch (err) {
        toast(err.message || 'Failed to export deck');
      }
    }

    if (act === 'copy-md') { await copy(CE.toMarkdown(S.model)); toast('Copied as text'); }
    if (act === 'dl-md') download(`${S.model.meta.title.replace(/[^\w]+/g, '-')}.md`, CE.toMarkdown(S.model), 'text/markdown');
    if (act === 'set-audience') { S.emailAudience = t.dataset.aud === 'internal' ? 'internal' : 'client'; buildDocument(); }
    if (act === 'copy-email-body') { const e = CE.followUpEmail(S.model, { audience: S.emailAudience, correctionDeadline: S.correctionDeadline }); await copyRich(emailBodyHtml(e.body), emailBodyText(e.body)); toast('Email body copied. Paste it into your mail app'); }
    if (act === 'copy-email-subject') { const e = CE.followUpEmail(S.model, { audience: S.emailAudience, correctionDeadline: S.correctionDeadline }); await copy(e.subject); toast('Subject copied'); }
    if (act === 'dl-email-txt') { const e = CE.followUpEmail(S.model, { audience: S.emailAudience, correctionDeadline: S.correctionDeadline }); download(`${(S.model.meta.title || 'follow-up-email').replace(/[^\w]+/g, '-')}-email.txt`, `Subject: ${e.subject}\n\n${emailBodyText(e.body)}`, 'text/plain'); }
    if (act === 'dl-timeline-pptx') {
      const input = tlInput();
      const plan = planTimeline(input);
      if (!plan.eligible) { toast(plan.reason); return; }
      toast('Building the timeline…');
      try {
        const { default: PptxGenJS } = await import('pptxgenjs');
        const assets = { bg: { cover: tlBgCover, roadmap: tlBgRoadmap, grid: tlBgGrid, ridge: tlBgRidge, attention: tlBgAttention, close: tlBgClose }, logo: A.lockup, logoAspect: opts.logoAspect || 2261 / 885 };
        const pptx = renderTimeline(PptxGenJS, input, plan, assets);
        const rawBlob = await pptx.write({ outputType: 'blob', compression: true });
        const sanitizedBlob = await sanitizePptxPackageBlob(rawBlob);
        triggerFileDownload(sanitizedBlob, timelineFileName(input));
        toast('Timeline downloaded');
      } catch (err) { toast(err.message || 'The timeline could not be built'); }
    }
    if (act === 'save') (opts.onSave ? modalSaveWired() : modalSave());
    if (act === 'do-save') doSave(t);
    if (act === 'copy-json') { await copy(JSON.stringify(S.model, null, 2)); root.querySelector('.modal-bg')?.remove(); toast('Record copied'); }
    if (act === 'close') root.querySelector('.modal-bg')?.remove();
    if (act === 'dl-json') { download(`${S.model.meta.title.replace(/[^\w]+/g, '-')}.concludo.json`, JSON.stringify(S.model, null, 2), 'application/json'); root.querySelector('.modal-bg')?.remove(); }
  });
  on(root, 'input', (ev) => {
    const t = ev.target;
    if (t.dataset.bind) { S[t.dataset.bind] = t.value; detectMeta(); updateSignals(); }
    if (t.dataset.meta) { S.meta[t.dataset.meta] = t.value; }
    if (t.dataset.speaker) { S.speakerNames[t.dataset.speaker] = t.value; }
    if (t.dataset.speakerIgnore) { S.speakerIgnore[t.dataset.speakerIgnore] = t.checked; }
    if (t.dataset.field === 'correction-deadline') {
      S.correctionDeadline = t.value;
      const e = CE.followUpEmail(S.model, { audience: S.emailAudience, correctionDeadline: S.correctionDeadline });
      const bodyEl = root.querySelector('[data-email-body]');
      if (bodyEl) bodyEl.innerHTML = emailBodyHtml(e.body);
      const subjEl = root.querySelector('.email-card .eh div:last-child');
      if (subjEl) subjEl.innerHTML = `<b>Subject</b>${esc(e.subject)}`;
    }
  });
  function updateSignals() {
    // keep focus while typing: only refresh the Generate button state and word count
    const srcs = allSources();
    const btn = root.querySelector('[data-act="generate"]');
    if (btn) {
      btn.disabled = !srcs.length || BUILDING;
      if (srcs.length && !BUILDING) btn.classList.add('ready');
      else btn.classList.remove('ready');
    }
    const wc = root.querySelector('#wc');
    if (wc) {
      const words = srcs.reduce((a, s) => a + s.text.split(/\s+/).filter(Boolean).length, 0);
      wc.textContent = words === 1 ? '1 word in' : `${words.toLocaleString()} words in`;
    }
  }

  on(root, 'keydown', (ev) => {
    const tabBtn = ev.target.closest && ev.target.closest('[role="tab"][data-tab]');
    if (!tabBtn) return;
    const tabs = [...root.querySelectorAll('[role="tab"][data-tab]')];
    const idx = tabs.indexOf(tabBtn);
    if (idx === -1) return;

    let targetIdx = -1;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      targetIdx = (idx + 1) % tabs.length;
    } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      targetIdx = (idx - 1 + tabs.length) % tabs.length;
    } else if (ev.key === 'Home') {
      ev.preventDefault();
      targetIdx = 0;
    } else if (ev.key === 'End') {
      ev.preventDefault();
      targetIdx = tabs.length - 1;
    }

    if (targetIdx !== -1) {
      const targetTab = tabs[targetIdx];
      targetTab.focus();
      S.tab = targetTab.dataset.tab;
      render();
      const newActive = root.querySelector(`[role="tab"][data-tab="${S.tab}"]`);
      if (newActive) newActive.focus();
    }
  });
  on(root, 'change', (ev) => {
    const t = ev.target;
    if (t.hasAttribute('data-preview-size')) { previewMode = t.value === 'actual' ? 'actual' : 'fit'; fitPreview(); return; }
    if (t.dataset.meta) { S.meta[t.dataset.meta] = t.value; delete S.detected[t.dataset.meta]; }
    if (t.dataset.kind !== undefined && t.dataset.kind !== '') {
      const i = +t.dataset.kind;
      const hasDraft = !!S.draft.trim();
      if (hasDraft && i === 0) { S.sources.unshift({ name: 'Pasted transcript', kind: t.value, text: S.draft }); S.draft = ''; } else S.sources[i - (hasDraft ? 1 : 0)].kind = t.value;
      render();
    }
    if (t.id === 'file') addFiles([...t.files]);
    if (t.dataset.edit) {
      const [kind, id, field] = t.dataset.edit.split(':');
      const x = listFor(kind).find((i) => i.id === id);
      if (field === 'owner') { x.owner = t.value || undefined; x.ownerBasis = t.value ? 'stated' : 'none'; }
      else if (field === 'due') { x.due = t.value || undefined; x.dueApprox = false; x.dueText = undefined; if (x.due) x.dueStatus = undefined; }
      else if (field === 'dueStatus') { x.dueStatus = t.value || undefined; }
      else if (field === 'likelihood' || field === 'consequence') { x[field] = +t.value; const s = x.likelihood * x.consequence; x.rating = s >= 15 ? 'high' : s >= 9 ? 'medium' : 'low'; }
      else x[field] = t.value;
      CE.refresh(S.model);
      rerenderKeepScroll();
    }
  });
  on(root, 'dragover', (e) => { const d = e.target.closest && e.target.closest('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
  on(root, 'dragleave', (e) => { const d = e.target.closest && e.target.closest('#drop'); if (d) d.classList.remove('over'); });
  on(root, 'drop', (e) => { const d = e.target.closest && e.target.closest('#drop'); if (d) { e.preventDefault(); addFiles([...e.dataTransfer.files]); } });

  function modalSave() {
    const m = S.model;
    const div = document.createElement('div');
    div.className = 'modal-bg';
    div.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Save to project"><div class="mh"><h2 style="font-size:16px">Save to project</h2><button class="btn ghost sm" data-act="close" aria-label="Close">${ic('x')}</button></div>
      <div class="mb"><p style="margin:0">In the Workspace, saving files this record to a project and adds the items you kept to the registers:</p>
      <div class="mini-stats" style="margin:0"><div><b>${m.stats.decisions}</b><span>to Decision memory</span></div><div><b>${m.stats.actions}</b><span>to the Action tracker</span></div><div><b>${m.sources.length}</b><span>source files</span></div><div><b>1</b><span>meeting record</span></div></div>
      <p class="note" style="margin:0">This preview runs on its own and is not connected to a Workspace account, so nothing is stored. ${CAN_FILE ? 'Download' : 'Copy'} the record to keep it.</p></div>
      <div class="mf"><button class="btn" data-act="close">Close</button>${CAN_FILE ? `<button class="btn primary" data-act="dl-json">${ic('download')}Download record (.json)</button>` : `<button class="btn primary" data-act="copy-json">${ic('copy')}Copy record (JSON)</button>`}</div></div>`;
    div.addEventListener('click', (e) => e.target === div && div.remove());
    root.appendChild(div);
  }
  async function modalSaveWired() {
    const m = S.model;
    const div = document.createElement('div');
    div.className = 'modal-bg';
    div.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Save to project"><div class="mh"><h2 style="font-size:16px">Save to project</h2><button class="btn ghost sm" data-act="close" aria-label="Close">${ic('x')}</button></div><div class="mb"><p class="note" style="margin:0">Loading projects…</p></div></div>`;
    div.addEventListener('click', (e) => e.target === div && div.remove());
    root.appendChild(div);
    let projects = [];
    try { projects = opts.listProjects ? await opts.listProjects() : []; } catch (e) { projects = []; }
    const unowned = m.actions.filter((a) => a.review !== 'excluded' && !a.owner);
    const proposed = [...m.decisions, ...m.actions, ...m.risks, ...m.openItems].filter((x) => x.review === 'proposed').length;
    const defaultIsNew = opts.defaultSaveMode === 'new' || !projects.length;
    div.querySelector('.modal').innerHTML = `<div class="mh"><h2 style="font-size:16px">Save to project</h2><button class="btn ghost sm" data-act="close" aria-label="Close">${ic('x')}</button></div>
      <div class="mb">
        <div class="chipset"><button class="chip ${!defaultIsNew ? 'on' : ''}" data-savemode="existing" ${projects.length ? '' : 'disabled'}>Existing project (${projects.length})</button><button class="chip ${defaultIsNew ? 'on' : ''}" data-savemode="new">New project</button></div>
        <div class="field" data-pane="existing" ${!defaultIsNew ? '' : 'hidden'}><label for="cmo-proj">Project</label><select id="cmo-proj">${projects.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}${p.client ? ` (${esc(p.client)})` : ''}</option>`).join('')}</select></div>
        <div data-pane="new" ${defaultIsNew ? '' : 'hidden'}><div class="field"><label for="cmo-ptitle">Project title</label><input id="cmo-ptitle" value="${esc(m.meta.project || m.meta.title)}"></div><div class="field"><label for="cmo-pclient">Client or organisation</label><input id="cmo-pclient" value="${esc(m.meta.organisation || '')}"></div></div>
        <div class="mini-stats" style="margin:0"><div><b>${m.stats.decisions}</b><span>to Decision memory</span></div><div><b>${m.stats.actions}</b><span>to the Action tracker</span></div><div><b>${m.sources.length}</b><span>source files</span></div><div><b>4</b><span>outputs</span></div></div>
        ${unowned.length ? `<div class="warn" style="margin:0">${ic('alert')}<span>${plural(unowned.length, 'action has', 'actions have')} no owner (${unowned.map((a) => a.id).join(', ')}). ${unowned.length === 1 ? 'It' : 'They'} will be saved as unassigned, not given a placeholder name. <a href="#" data-go="2">Name an owner first</a></span></div>` : ''}
        ${proposed ? `<div class="note" style="margin:0">${plural(proposed, 'item is', 'items are')} not yet confirmed. Saving keeps everything you have not excluded.</div>` : ''}
        <div class="err" data-save-err hidden></div>
      </div>
      <div class="mf"><button class="btn" data-act="close">Cancel</button><button class="btn primary" data-act="do-save">${ic('save')}Save record</button></div>`;
    div.querySelectorAll('[data-savemode]').forEach((b) => b.addEventListener('click', () => {
      div.querySelectorAll('[data-savemode]').forEach((x) => x.classList.toggle('on', x === b));
      div.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== b.dataset.savemode));
    }));
  }
  async function doSave(btn) {
    const div = root.querySelector('.modal-bg');
    const mode = div.querySelector('[data-savemode].on')?.dataset.savemode || 'new';
    const target = mode === 'existing' ? { mode, projectId: div.querySelector('#cmo-proj').value } : { mode, title: div.querySelector('#cmo-ptitle').value.trim(), client: div.querySelector('#cmo-pclient').value.trim() };
    if (target.mode === 'new' && !target.title) { const e = div.querySelector('[data-save-err]'); e.hidden = false; e.textContent = 'Give the new project a title.'; return; }
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const res = await opts.onSave(S.model, target, { sources: allSources(), markdown: CE.toMarkdown(S.model), email: CE.followUpEmail(S.model, { audience: S.emailAudience, correctionDeadline: S.correctionDeadline }) });
      div.remove();
      toast('Saved to project');
      if (opts.onSaved && res && res.projectId) setTimeout(() => opts.onSaved(res.projectId), 700);
    } catch (e) {
      const el = div.querySelector('[data-save-err]');
      el.hidden = false;
      el.textContent = (e && e.message) || 'The record could not be saved. Nothing was lost: try again.';
      btn.disabled = false;
      btn.innerHTML = `${ic('save')}Save record`;
    }
  }
  async function copyRich(html, text) {
    try {
      if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
        return;
      }
    } catch (e) { /* fall through to the selection copy */ }
    const d = document.createElement('div');
    d.contentEditable = 'true';
    d.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    d.innerHTML = html;
    document.body.appendChild(d);
    const r = document.createRange();
    r.selectNodeContents(d);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    try { document.execCommand('copy'); } finally { sel.removeAllRanges(); d.remove(); }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); } catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `${ic('check')}${esc(msg)}`;
    root.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  }

  if (opts.model) {
    S.model = opts.model;
    S.step = 3;
    if (opts.template) S.template = opts.template;
    if (opts.viewer) root.classList.add('cmo-viewer');
  }
  render();
  const api = { S, render, generate };
  root.__cmo = api;
  return function unmount() {
    previewObserver?.disconnect();
    cancelAnimationFrame(previewFrame);
    if (finishPrint) finishPrint();
    listeners.forEach(([t, ty, fn]) => t.removeEventListener(ty, fn));
    if (io) io.disconnect();
    root.innerHTML = '';
    root.classList.remove('cmo', 'cmo-embedded', 'cmo-viewer');
    delete root.__cmo;
  };
}

/** Read-only document view of a saved v2 record, for the project page. */
export function mountMeetingDocument(root, model, options = {}) {
  return mountMeetingStudio(root, { ...options, model: CE.refresh(model), viewer: true, embedded: true });
}

/** Export actions to CSV format */
export function exportActionsToCsv(actions = []) {
  const header = 'ID,Task,Owner,Due Date,Status,Horizon\r\n';
  const rows = actions.map((a) => {
    const id = a.id || '';
    const task = `"${(a.task || '').replace(/"/g, '""')}"`;
    const owner = `"${(a.owner || 'Who will own this?').replace(/"/g, '""')}"`;
    const due = a.due ? `"${a.due}"` : '"Date to be agreed"';
    const status = a.review || 'proposed';
    const horizon = a.horizon || 'undated';
    return `${id},${task},${owner},${due},${status},${horizon}`;
  });
  return header + rows.join('\r\n') + '\r\n';
}

/** Export standalone printable HTML document */
export function exportStandaloneHtml(model) {
  const title = (model && model.meta && model.meta.title) || 'Meeting Output';
  const org = (model && model.meta && model.meta.organisation) || '';
  const date = (model && model.meta && model.meta.meetingDate) || '';
  const decisions = (model && model.decisions) || [];
  const actions = (model && model.actions) || [];
  const risks = (model && model.risks) || [];
  const openQuestions = (model && (model.open_questions || model.openItems)) || [];
  const insights = (model && model.insights) || [];
  const stv = (model && model.statements_to_verify) || [];
  const nextMeeting = (model && (model.next_meeting || model.nextMeeting));
  const hasThirdParty = (model && model.entities && model.entities.some(e => e.kind === 'third_party_brand'));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <style>
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16263F; background: #FFFFFF; margin: 40px; line-height: 1.5; }
    @media print { body { margin: 15mm; } }
    .header { border-bottom: 2px solid #16263F; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { font-family: Poppins, sans-serif; color: #16263F; margin: 0 0 8px; font-size: 24px; }
    .subtitle { color: #4A5568; font-size: 14px; }
    h2 { font-family: Poppins, sans-serif; color: #21395C; font-size: 18px; margin-top: 24px; margin-bottom: 12px; border-bottom: 1px solid #E2E8F0; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th { text-align: left; background: #F4F6FA; padding: 8px; border: 1px solid #CBD5E1; color: #16263F; }
    td { padding: 8px; border: 1px solid #CBD5E1; }
    ul { padding-left: 20px; }
    li { margin-bottom: 6px; }
    .quote { font-style: italic; color: #64748B; font-size: 12px; margin-top: 2px; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 600; background: #E2B53C; color: #16263F; }
    .footer { margin-top: 40px; border-top: 1px solid #CBD5E1; padding-top: 12px; font-size: 12px; color: #64748B; }
    .disclaimer { font-size: 11px; color: #94A3B8; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${title}</h1>
    <div class="subtitle">${org ? `${org} · ` : ''}${date} · Concludo Meeting Output</div>
  </div>

  <div class="section">
    <h2>Bottom Line</h2>
    <p>${(model && model.bottomLine) || ''}</p>
  </div>

  ${decisions.length ? `
  <div class="section">
    <h2>Decisions</h2>
    <ul>
      ${decisions.map(d => `<li><strong>${d.id || 'DEC'}:</strong> ${d.statement || d.text}${d.conditions ? ` <em>(Conditional: ${d.conditions})</em>` : ''}${d.source_quote ? `<div class="quote">“${d.source_quote}”</div>` : ''}</li>`).join('')}
    </ul>
  </div>` : ''}

  ${actions.length ? `
  <div class="section">
    <h2>Actions</h2>
    <table>
      <thead>
        <tr><th>ID</th><th>Action</th><th>Owner</th><th>Due</th></tr>
      </thead>
      <tbody>
        ${actions.map(a => `<tr><td>${a.id || 'ACT'}</td><td>${a.task || a.text}${a.source_quote ? `<div class="quote">“${a.source_quote}”</div>` : ''}</td><td>${a.owner || 'Not named'}</td><td>${a.due_date || a.due || 'Date to be agreed'}</td></tr>`).join('')}
      </tbody>
    </table>
  </div>` : ''}

  ${risks.length ? `
  <div class="section">
    <h2>Risks (Internal)</h2>
    <ul>
      ${risks.map(r => `<li><strong>${r.id || 'RSK'}:</strong> ${r.risk || r.text} <em>(${ratingLabel(r.rating)})</em>${r.source_quote ? `<div class="quote">“${r.source_quote}”</div>` : ''}</li>`).join('')}
    </ul>
  </div>` : ''}

  ${openQuestions.length ? `
  <div class="section">
    <h2>Open Questions</h2>
    <ul>
      ${openQuestions.map(q => `<li><strong>${q.id || 'Q'}:</strong> ${q.question || q.text}${q.raised_by ? ` <em>(Raised by ${q.raised_by})</em>` : ''}${q.source_quote ? `<div class="quote">“${q.source_quote}”</div>` : ''}</li>`).join('')}
    </ul>
  </div>` : ''}

  ${insights.length ? `
  <div class="section">
    <h2>Insights (Internal)</h2>
    <ul>
      ${insights.map(ins => `<li><span class="badge">${ins.kind}</span> <strong>${ins.who}:</strong> ${ins.insight}${ins.source_quote ? `<div class="quote">“${ins.source_quote}”</div>` : ''}</li>`).join('')}
    </ul>
  </div>` : ''}

  ${stv.length ? `
  <div class="section">
    <h2>Statements to Verify (Internal)</h2>
    <ul>
      ${stv.map(s => `<li><strong>${s.said_by}:</strong> “${s.statement}” <em>(${s.why_check})</em>${s.source_quote ? `<div class="quote">“${s.source_quote}”</div>` : ''}</li>`).join('')}
    </ul>
  </div>` : ''}

  ${nextMeeting && (nextMeeting.date || nextMeeting.summary) ? `
  <div class="section">
    <h2>Next Meeting</h2>
    <p><strong>Date:</strong> ${nextMeeting.date || 'To be scheduled'} ${nextMeeting.time ? `at ${nextMeeting.time}` : ''}</p>
    ${nextMeeting.summary ? `<p><strong>Focus:</strong> ${nextMeeting.summary}</p>` : ''}
  </div>` : ''}

  <div class="footer">
    Draft record for review. Outcomes have not been confirmed by a person.
    <div class="confidential">Commercial in confidence</div>
    ${hasThirdParty ? `<div class="disclaimer">Third-party trademarks and product names are referenced for context only and imply no endorsement or affiliation.</div>` : ''}
  </div>
</body>
</html>`;
}

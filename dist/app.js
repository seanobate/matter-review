import {enhanceControls} from './controls.mjs?v=35a06aadfe';
import {selectDocuments} from './library.mjs?v=f2f7e28472';
import {createBillBrowser} from './bills.mjs?v=876bf79348';
import {bindFileDrop,catalogFrom,editChoice,mergeCatalogs,readTextFile,sampleOrigins} from './intake.mjs?v=3b9af642a7';
import {extract} from './extract.mjs?v=2';
import {maxModelText} from './model-validation.mjs';
import {categories,dateGap,normalizeDocument,missingFields,findConflicts,validateBackup,matterNames,isApproved} from './review-model.mjs?v=0930e38fcc';
const $ = id => document.getElementById(id);
const key = 'cen4010-matter-review-v1';
const practice = new URLSearchParams(location.search).has('practice');
// A replay has its own tab session, including backup restore and removal.
function reviewStore() { return practice ? sessionStorage : localStorage; }
$('practice-note').hidden = !practice;
let state = {reviews:[], current:null};
let storageAvailable = true;
let analyzing = false;
let browserWorker;
const mismatchText = `FICTIONAL MEDICAL BILL
Matter: PI-9999
Patient: Jordan Ellis
Provider:
Amount: $85.00
Treatment date:
All names and details are fictional. Empty fields require manual review.`;
const modes = {
  'browser-ai': {engine:'browser-ai-v1', name:'Browser AI · MiniLM', caption:'Browser AI runs locally. First use downloads about 36\u00a0MB.'},
  'rules': {engine:'pattern-based', name:'Rules', caption:'Rules match standard field labels in the document.'},
  // A fresh analysis must not reopen an older Mac review with an omitted ID.
  'ai': {engine:'on-device-v2', name:'On-device AI · Apple', caption:'Apple Intelligence runs locally on this Mac.'}
};

function engineName(review) {
  if (review.engine === 'on-device') return 'On-device AI · Apple (earlier version)';
  if (!review.engine) return modes.rules.name;
  return Object.values(modes).find(mode => mode.engine === review.engine)?.name || 'Earlier extraction';
}

try { const saved=JSON.parse(reviewStore().getItem(key)); if(saved) { validateBackup(saved); state=saved; } } catch { storageAvailable=false; }
let workArea = current() && location.hash ? 'editor' : 'home';
let editingSource = !current();
// Undefined selects the first pending field. Null records an intentional collapse.
let selectedFact;
let jumpedToSource = false;
let returnToReview = null;

// Decisions are saved in the review. This temporary notification is never
// the only place to find a status or a validation error.
const feedback = $('feedback');
let feedbackTimer, feedbackFocus;
function dismissFeedback() {
  if (feedback.hidden) return;
  clearTimeout(feedbackTimer);
  if (feedback.contains(document.activeElement)) {
    (feedbackFocus?.isConnected ? feedbackFocus : $('workspace-main')).focus({preventScroll:true});
  }
  feedback.hidden = true;
  $('shell').classList.remove('feedback-caption');
  $('feedback-live').textContent = '';
}
function timeFeedback() {
  clearTimeout(feedbackTimer);
  if (!feedback.hidden && !document.hidden && !feedback.matches(':hover,:focus-within')) {
    feedbackTimer = setTimeout(dismissFeedback, 6000);
  }
}
// Dock at a viewport edge without moving the page or covering a control,
// warning or source. If there is no room, retain the inline and spoken status.
function placeFeedback() {
  if (feedback.hidden) return;
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const w = feedback.offsetWidth, h = feedback.offsetHeight, gap = 10;
  const boxes = Array.from($('shell').querySelectorAll(
    'a, button, input, select, textarea, label, summary, h1, .panel-heading, .date-comparison,' +
    '.alert, #message, #analysis-status, .paper, .mobile-excerpt, .queue-heading, .queue-error, .queue-help'
  )).filter(el => !feedback.contains(el) && el.checkVisibility?.() !== false).map(el => el.getBoundingClientRect())
    .filter(r => r.width && r.height && r.bottom > 0 && r.top < height);
  const bottom = height - h - gap;
  const edge = y => Math.min(bottom - y, y - gap);
  const rows = [bottom, gap, ...boxes.flatMap(r => [r.top - h - 2, r.bottom + 2])]
    .sort((a, b) => edge(a) - edge(b));
  for (const y of rows) {
    if (y < gap || y + h > height - gap) continue;
    for (const x of [gap, width - w - gap]) {
      const overlaps = r => x < r.right && x + w > r.left && y < r.bottom && y + h > r.top;
      if (boxes.some(overlaps)) continue;
      // Borrow the caption space on a tight screen without shifting anything.
      const caption = document.querySelector('.view:not([hidden]) .page-header p');
      $('shell').classList.toggle('feedback-caption', !!caption && overlaps(caption.getBoundingClientRect()));
      feedback.style.left = x + 'px';
      feedback.style.top = y + 'px';
      feedback.style.visibility = 'visible';
      return;
    }
  }
  feedback.style.visibility = 'hidden';
  $('shell').classList.remove('feedback-caption');
}
function notify(text, tone) {
  const icons = {approved:'check2', followup:'flag', blocked:'shield-exclamation', rejected:'x-lg'};
  $('feedback-icon').replaceChildren(recordIcon(icons[tone]));
  $('feedback-text').textContent = text;
  // A blocked action is already announced by the persistent inline error.
  $('feedback-live').textContent = tone === 'blocked' ? '' : text;
  feedback.dataset.tone = tone;
  feedback.hidden = false;
  placeFeedback();
  timeFeedback();
}
$('feedback-dismiss').append(recordIcon('x-lg'));
$('feedback-dismiss').onclick = dismissFeedback;
feedback.onfocusin = event => { feedbackFocus = event.relatedTarget; clearTimeout(feedbackTimer); };
feedback.onfocusout = () => requestAnimationFrame(timeFeedback);
feedback.onpointerenter = () => clearTimeout(feedbackTimer);
feedback.onpointerleave = timeFeedback;
document.addEventListener('visibilitychange', timeFeedback);
document.addEventListener('click', event => {
  if (!feedback.contains(event.target)) dismissFeedback();
}, true);
document.addEventListener('keydown', event => { if (event.key === 'Escape') dismissFeedback(); });
window.addEventListener('hashchange', dismissFeedback);
window.addEventListener('resize', placeFeedback);
window.addEventListener('scroll', placeFeedback);
document.addEventListener('animationend', placeFeedback);

function message(text, blocked = false) {
  $('message').classList.toggle('blocked', blocked);
  $('message').textContent = text;
  if (text) dismissFeedback();
  else if (!feedback.hidden) requestAnimationFrame(placeFeedback);
}
function save() {
  try { reviewStore().setItem(key,JSON.stringify(state)); storageAvailable=true; }
  catch { storageAvailable=false; message('Browser storage is unavailable or full. Export your review to keep your work.'); }
}
function node(tag,text,className) { const el=document.createElement(tag); el.textContent=text; if(className) el.className=className; return el; }
function button(text,action,className) { const el=node('button',text,className); el.type='button'; el.onclick=action; return el; }
function table(headers, rows) {
  const grid = node('table', '');
  const head = grid.createTHead().insertRow();
  for (const title of headers) {
    const heading = node('th', title);
    heading.scope = 'col';
    head.append(heading);
  }
  const body = grid.createTBody();
  for (const row of rows) {
    const entry = body.insertRow();
    row.forEach((value, index) => {
      const cell = entry.insertCell();
      cell.dataset.label = headers[index];
      cell.textContent = value;
    });
  }
  return grid;
}
function current() {
  if (state.current) state.current = state.reviews.find(review => review.id === state.current.id) || null;
  return state.current;
}
function log(review,action,detail) { review.history.push({at:new Date().toISOString(),reviewer:$('reviewer').value.trim(),action,detail}); }
function reviewerPresent() {
  if ($('reviewer').value.trim()) return true;
  $('settings-toggle').open = true;
  message('Enter a reviewer name to record this action.');
  $('reviewer').focus();
  return false;
}

function decide(review, fact, status, input) {
  if (!reviewerPresent()) return;
  if ($('document').value !== review.text || $('matter').value !== review.matter) {
    message('Analyze the edited document before reviewing its details.');
    return;
  }
  if (status === 'Approved' && review.matterConfirmed === false) {
    message('Approval blocked. Check the case ID before confirming.', true);
    const notice = $('warnings').querySelector('.case-warning strong');
    notice.textContent = fact.label + ' was not approved · Check the case ID';
    notice.tabIndex = -1;
    notice.focus();
    notify('Approval blocked', 'blocked');
    return;
  }
  if (status === 'Approved' && !input.value.trim()) {
    message('Enter a value or reject this suggestion.');
    input.focus();
    return;
  }
  fact.value = input.value.trim() || fact.value;
  fact.status = status === 'Approved' && fact.original !== fact.value ? 'Corrected' : status;
  if (status === 'Escalated') {
    review.tasks ||= [];
    if (!review.tasks.some(task => task.factId === fact.id && task.status === 'Open')) {
      review.tasks.push({id:crypto.randomUUID(), factId:fact.id, title:`Review ${fact.label}: ${fact.value}`, owner:'', due:'', notes:'', status:'Open', createdAt:new Date().toISOString()});
    }
  }
  fact.reviewer = $('reviewer').value.trim();
  fact.reviewedAt = new Date().toISOString();
  log(review, fact.status, `${fact.label}: ${fact.original} → ${fact.value}`);
  save();
  render();
  const row = [...$('facts').children].find(item => item.dataset.factId === fact.id);
  row?.querySelector('.badge')?.classList.add('just-decided');
  row?.querySelector(`[data-decision="${status}"]`)?.focus({preventScroll:true});
  if (storageAvailable) message('');
  row?.querySelector('.review-next')?.scrollIntoView({block:'nearest'});
  return true;
}

function optionalText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function renderReader(review) {
  const reader = $('source-reader');
  const text = $('document').value;
  const readMode = !editingSource && Boolean(text);
  $('document').hidden = readMode;
  reader.hidden = !readMode;
  $('edit-source').hidden = !text;
  const mode = modes[$('engine').value];
  const canAnalyze = !readMode || !review || review.text !== text || engineName(review) !== mode.name;
  $('mode-options').hidden = !canAnalyze;
  $('analyze').parentElement.hidden = !canAnalyze;
  $('review-editor').classList.toggle('intake-only', !review);
  $('review-editor').classList.toggle('reading', readMode && !!review);
  $('edit-source').textContent = readMode ? 'Edit text' : 'Read source';

  $('review-editor').classList.toggle('earlier', !!returnToReview);
  if ($('back-to-field')) {
    const field = review?.facts.find(fact => fact.id === selectedFact);
    $('back-to-field').hidden = !readMode || !jumpedToSource || !field;
    if (field) $('back-to-field').replaceChildren(recordIcon('arrow-left'), 'Back to ' + field.label);
  }
  reader.replaceChildren();
  if (!readMode) return;
  // Use text nodes for every part of an uploaded file, including the source mark.
  if (text.length > 24000) {
    reader.textContent = text;
  } else {
    const lines = text.split('\n');
    for (const [index, line] of lines.entries()) {
      const element = node('span', '', 'source-line');
      const label = /^([\w ][\w .#/-]{0,32}:)(?=\s)/.exec(line)?.[0];
      if (label) {
        element.append(node('span', label, 'source-label'), line.slice(label.length));
      } else {
        element.textContent = line;
        if (index === 0 && line.trim() && line.length < 100) element.classList.add('source-title');
      }
      reader.append(element);
      if (index < lines.length - 1) reader.append('\n');
    }
  }
  const matched = review?.text === text && review.facts.find(fact => fact.id === selectedFact);
  if (!matched || !matched.source.length) return;
  const nodes = document.createTreeWalker(reader, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const end = matched.offset + matched.source.length;
  let offset = 0;
  for (let part = nodes.nextNode(); part; part = nodes.nextNode()) {
    const next = offset + part.length;
    if (offset <= matched.offset && matched.offset < next) range.setStart(part, matched.offset - offset);
    if (offset < end && end <= next) {
      range.setEnd(part, end - offset);
      const mark = node('mark', '', 'source-highlight');
      mark.append(range.extractContents());
      range.insertNode(mark);
      // Keep the quote visible inside longer documents without moving field focus.
      const quoteTop = mark.getBoundingClientRect().top - reader.getBoundingClientRect().top;
      if (quoteTop < 0 || quoteTop + mark.offsetHeight > reader.clientHeight) {
        reader.scrollTop += quoteTop - reader.clientHeight / 3;
      }
      break;
    }
    offset = next;
  }
}

// Show both values at once. The gap follows the editable value and never changes a decision.
function dateComparison(input, label, other) {
  const panel = node('div', '', 'date-comparison');
  const earlier = state.reviews.find(r => r.id === other.documentId);
  const approved = button('', () => showSource(earlier, other), 'earlier-source approved-date');
  approved.title = other.source;
  const caption = node('span', 'Earlier source');
  caption.append(recordIcon('arrow-right'));
  approved.append(node('span', 'Approved earlier'), node('b', other.value), caption);
  const suggested = node('div', '', 'current-date');
  const edit = node('label', 'Edit date');
  edit.htmlFor = input.id;
  edit.prepend(recordIcon('pencil-square'));
  label.textContent = 'This review';
  suggested.append(label, input, edit);

  const gap = node('strong', '');
  const notice = node('div', '', 'date-note');
  const hint = node('span', 'These could be separate visits.');
  notice.append(recordIcon('calendar3'), gap, hint);
  function updateGap() {
    const value = input.value.trim();
    const count = dateGap(value, other.value);
    const different = value && value !== other.value;
    gap.textContent = !value ? 'Enter a date' : !different ? 'Same value'
      : count === null ? 'Compare dates' : count === 1 ? '1 day apart' : count + ' days apart';
    hint.textContent = different ? 'These could be separate visits.' : 'Check against the original text.';
  }
  input.addEventListener('input', updateGap);
  updateGap();
  panel.append(approved, suggested, notice);
  return panel;
}

function renderField(review, fact, index, kind) {
  const item = node('details', '', 'fact field-row list-group-item');
  item.name = 'review-fields';
  item.dataset.factId = fact.id;
  item.dataset.label = fact.label;
  item.open = selectedFact === fact.id;
  const summary = node('summary', '', 'field-summary');
  const summaryText = node('span', '', 'field-summary-text');
  summaryText.append(node('span', fact.label, 'field-name'), node('span', fact.value, 'field-summary-value'));
  const badge = node('span', fact.status === 'Escalated' ? 'Flagged' : fact.status, 'badge');
  badge.dataset.status = fact.status;
  if (isApproved(fact)) badge.prepend(recordIcon('check2'));
  else if (fact.status === 'Escalated') badge.prepend(recordIcon('flag'));
  const prior = findConflicts(review, fact, state.reviews);
  if (prior.length) summaryText.append(node('span', 'Different from approved value', 'field-warning'));
  const chevron = node('span', '', 'field-chevron');
  chevron.setAttribute('aria-hidden', 'true');
  summary.append(summaryText, badge, chevron);
  item.append(summary);
  summary.addEventListener('click', event => {
    event.preventDefault();
    selectedFact = item.open ? null : fact.id;
    if (selectedFact && $('document').value === review.text) editingSource = false;
    jumpedToSource = false;
    renderSelection();
    renderMode();
    renderReader(review);
  });
  const body = node('div', '', 'field-body');
  if (review.engine === modes.ai.engine && fact.label === 'Matter ID') {
    body.append(node('p', 'The app read this ID directly from the labeled source line.', 'muted'));
  }
  const input = node('input', '', 'field-value');
  input.value = fact.value;
  input.id = `value-${index}`;
  input.setAttribute('aria-label', fact.label);
  const label = node('label', 'Edit before approving (optional)', 'field-edit-label');
  label.htmlFor = input.id;
  const excerpt = node('blockquote', fact.source, 'mobile-excerpt');
  excerpt.prepend(node('span', 'Original text'));
  body.append(excerpt);
  const pair = fact.label === 'Treatment date' && prior.length === 1;
  if (pair) body.append(dateComparison(input, label, prior[0]));
  else body.append(label, input);

  if (prior.length && !pair) {
    const flag = node('div', '', 'alert comparison');
    flag.append(node('strong', fact.label === 'Treatment date' ? 'The dates differ' : 'The values differ'));
    if (fact.label === 'Treatment date') flag.append(node('p','These could be separate visits. Flag the date if you’re unsure.'));
    for (const other of prior.slice(0, 5)) {
      const earlier = state.reviews.find(document => document.id === other.documentId);
      flag.append(node('div', 'Previously approved: ' + other.value));
      const link = button(`Earlier source · ${other.source}`, () => showSource(earlier, other), 'source earlier-source');
      flag.append(link);
    }
    body.append(flag);
  }
  const tools = node('div', '', 'field-tools');
  const source = button('View source', () => showSource(review, fact), 'source');
  source.title = fact.source;
  source.setAttribute('aria-label', `View source for ${fact.label}`);
  source.setAttribute('aria-controls', 'source-reader');
  const actions = node('div', '', 'actions');
  const compare = kind === 'therapy' && fact.label === 'Treatment date' && !isApproved(fact) && !returnToReview;
  const needsCheck = prior.length && !isApproved(fact);
  const choices = [
    [compare ? 'Approve date & compare' : 'Approve', 'Approved', 'check2'],
    ['Flag for follow-up', 'Escalated', 'flag'],
    ['Reject', 'Rejected', 'x-lg']
  ];
  for (const [name, status, icon] of choices) {
    if (status === 'Escalated' && fact.status === 'Escalated') continue;
    const preferred = fact.status !== 'Pending Review' ? null : needsCheck ? 'Escalated' : 'Approved';
    const action = button(name, () => {
      if (!decide(review, fact, status, input)) return;
      if (compare && status === 'Approved' && storageAvailable) sample(true);
      if (status === 'Escalated') {
        const task = review.tasks.find(t => t.factId === fact.id && t.status === 'Open');
        showView('follow-up');
        history.pushState(null, '', '#follow-up');
        if (storageAvailable) message('');
        const target = [...$('tasks').querySelectorAll('[data-task-id]')].find(t => t.dataset.taskId === task.id);
        target?.focus({preventScroll:true});
        window.scrollTo(0, 0);
        if (target && target.getBoundingClientRect().top > 320) target.scrollIntoView({block:'start'});
      }
      if (storageAvailable) {
        const label = compare && status === 'Approved' ? 'Therapy bill date' : fact.label;
        if (status === 'Escalated') notify(`${label} flagged`, 'followup');
        else notify(`${label} ${fact.status.toLowerCase()}`, status === 'Approved' ? 'approved' : 'rejected');
      }
    }, 'btn' + (status === preferred ? ' primary' : ''));
    action.prepend(recordIcon(icon));
    action.dataset.decision = status;
    action.setAttribute('aria-label', compare && status === 'Approved' ? name : `${name} ${fact.label}`);
    actions.append(action);
  }
  tools.append(source, actions);
  body.append(tools);
  const next = node('div', '', 'review-next');
  if (fact.status === 'Escalated') {
    const queue = node('a', 'Open follow-ups');
    queue.href = '#follow-up';
    queue.prepend(recordIcon('flag'));
    next.append(queue);
  } else if (kind && fact.label === 'Treatment date' && !returnToReview) {
    if (kind === 'therapy' && isApproved(fact)) {
      next.append(button('Compare follow-up bill', () => sample(true), 'quiet'));
    } else if (kind === 'follow-up' && !prior.length) {
      next.append(node('p', 'The comparison uses approved dates from other bills.'), button('Open therapy bill', () => sample(), 'quiet'));
    }
  }
  if (next.childElementCount) body.append(next);
  item.append(body);
  return item;
}

function renderSelection() {
  for (const row of $('facts').querySelectorAll('.field-row')) {
    row.open = row.dataset.factId === selectedFact;
    const selected = row.open && !editingSource;
    row.classList.toggle('is-selected', selected);
    row.querySelector('.field-tools .source').setAttribute('aria-pressed', String(selected));
  }
}

// Cancel and Escape leave the approval block in place. An override never decides a field.
function requestCaseConfirmation(review, sourceIds) {
  if (!reviewerPresent()) return;
  if ($('document').value !== review.text) {
    message('Analyze the edited document before confirming.');
    return;
  }
  const dialog = $('case-check');
  $('case-check-summary').textContent = `Selected case: ${review.matter} · ${matterNames[review.matter]}\nOn document: ${sourceIds}`;
  $('case-check-confirm').textContent = 'Confirm ' + review.matter;
  dialog.returnValue = 'cancel';
  dialog.onclose = () => {
    if (dialog.returnValue !== 'confirm' || current() !== review || $('review').hidden
      || $('matter').value !== review.matter || $('document').value !== review.text || !reviewerPresent()) return;
    review.matterConfirmed = true;
    log(review, 'Matter confirmed', review.matter);
    save();
    render();
    if (storageAvailable) message('Case confirmed. Field decisions are unchanged.');
    ($('facts').querySelector('[open] summary') || $('source-reader')).focus();
  };
  dialog.showModal();
}

function render() {
  const review = current();
  const matter = $('matter').value;
  const reviews = state.reviews.filter(document => document.matter === matter);
  const openTasks = reviews.flatMap(document => document.tasks || []).filter(task => task.status === 'Open');
  const facts = review?.facts || [];
  const kind = sampleKind(review);
  const date = kind && facts.find(fact => fact.label === 'Treatment date');
  const focusFact = date || (review?.text === mismatchText && facts.find(fact => fact.label === 'Amount'));
  if (selectedFact === undefined && facts.length) {
    selectedFact = (focusFact || facts.find(fact => fact.status === 'Pending Review') || facts[0]).id;
  }
  const pending = facts.filter(fact => fact.status === 'Pending Review').length;
  const reviewed = facts.length - pending;
  $('intake-home').hidden = workArea !== 'home';
  $('review-editor').hidden = workArea !== 'editor';
  $('review-editor').classList.toggle('sample-review', Boolean(date));
  $('sample-matter-note').hidden = matter === 'PI-1042';
  $('mismatch').closest('section').hidden = matter !== 'PI-1042';
  $('print-matter').textContent = matter + ' · ' + matterNames[matter];
  optionalText('nav-saved-count', reviews.length || '');
  optionalText('nav-tasks-count', openTasks.length || '');
  $('document-title').textContent = $('filename').value.trim() || (review ? 'Pasted document' : 'Untitled document');
  $('source-category').textContent = $('category').value || review?.category || '';
  renderMode();
  $('metadata').textContent = review ? `Received ${new Date(review.createdAt).toLocaleDateString()} · ${review.uploader || 'Uploader unrecorded'}${review.origin ? ' · ' + review.origin : ''}` : '';
  $('progress-label').textContent = `${reviewed} of ${facts.length} reviewed`;
  $('review-progress').max = facts.length || 1;
  $('review-progress').value = reviewed;
  $('count').textContent = review ? `${pending} pending` : '';
  renderReader(review);
  const toggle = $('extra-fields');
  const expanded = toggle.dataset.review === review?.id && toggle.getAttribute('aria-expanded') === 'true';
  toggle.hidden = !focusFact || facts.length < 2;
  toggle.dataset.review = review?.id || '';
  function showOthers(show) {
    toggle.setAttribute('aria-expanded', String(show));
    toggle.textContent = show ? 'Hide other details' : 'Show ' + (facts.length - 1) + ' other details';
    $('facts').classList.toggle('focus-one', !show && !toggle.hidden);
  }
  showOthers(expanded || (!!selectedFact && selectedFact !== focusFact?.id));
  toggle.onclick = () => {
    const expand = toggle.getAttribute('aria-expanded') !== 'true';
    showOthers(expand);
    if (!expand) {
      selectedFact = focusFact.id;
      renderSelection();
      renderReader(review);
    } else {
      $('facts').children[1]?.querySelector('summary')?.focus();
    }
  };
  $('facts').replaceChildren();
  $('warnings').replaceChildren();
  if (!review) {
    $('facts').append(node('p', 'Analyze the document to see its suggested details here.', 'empty'));
  } else {
    if (review.matterConfirmed === false) {
      const ids = facts.filter(fact => fact.label === 'Matter ID').map(fact => fact.original);
      const quotedIds = review.text.match(/\bPI-\d{4}\b/g) || [];
      const match = [...new Set([...ids, ...quotedIds])].join(', ') || 'none found';
      const warning = node('div', '', 'alert case-warning');
      const identifiers = node('div', '', 'case-ids');
      for (const [name, value] of [['On document', match], ['Selected case', review.matter]]) {
        const id = node('div', name);
        id.append(node('b', value));
        identifiers.append(id);
      }
      warning.append(recordIcon('shield-exclamation'), node('strong', 'Approval blocked · Check the case ID'),
        identifiers,
        node('p', 'Only confirm if you know this document belongs to the selected case.'));
      if (review.engine === modes.ai.engine && !ids.length) {
        warning.append(node('p', 'No single labeled matter ID could be verified. Check the source before confirming.'));
      }
      const confirmCase = button('Confirm selected case', () => requestCaseConfirmation(review, match));
      confirmCase.setAttribute('aria-haspopup', 'dialog');
      warning.append(confirmCase);
      $('warnings').append(warning);
    }
    if (reviews.some(document => document.id !== review.id && document.text === review.text)) {
      $('warnings').append(node('div', 'Possible duplicate. An identical document exists in this matter.', 'alert'));
    }
    const missing = missingFields(review);
    if (missing.length) $('warnings').append(node('div', `Missing: ${missing.join(', ')}. Check the original text.`, 'alert'));
    if (!facts.length) $('facts').append(node('p', 'No supported fields found. Read the source manually or check labels such as Provider, Treatment date, and Amount.', 'empty'));
    const fields = document.createDocumentFragment();
    // Feature the date in the sample workflow without reordering the stored evidence.
    const ordered = focusFact ? [focusFact, ...facts.filter(fact => fact !== focusFact)] : facts;
    ordered.forEach((fact, index) => fields.append(renderField(review, fact, index, kind)));
    $('facts').append(fields);
    renderSelection();
  }
  renderLibrary(reviews);
  renderTasks(reviews);
  renderRecord(reviews);
  updateBack();
  enhanceControls();
}

// Back stays inside this workspace. Reviews are looked up by ID when returning
// so an earlier screen cannot rewind a saved approval or task decision.
const trail = [];
const sectionName = {review:'Document review', saved:'Saved documents', 'follow-up':'Follow-ups', approved:'Approved record'};
const views = [...document.querySelectorAll('.view')];
const viewLinks = [...document.querySelectorAll('[data-view]')];
function visiblePage() { return views.find(view => !view.hidden)?.id || 'review'; }
function rememberPage() {
  const view = visiblePage();
  const loc = { view, matter:$('matter').value, y:window.scrollY };
  if (view === 'review') {
    loc.area = workArea;
    if (workArea === 'editor') {
      const r = current();
      loc.id = r?.id;
      loc.fact = selectedFact;
      loc.earlier = returnToReview;
      loc.edit = editingSource;
      loc.name = r?.filename || 'New document';
      loc.details = $('intake-details').open;
      if (!r || editingSource) loc.draft = {
        text:$('document').value, filename:$('filename').value, category:$('category').value,
        origin:$('origin').value, confirmed:$('fictional').checked
      };
    }
  }
  const prev = trail.at(-1);
  if (prev && prev.view === loc.view && prev.area === loc.area && prev.id === loc.id && prev.fact === loc.fact) trail.pop();
  trail.push(loc);
  if (trail.length > 20) trail.shift();
}
function updateBack() {
  const page = visiblePage();
  const loc = trail.at(-1);
  const inCalendar = page === 'review' && workArea === 'home' && $('bill-calendar-toggle').getAttribute('aria-pressed') === 'true';
  const selectedDay = inCalendar && !$('bill-calendar').hidden && $('bill-days').querySelector('[aria-pressed="true"]');
  const compare = page === 'review' && workArea === 'editor' && !!returnToReview;
  $('back-to-review').hidden = !compare;
  $('workspace-back').hidden = compare;
  $('back-nav').hidden = !inCalendar && !compare && !loc && page === 'review' && workArea === 'home';
  const name = inCalendar ? (selectedDay ? 'whole month' : 'bill list') : loc?.name || sectionName[loc?.view || 'review'];
  $('workspace-back').lastElementChild.textContent = 'Back to ' + name;
  $('workspace-back').title = 'Back to ' + name;
}
function returnPage() {
  if (analyzing) return;
  resetFeedback();
  if (visiblePage() === 'review' && workArea === 'home' && $('bill-calendar-toggle').getAttribute('aria-pressed') === 'true') {
    const day = !$('bill-calendar').hidden && $('bill-days').querySelector('[aria-pressed="true"]');
    if (day) day.click();
    else { $('bill-list-toggle').click(); $('bill-list-toggle').focus(); }
    return;
  }
  const loc = trail.pop() || {view:'review', area:'home'};
  if (loc.view === 'review') {
    showView('review', false);
    const r = loc.id && state.reviews.find(d => d.id === loc.id && d.matter === $('matter').value);
    const area = loc.area === 'editor' && (r || loc.draft) ? 'editor' : 'home';
    prepareDocument(area, false);
    state.current = r || null;
    selectedFact = loc.fact;
    editingSource = loc.edit ?? true;
    returnToReview = loc.earlier || null;
    if (r) restore();
    if (area === 'editor' && loc.draft) {
      $('document').value = loc.draft.text;
      $('filename').value = loc.draft.filename;
      restoreIntakeDraft(loc.draft);
      $('fictional').checked = loc.draft.confirmed;
    }
    $('intake-details').open = area === 'editor' && !!loc.details;
    save();
    render();
  }
  showView(loc.view, false);
  history.replaceState(null, '', '#' + loc.view);
  if (storageAvailable) message('');
  $('workspace-main').focus({preventScroll:true});
  window.scrollTo(0, loc.y || 0);
}
$('workspace-back').onclick = returnPage;
$('bill-browser').addEventListener('bill-view-change', updateBack);
function showView(viewName, remember = true) {
  const active = views.find(view => view.id === viewName) || $('review');
  if (remember && active.id !== visiblePage()) rememberPage();
  for (const view of views) view.hidden = view !== active;
  for (const link of viewLinks) {
    if (link.dataset.view === active.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  updateBack();
}

window.addEventListener('hashchange', () => {
  if (analyzing && !$('cancel-browser').hidden) $('cancel-browser').click();
  if (storageAvailable) message('');
  showView(location.hash.slice(1));
  window.scrollTo(0, 0);
});
showView(location.hash.slice(1), false);

document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  $('workspace-main').focus();
  $('workspace-main').scrollIntoView({block:'start'});
});
const settings = $('settings-toggle');
document.addEventListener('pointerdown', event => {
  if (settings.open && !settings.contains(event.target)) settings.open = false;
});
settings.addEventListener('keydown', event => {
  if (event.key === 'Escape' && settings.open) {
    settings.open = false;
    settings.querySelector('summary').focus();
  }
});

function enterReview(remember = true) {
  if (!location.hash) history.replaceState(null, '', '#review');
  if ($('review').hidden) {
    showView('review', remember);
    history.pushState(null, '', '#review');
  }
}

function openReview(review, fieldId, previous = null, remember = true) {
  if (remember) rememberPage();
  resetFeedback();
  enterReview(false);
  state.current = review;
  $('fictional').checked = false;
  workArea = 'editor';
  editingSource = false;
  selectedFact = fieldId;
  jumpedToSource = false;
  returnToReview = previous;
  save();
  restore();
  message('Opened saved review.');
  focusReview();
}

function focusReview() {
  const sampleReview = $('review-editor').classList.contains('sample-review');
  if (sampleReview || current()?.text === mismatchText) {
    const summary = $('facts').querySelector('.field-row[open] summary');
    summary?.focus({preventScroll:true});
    if (matchMedia('(max-width:45rem)').matches) {
      if (summary?.closest('.field-row') === $('facts').firstElementChild) {
        $('review-title').scrollIntoView({block:'start'});
      } else summary?.scrollIntoView({block:'center'});
      return;
    }
  } else $('source-reader').focus({preventScroll:true});
  window.scrollTo(0, 0);
}

function showSource(review, fact) {
  if (!review) return;
  if (current() && $('document').value !== current().text) {
    message('Analyze the edited text before locating a source.');
    return;
  }
  if (current()?.id !== review.id) {
    const previous = {review:current(), fieldId:selectedFact};
    openReview(review, fact.id, previous);
  }
  selectedFact = fact.id;
  jumpedToSource = true;
  editingSource = false;
  renderReader(review);
  renderSelection();
  const reader = $('source-reader');
  reader.focus({preventScroll:true});
  reader.querySelector('mark')?.scrollIntoView({block:'nearest', inline:'nearest'});
  message(`Source highlighted for ${fact.label}.`);
}
function reviewPrompt(icon, heading, description) {
  const prompt = recordEmptyState(icon, heading, description);
  const review = node('a', 'Review a document', 'review-start');
  review.href = '#review';
  prompt.append(review);
  return prompt;
}

function renderRecord(reviews) {
  const list = node('ul', '', 'approved-list');
  for (const review of reviews) {
    for (const fact of review.facts.filter(isApproved)) {
      const row = node('li', '', 'approved-entry');
      const value = node('div', '', 'approved-detail');
      value.append(node('h2', fact.label), node('strong', fact.value));
      const decision = fact.reviewer ? `${fact.status} by ${fact.reviewer}` : fact.status;
      value.append(node('p', decision));
      const source = node('div', '', 'approved-evidence');
      const name = review.filename || 'Pasted document';
      const link = button(name, () => {
        openReview(review, fact.id);
        showSource(review, fact);
      }, 'approved-source');
      link.setAttribute('aria-label', `View source for ${fact.label} in ${name}`);
      link.prepend(recordIcon('file-earmark-text'));
      source.append(link, node('q', fact.source));
      row.append(value, source);
      list.append(row);
    }
  }
  $('record').replaceChildren(list.childElementCount ? list
    : reviewPrompt('journal-text', 'No approved details yet', 'Check a value against its source, then select Approve.'));
  $('record-mismatch').hidden = !list.childElementCount || $('matter').value !== 'PI-1042';
  $('print').hidden = !reviews.length;
  const history = reviews.flatMap(review => review.history.map(entry => ({review, entry})))
    .sort((a, b) => new Date(b.entry.at) - new Date(a.entry.at))
    .map(({review, entry}) => [
      new Date(entry.at).toLocaleString(), review.filename || 'Pasted document',
      entry.reviewer, entry.action, entry.detail
    ]);
  $('history').closest('details').hidden = !history.length;
  $('history').replaceChildren(table(['Time','Document','Reviewer','Action','Detail'], history));
}

function renderLibrary(reviews) {
  const query = $('search').value.toLowerCase().trim();
  const container = $('library');
  $('library-tools').hidden = !reviews.length;
  if (!reviews.length) {
    container.replaceChildren(reviewPrompt('folder2-open', 'No saved documents yet', 'Open a sample bill or review a fictional text file to save it here.'));
    return;
  }
  const filtered = selectDocuments(reviews, query, $('saved-filter').value, $('saved-sort').value);
  if (!filtered.length) {
    const empty = recordEmptyState('search', 'No matching documents', 'Change the filter or try a different search.');
    empty.append(button('Reset search and filter', () => {
      $('saved-filter').value = '';
      $('search').value = '';
      renderLibrary(reviews);
      $('search').focus();
    }, 'quiet'));
    container.replaceChildren(empty);
    return;
  }
  const list = node('ul', '', 'document-list');
  for (const review of filtered) {
    const row = node('li', '', 'document-row');
    const title = review.filename || review.text.split('\n').find(line => line.trim()) || 'Untitled document';
    const pending = review.facts.filter(fact => fact.status === 'Pending Review').length;
    const content = node('div', '', 'document-description');
    const heading = node('h2', title);
    const info = [review.category, engineName(review)];
    const received = new Date(review.createdAt);
    if (!Number.isNaN(received.getTime())) info.push(received.toLocaleDateString(undefined, {year:'numeric', month:'short', day:'numeric'}));
    if (review.id === state.current?.id) heading.append(' ', node('span', 'Current review', 'current-label'));
    content.append(heading, node('p', info.join(' · ')));
    const status = node('span', pending ? `${pending} pending` : review.facts.length ? 'Reviewed' : 'No suggestions', 'document-status');
    if (pending) status.classList.add('is-pending');
    const open = button('Open review', () => openReview(review), 'document-action');
    open.setAttribute('aria-label', `Open review for ${title}`);
    open.append(recordIcon('chevron-right'));
    row.append(recordIcon('file-earmark-text'), content, status, open);
    list.append(row);
  }
  container.replaceChildren(list);
}

function recordIcon(name) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('class', 'icon record-icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(namespace, 'use');
  use.setAttribute('href', `assets/icons.svg?v=e36787104f#${name}`);
  svg.append(use);
  return svg;
}

function recordEmptyState(icon, heading, description) {
  const section = node('section', '', 'record-empty');
  section.append(recordIcon(icon), node('h2', heading), node('p', description));
  return section;
}

// Keep unfinished form edits through opening a source or saving a different
// task. Only an explicit save or completion writes them to the review.
const taskDrafts = new WeakMap();

function taskFields(task) {
  const form = node('div', '', 'queue-fields');
  const draft = taskDrafts.get(task);
  function field(name, caption, tag, hint) {
    const group = node('div', '', `queue-${name}`);
    const label = node('label', caption);
    const control = node(tag, '');
    control.id = `${task.id}-${name}`;
    label.htmlFor = control.id;
    if (name === 'notes' || name === 'custom') {
      const star = node('span',' *','required-mark');
      star.setAttribute('aria-hidden','true');
      label.append(star);
    }
    const head = node('div', '', 'queue-label');
    head.append(label);
    if (hint) {
      const help = node('span', hint);
      help.id = `${control.id}-hint`;
      control.setAttribute('aria-describedby', help.id);
      head.append(help);
    }
    group.append(head, control);
    form.append(group);
    return control;
  }
  const owner = field('owner', 'Assigned to', 'select');
  owner.className = 'form-select';
  owner.add(new Option('Unassigned', ''));
  const names = new Set(['Demo Reviewer', 'Alex Rivera', 'Taylor Chen']);
  if (task.owner) names.add(task.owner);
  for (const name of names) owner.add(new Option(name, name));
  const custom = new Option('Enter a name…', 'custom');
  owner.add(custom);
  owner.value = draft?.owner ?? task.owner;
  if (draft?.custom) custom.selected = true;
  const name = field('custom', 'Assignee name', 'input');
  name.maxLength = 1000;
  name.placeholder = 'Fictional name';
  name.value = draft?.name ?? '';
  owner.parentElement.append(name.parentElement);
  name.parentElement.hidden = !custom.selected;
  name.required = custom.selected;
  const help = node('p', 'No one is notified.', 'queue-help');
  help.id = `${owner.id}-help`;
  owner.setAttribute('aria-describedby', help.id);
  owner.parentElement.append(help);
  owner.onchange = () => {
    name.parentElement.hidden = !custom.selected;
    name.required = custom.selected;
    if (custom.selected) name.focus();
  };
  const due = field('due', 'Due date', 'input', 'Optional');
  due.type = 'date';
  due.value = draft?.due ?? task.due;
  const notes = field('notes', 'Follow-up notes', 'textarea', 'Required to complete');
  // A draft can be saved without notes. Completion requires them.
  notes.required = task.status === 'Completed';
  notes.rows = 2;
  notes.maxLength = 1000;
  notes.placeholder = 'What did you check and what did you find?';
  notes.value = draft?.notes ?? task.notes;
  form.oninput = () => taskDrafts.set(task, {
    owner:owner.value, custom:custom.selected, name:name.value, due:due.value, notes:notes.value
  });
  return {form, owner, name, custom, due, notes};
}

function renderTasks(reviews) {
  const container = $('tasks');
  container.replaceChildren();
  const tasks = reviews.flatMap(review => (review.tasks || []).map(task => ({review, task})));
  if (!tasks.length) {
    container.append(recordEmptyState('flag', 'No follow-ups yet', 'Choose Flag for follow-up on any detail you want to check later.'));
    return;
  }
  tasks.sort((a, b) => Number(a.task.status === 'Completed') - Number(b.task.status === 'Completed'));
  for (const {review, task} of tasks) {
    const item = node('article', '', 'queue-item');
    item.dataset.taskId = task.id;
    item.tabIndex = -1;
    const completed = task.status === 'Completed';
    const heading = node('header', '', 'queue-heading');
    const title = node('h2', task.title.replace(/^Review /, ''), 'queue-title');
    title.id = `${task.id}-title`;
    item.setAttribute('aria-labelledby', title.id);
    const status = node('span', task.status, completed ? 'queue-state is-done' : 'queue-state');
    status.prepend(recordIcon(completed ? 'check2' : 'flag'));
    const source = button('Open source review', () => openReview(review, task.factId), 'queue-source');
    source.append(recordIcon('chevron-right'));
    const file = node('p', review.filename || review.category, 'queue-file');
    file.prepend(recordIcon('file-earmark-text'));
    heading.append(title, status, file, source);
    const {form, owner, name, custom, due, notes} = taskFields(task);
    const notice = node('p', completed ? 'Completing this task did not approve the field.'
      : 'Completing this task won’t approve the field.', 'queue-help');
    const error = node('p', '', 'queue-error');
    error.id = `${task.id}-error`;
    function invalid(control, explanation) {
      error.textContent = explanation;
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('aria-errormessage', error.id);
      message(explanation);
      control.focus();
      form.addEventListener('input', () => {
        control.removeAttribute('aria-invalid');
        control.removeAttribute('aria-errormessage');
        error.textContent = '';
        if (storageAvailable) message('');
      }, {once:true});
    }
    const update = complete => {
      if (!reviewerPresent()) return;
      if (custom.selected && !name.value.trim()) {
        return invalid(name, 'Enter a fictional name or choose Unassigned.');
      }
      if (!due.validity.valid) return invalid(due, 'Enter a complete, valid due date or clear the field.');
      if ((complete || completed) && !notes.value.trim()) {
        return invalid(notes, 'A completed follow-up needs a resolution note.');
      }
      task.owner = custom.selected ? name.value.trim() : owner.value;
      task.due = due.value;
      task.notes = notes.value.trim();
      if (complete) task.status = 'Completed';
      task.updatedAt = new Date().toISOString();
      log(review, complete ? 'Follow-up completed' : 'Follow-up updated', `${task.title} | Owner: ${task.owner || 'Unassigned'} | Due: ${task.due || 'Not set'} | ${task.notes}`);
      taskDrafts.delete(task);
      save();
      render();
      $(`${task.id}-${complete ? 'record' : 'save'}`)?.focus();
      if (storageAvailable) {
        message('');
        notify(complete ? 'Follow-up completed' : 'Follow-up saved', complete ? 'approved' : 'followup');
      }
    };
    const actions = node('div', '', 'queue-actions actions');
    const store = button('Save follow-up', () => update(false));
    store.id = `${task.id}-save`;
    actions.append(store);
    if (completed) {
      const record = node('a', 'View approved record', 'queue-record');
      record.href = '#approved';
      record.id = `${task.id}-record`;
      record.append(recordIcon('chevron-right'));
      actions.append(record);
    } else {
      actions.append(button('Mark completed', () => update(true), 'primary'));
    }
    item.append(heading, form, notice, error, actions);
    container.append(item);
  }
}
const updateLibrary = () => renderLibrary(state.reviews.filter(review => review.matter === $('matter').value));
$('search').oninput = updateLibrary;
$('saved-filter').onchange = updateLibrary;
$('saved-sort').onchange = updateLibrary;

function restore() {
  const review = current();
  if (review) {
    $('filename').value = review.filename || 'Pasted document'; $('document').value = review.text; $('matter').value = review.matter;
  }
  restoreIntakeDraft(review ? {origin:review.origin, category:review.categoryOverride === false ? '' : review.category} : readIntakeDraft());
  render();
}
const updateBillList = createBillBrowser($('bill-browser'), {
  icon: recordIcon,
  engineLabel: engineName,
  open(bill, fieldId) {
    if (bill.review) openReview(bill.review, fieldId);
    else if (bill.kind) sample(bill.kind === 'follow-up');
  }
});
function renderMode() {
  const mode = modes[$('engine').value];
  const review = workArea === 'home' ? null : current();
  $('mode-description').textContent = mode.caption;
  if (workArea === 'home') {
    const matter = $('matter').value;
    $('bill-engine').textContent = mode.name.split(' · ')[0];
    const samples = ['therapy','follow-up'].map((kind, i) => {
      const text = billText(Boolean(i), mode === modes['browser-ai']);
      return {kind, title:i ? 'Follow-up bill':'Therapy bill', provider:'Harbor Physical Therapy',
        amount:i ? '$425.00':'$325.00', source:i ? '2026-10-19':'2026-10-12',
        reviewId:savedDocument('PI-1042',mode.engine,text)?.id};
    });
    updateBillList(matter,state.reviews,samples);
    $('replay').hidden = !state.reviews.some(r=>r.matter===matter);
  }
  $('source-mode').textContent = review ? 'Results from ' + engineName(review) : '';
  $('ai-consent').hidden = mode === modes.rules;
  $('fictional').required = mode !== modes.rules;
  $('format-help').hidden = mode !== modes['browser-ai'] || !editingSource;
  let caption = mode.caption;
  if (review) {
    caption = engineName(review) === mode.name
      ? 'Open a field to check its source or correct its value.'
      : 'Viewing saved results. Choose Analyze document to run ' + mode.name + '.';
  }
  const kind = sampleKind(review);
  let title = workArea === 'home' ? 'Document review' : 'Add a document';
  if (review) {
    title = kind === 'therapy' ? 'Therapy bill' : kind === 'follow-up' ? 'Compare visit dates' : 'Review document';
    if (review.text === mismatchText) title = 'Case ID mismatch';
    if (returnToReview) title = 'Earlier source';
    if (engineName(review) === mode.name) {
      if (kind === 'therapy') caption = 'Check the highlighted line. Approving the date leaves the other details pending.';
      if (kind === 'follow-up') caption = 'Compare the date on this bill with earlier approvals.';
      if (kind === 'therapy' && review.facts.some(f => f.label === 'Treatment date' && isApproved(f))) {
        caption = 'This date is already approved. You can continue to the comparison.';
      }
      if (review.text === mismatchText) caption = review.matterConfirmed
        ? 'You confirmed the case on this saved example. The source ID is still PI-9999.'
        : 'Approval is blocked until the case ID is verified.';
    }
    if (editingSource) caption = 'If you edit the text, analyze it again to review the changes.';
    if (returnToReview) caption = 'This is the bill the earlier value came from.';
  }
  $('review').setAttribute('aria-labelledby', workArea === 'home' ? 'sample-heading' : 'review-title');
  $('review-title').textContent = title;
  $('review-caption').textContent = caption;
  $('header-new').hidden = workArea === 'home' || !review;
  $('review').classList.toggle('is-home', workArea === 'home');
}

function resetFeedback() {
  $('analysis-status').hidden = true;
  $('analysis-label').textContent = '';
  $('use-rules').hidden = true;
  $('cancel-browser').hidden = true;
}

function busy(active) {
  analyzing = active;
  $('engine').disabled = active;
  $('analyze').disabled = active;
  $('header-new').disabled = active;
  $('workspace-back').disabled = active;
  $('back-to-review').disabled = active;
  $('review-editor').inert = active;
  $('review-editor').setAttribute('aria-busy', String(active));
  $('analysis-status').classList.toggle('busy', active);
  $('analysis-meter').removeAttribute('value');
  $('analysis-detail').textContent = '';
}

function modelProgress({stage, received, total}) {
  const label = {
    start:'Starting Browser AI',
    download:'Downloading MiniLM',
    prepare:'Preparing MiniLM',
    match:'Matching field labels'
  }[stage];
  // Announce each stage once. Keep byte updates out of the live region.
  if ($('analysis-label').textContent !== label) $('analysis-label').textContent = label;
  const meter = $('analysis-meter');
  const detail = $('analysis-detail');
  const mb = bytes => (bytes/1000000).toFixed(1);
  if (received && total >= received) {
    meter.max = total;
    meter.value = received;
    detail.textContent = `Model file · ${mb(received)} of ${mb(total)} MB`;
  } else {
    meter.removeAttribute('value');
    detail.textContent = received ? `Model file · ${mb(received)} MB received` : 'Your document stays in this browser.';
  }
}

async function runBrowserModel(text) {
  if (!window.Worker || !window.WebAssembly) throw new Error('This browser cannot run Browser AI.');
  const loading = !browserWorker;
  browserWorker ||= new Worker(new URL('./browser-worker.mjs?v=7fa7ad364e', import.meta.url), {type:'module'});
  modelProgress({stage:loading ? 'start' : 'match'});
  $('cancel-browser').hidden = false;
  $('cancel-browser').focus({preventScroll:true});
  let timeout;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Browser AI could not load or run on this device.'));
      timeout = setTimeout(() => reject(new Error('Browser AI took too long to load or run.')), 120000);
      $('cancel-browser').onclick = () => reject(new Error('Browser AI canceled.'));
      browserWorker.onerror = fail;
      browserWorker.onmessageerror = fail;
      browserWorker.onmessage = ({data}) => {
        if (data.progress) modelProgress(data.progress);
        else if (data.result) resolve(data.result);
        else fail();
      };
      browserWorker.postMessage(text);
    });
  } catch (error) {
    browserWorker.terminate();
    browserWorker = null;
    throw error;
  } finally {
    clearTimeout(timeout);
    $('cancel-browser').onclick = null;
    $('cancel-browser').hidden = true;
    if (browserWorker) {
      browserWorker.onmessage = null;
      browserWorker.onmessageerror = null;
      browserWorker.onerror = null;
    }
  }
}

async function runAppleModel(text) {
  $('analysis-label').textContent = 'Extracting details';
  $('analysis-detail').textContent = 'Apple Intelligence is running on this Mac.';
  if (location.hostname !== '127.0.0.1') throw new Error('Apple AI requires the local app.');
  const response = await fetch('/api/extract', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({text,fictional:true})
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'On-device extraction failed.');
  return data;
}

function offerRules(reason) {
  $('analysis-status').hidden = false;
  $('analysis-label').textContent = reason;
  $('use-rules').hidden = false;
  $('analysis-status').scrollIntoView({block:'nearest'});
}

async function analyze() {
  if (analyzing) return;
  resetFeedback();
  const text = $('document').value;
  if (!text.trim()) { message('Load or paste a document first.'); return; }
  if (text.length > 1000000) { message('Please use a document under 1 MB.'); return; }
  if (!reviewerPresent()) return;
  const matter = $('matter').value;
  const filename = $('filename').value.trim() || 'Pasted document';
  const {origin,category:categoryChoice} = readIntakeDraft();
  const uploader = $('reviewer').value.trim();
  const mode = modes[$('engine').value];
  const engine = mode.engine;
  const existing = savedDocument(matter, engine, text);
  if (existing) {
    openReview(existing, undefined, null, false);
    message(sampleKind(existing) || existing.text === mismatchText
      ? 'Your previous decisions are saved. Continue where you left off.'
      : 'Duplicate detected. Opened the saved ' + mode.name + ' review.');
    return;
  }
  let result;
  if (mode === modes.rules) {
    result = extract(text);
  } else {
    if (!$('fictional').checked) {
      message('Confirm that the text is fictional before using AI.');
      $('fictional').focus();
      return;
    }
    if (text.length > maxModelText) {
      offerRules('AI supports up to 4,000 characters. Shorten the text or use Rules.');
      return;
    }
    const browserAI = mode === modes['browser-ai'];
    if (browserAI && text.split('\n').filter(line => line.includes(':')).length > 40) {
      offerRules('Browser AI supports up to 40 labeled lines. Shorten the text or use Rules.');
      return;
    }
    message('');
    const previous = current();
    busy(true);
    $('analysis-status').hidden = false;
    $('analysis-status').scrollIntoView({block:'nearest'});
    try {
      result = browserAI ? await runBrowserModel(text) : await runAppleModel(text);
    } catch (error) {
      busy(false);
      offerRules(error.message + ' Retry with Analyze document or use Rules.');
      if (!$('review').hidden) $('use-rules').focus({preventScroll:true});
      return;
    }
    busy(false);
    resetFeedback();
    if (text !== $('document').value || matter !== $('matter').value || previous !== current()
      || uploader !== $('reviewer').value.trim() || !$('fictional').checked) {
      message('The review changed during extraction. Analyze the current selection.');
      return;
    }
  }
  const ids = result.facts.filter(fact => fact.label === 'Matter ID');
  const matterConfirmed = ids.length > 0 && ids.every(fact => fact.value === matter)
    && [...text.matchAll(/\bPI-\d{4}\b/g)].every(match => match[0] === matter);
  const review = {
    filename, origin, uploader, engine, matterConfirmed, id:crypto.randomUUID(), matter, text,
    category:categoryChoice || result.category, detectedCategory:result.category, categoryOverride:Boolean(categoryChoice), createdAt:new Date().toISOString(),
    facts:result.facts.map(fact => ({...fact, original:fact.value})), history:[]
  };
  log(review, 'Analyzed', mode.name + ' · ' + review.facts.length + ' suggestions queued for human review.');
  state.reviews.push(review);
  state.current = review;
  workArea = 'editor';
  editingSource = false;
  selectedFact = undefined;
  jumpedToSource = false;
  returnToReview = null;
  restoreIntakeDraft({origin,category:categoryChoice});
  save();
  render();
  if (storageAvailable) message(review.facts.length ? '' : 'No supported fields found. Use one labeled value per line.');
  if (!$('review').hidden) focusReview();
}

function prepareDocument(area, remember = true) {
  if (remember && !(area === 'home' && workArea === 'home' && visiblePage() === 'review')) rememberPage();
  resetFeedback();
  enterReview(false);
  workArea = area;
  editingSource = true;
  selectedFact = undefined;
  jumpedToSource = false;
  returnToReview = null;
  state.current = null;
  $('document').value = '';
  $('filename').value = '';
  $('file').value = '';
  fileGeneration++;
  $('intake-details').open = false;
  for (const id of ['home-file-error','source-file-error']) $(id).hidden = true;
  restoreIntakeDraft();
  $('fictional').checked = false;
}

function startDocument() {
  if (analyzing) return;
  prepareDocument('editor');
  $('intake-details').open = true;
  save();
  render();
  message('');
  $('document').focus();
}

function billText(conflict, alternativeLabel = false) {
  const dateHeading = conflict && alternativeLabel ? 'Date of service' : 'Treatment date';
  return `FICTIONAL MEDICAL BILL\nMatter: PI-1042\nPatient: Jordan Ellis\nProvider: Harbor Physical Therapy\n${dateHeading}: ${conflict ? '2026-10-19' : '2026-10-12'}\nAmount: ${conflict ? '$425.00' : '$325.00'}\n\nTherapy session following a fictional motor vehicle incident.\nAll names and details in this sample are fictional.`;
}

function savedDocument(matter, engine, text) {
  const normalized = normalizeDocument(text);
  return state.reviews.find(r => r.matter === matter && (r.engine || 'pattern-based') === engine
    && normalizeDocument(r.text) === normalized);
}

// Recognize the unedited sample text, including reviews saved before guided navigation.
function sampleKind(review) {
  if (!review || review.matter !== 'PI-1042') return null;
  if (review.text === billText(false)) return 'therapy';
  if (review.text === billText(true) || review.text === billText(true, true)) return 'follow-up';
  return null;
}

function sample(conflict = false, mismatch = false) {
  if (analyzing) return;
  prepareDocument('editor');
  $('filename').value = mismatch ? 'Incomplete bill.txt' : conflict ? 'Follow-up bill.txt' : 'Therapy bill.txt';
  restoreIntakeDraft({origin:mismatch ? 'Sample document' : 'Harbor Physical Therapy'});
  $('matter').value = 'PI-1042';
  $('document').value = mismatch ? mismatchText : billText(conflict, $('engine').value === 'browser-ai');
  save();
  render();
  if ($('engine').value === 'ai') {
    message('Sample loaded. Confirm fictional content, then select Analyze document.');
    $('fictional').focus();
    return;
  }
  // Built-in samples are fictional by construction. Edits clear this flag.
  $('fictional').checked = true;
  window.scrollTo(0, 0);
  analyze();
}

$('go-samples').onclick = () => {
  $('matter').value = 'PI-1042';
  $('matter').onchange();
  ($('sample') || $('bill-query')).focus({preventScroll:true});
};
$('mismatch').onclick = () => sample(false, true);
$('approved').addEventListener('click', event => {
  if (event.target.closest('#record-mismatch')) sample(false, true);
});
document.querySelector('.identity').onclick = event => {
  event.preventDefault();
  $('more-samples').click();
};
$('analyze').onclick = analyze;
$('start-document').onclick = startDocument;
$('header-new').onclick = startDocument;
document.querySelector('[data-view="review"]').addEventListener('click', event => {
  if ($('review').hidden || editingSource || !current() || analyzing || !storageAvailable) return;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  $('more-samples').click();
});
$('more-samples').onclick = () => {
  if (analyzing) return;
  prepareDocument('home');
  save();
  render();
  message('');
  const firstAction = $('bill-query');
  (firstAction || $('workspace-main')).focus({preventScroll:true});
  window.scrollTo(0, 0);
};

if ($('back-to-review')) $('back-to-review').onclick = () => {
  if (returnToReview) {
    if (trail.at(-1)?.id === returnToReview.review?.id) trail.pop();
    openReview(returnToReview.review, returnToReview.fieldId, null, false);
    focusField();
  }
};
function focusField() {
  const row = [...$('facts').children].find(item => item.dataset.factId === selectedFact);
  const summary = row?.querySelector('summary');
  if (!summary) return;
  jumpedToSource = false;
  if ($('back-to-field')) $('back-to-field').hidden = true;
  summary.focus({preventScroll:true});
  summary.scrollIntoView({block:'nearest', inline:'nearest'});
}
if ($('back-to-field')) $('back-to-field').onclick = focusField;
$('edit-source').onclick = () => {
  editingSource = !editingSource;
  jumpedToSource = false;
  renderMode();
  renderReader(current());
  renderSelection();
  $(editingSource ? 'document' : 'source-reader').focus();
};
$('matter').onchange = () => {
  trail.length = 0;
  $('search').value = $('saved-filter').value = '';
  state.current = null;
  selectedFact = undefined;
  jumpedToSource = false;
  returnToReview = null;
  editingSource = true;
  save();
  render();
  message(workArea === 'editor' ? 'Matter changed. Analyze the document for this matter before reviewing.' : 'Switched matter.');
};
function readIntakeDraft() {
  return {category:$('category').value,origin:$('origin').value};
}
function intakeCatalog() { return catalogFrom(state,categories); }
const choiceGroups = [...document.querySelectorAll('[data-choice]')];
function restoreIntakeDraft(draft = {}) {
  const catalog = intakeCatalog();
  for (const group of choiceGroups) {
    const kind = group.dataset.choice, select = $(kind);
    const picked = draft[kind] || '';
    const suggested = current()?.detectedCategory;
    const hint = kind === 'origin' ? 'Choose a sender (optional)' : suggested ? 'Automatic · ' + suggested : 'Suggest from text';
    const defaults = kind === 'category' ? categories : sampleOrigins;
    const entries = [...new Set([...defaults,...catalog[kind],...(picked ? [picked] : [])])];
    select.replaceChildren(new Option(hint,''), ...entries.map(value => new Option(value,value)));
    select.value = picked;
    group.querySelector('[data-choice-rename]').hidden = !catalog[kind].includes(picked) || defaults.includes(picked);
    closeChoice(group);
  }
}
function closeChoice(group) {
  const input = $(group.dataset.choice + '-entry');
  input.required = false;
  input.removeAttribute('aria-invalid');
  input.value = '';
  group.querySelector('.choice-editor').hidden = true;
  group.querySelector('.intake-error').hidden = true;
  for (const trigger of group.querySelectorAll('[data-choice-add], [data-choice-rename]')) trigger.setAttribute('aria-expanded','false');
}
for (const group of choiceGroups) {
  const kind = group.dataset.choice, select = $(kind), entry = $(kind + '-entry');
  const editor = group.querySelector('.choice-editor'), error = group.querySelector('.intake-error');
  const add = group.querySelector('[data-choice-add]'), rename = group.querySelector('[data-choice-rename]');
  const noun = kind === 'category' ? 'category' : 'sender';
  editor.id = kind + '-editor';
  let previous = '', opener = add;
  function open(trigger) {
    if (opener === trigger && !editor.hidden) { closeChoice(group); return; }
    closeChoice(group);
    previous = trigger === rename ? select.value : '';
    opener = trigger;
    editor.querySelector('label').firstChild.textContent = (previous ? 'Rename ' : 'New ') + noun + ' ';
    entry.value = previous; entry.required = true; editor.hidden = false;
    trigger.setAttribute('aria-expanded','true'); entry.focus(); entry.select();
  }
  for (const trigger of [add,rename]) {
    trigger.setAttribute('aria-controls',editor.id);
    trigger.onclick = () => open(trigger);
  }
  function cancel() { closeChoice(group); opener.focus(); }
  function accept() {
    try {
      const {catalog,value} = editChoice(intakeCatalog(),kind,entry.value,kind === 'category' ? categories : sampleOrigins,previous);
      state.intakeCatalog = catalog;
      const draft = {...readIntakeDraft(),[kind]:value};
      restoreIntakeDraft(draft);
      select.dispatchEvent(new Event('change',{bubbles:true}));
      save(); select.focus();
    } catch (err) {
      error.hidden = false; error.textContent = err.message;
      entry.setAttribute('aria-invalid','true'); entry.focus();
    }
  }
  group.querySelector('[data-choice-save]').onclick = accept;
  group.querySelector('[data-choice-cancel]').onclick = cancel;
  entry.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      if (event.key === 'Enter') accept(); else cancel();
    }
  };
  select.onchange = () => {
    const review = current(), picked = select.value;
    group.querySelector('[data-choice-rename]').hidden = !intakeCatalog()[kind].includes(picked) || (kind === 'category' ? categories : sampleOrigins).includes(picked);
    closeChoice(group);
    if (review) {
      if (kind === 'category') {
        review.detectedCategory ||= categories.includes(review.category) ? review.category : extract(review.text).category;
        review.categoryOverride = Boolean(picked);
      }
      const value = kind === 'category' ? picked || review.detectedCategory : picked;
      if (review[kind] !== value) {
        review[kind] = value;
        log(review,kind === 'category' ? 'Category updated' : 'Sender updated',value || 'Sender removed');
      }
      save();
    }
    render();
  };
}
$('filename').oninput = () => {
  $('document-title').textContent = $('filename').value.trim() || 'Untitled document';
};
$('filename').onchange = () => {
  const review = current(), name = $('filename').value.trim() || 'Pasted document';
  if (!review || review.filename === name) return;
  review.filename = name;
  log(review,'Document renamed',name);
  save(); render();
};
function showReviewer() {
  const name = $('reviewer').value.trim();
  const words = name.split(/\s+/);
  optionalText('reviewer-label', name || 'Reviewer');
  optionalText('reviewer-initials', name ? (words[0][0] + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase() : '–');
}
$('reviewer').oninput = showReviewer;
showReviewer();
let fileGeneration = 0;
async function receiveFile(files, area) {
  if (analyzing || !files?.length) return;
  const generation = ++fileGeneration, locationBefore = location.href, prior = current();
  const textBefore = $('document').value, matterBefore = $('matter').value;
  const error = $(area.id === 'drop-home' ? 'home-file-error' : 'source-file-error');
  for (const id of ['home-file-error','source-file-error']) $(id).hidden = true;
  try {
    const file = await readTextFile(files);
    if (!file || generation !== fileGeneration || location.href !== locationBefore || prior !== current()
      || textBefore !== $('document').value || matterBefore !== $('matter').value || analyzing) return;
    prepareDocument('editor');
    $('document').value = file.contents;
    $('filename').value = file.name.slice(0,160);
    $('intake-details').open = true;
    save();
    render();
    if (storageAvailable) message('Loaded ' + file.name + '. Check the text, then analyze the document.');
    $('document').focus();
  } catch (err) {
    if (generation !== fileGeneration || location.href !== locationBefore || prior !== current()) return;
    error.hidden = false; error.textContent = err.message;
  }
}
bindFileDrop($('drop-home'), $('file'), $('upload-home'), receiveFile);
bindFileDrop($('drop-source'), $('file'), $('upload-source'), receiveFile);
$('file').onchange = event => {
  const files = [...event.target.files];
  event.target.value = '';
  receiveFile(files,$(workArea === 'home' ? 'drop-home' : 'drop-source'));
};
$('export').onclick=()=>{const data={exportedAt:new Date().toISOString(),...state};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=node('a','');a.href=url;a.download='matter-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
restore();if(!storageAvailable)message('Browser storage unavailable. Export your review to keep your work.');

$('print').onclick=()=>{const closed = [...document.querySelectorAll('details:not([open]):not(.field-row):not(.settings)')];
  closed.forEach(item => item.open = true);
  window.print();
  closed.forEach(item => item.open = false);};
$('backup').onchange=async event=>{
  const file=event.target.files[0];
  if(!file) return;
  try {
    if(file.size>5000000) throw new Error('Use a backup under 5 MB.');
    const backup=JSON.parse(await file.text());
    const incoming=validateBackup(backup);
    const known=new Set(state.reviews.map(review=>review.id));
    const additions=incoming.filter(review=>!known.has(review.id));
    const next={...state,reviews:[...state.reviews,...additions],
      intakeCatalog:mergeCatalogs(intakeCatalog(),catalogFrom(backup,categories))};
    // Persist before replacing the active state so a failed import leaves it intact.
    reviewStore().setItem(key,JSON.stringify(next));
    state=next;restore();message(`Restored ${additions.length} documents. Existing document IDs were kept.`);
  } catch(error) {message(`Backup could not be restored. ${error.message}`);}
  event.target.value='';
};
$('remove').onclick=()=>{
  if($('remove-confirm').value!=='REMOVE') {message('Type REMOVE to confirm clearing this browser workspace.');return;}
  try {
    reviewStore().removeItem(key);
    state = {reviews:[], current:null};
    trail.length = 0;
    $('bill-reset').click();
    $('bill-list-toggle').click();
    $('search').value = $('saved-filter').value = '';
    $('saved-sort').value = 'newest';
    prepareDocument('home', false);
    $('remove-confirm').value = '';
    render();
    message('Browser workspace removed.');
  }
  catch {message('Browser storage could not be cleared.');}
};

$('engine').onchange = () => {
  resetFeedback();
  $('fictional').checked = false;
  renderMode();
  renderReader(current());
};
$('use-rules').onclick = () => {
  $('engine').value = 'rules';
  $('engine').onchange();
  analyze();
};
$('document').oninput = () => {
  resetFeedback();
  $('fictional').checked = false;
  $('edit-source').hidden = !$('document').value;
  if (current()) {
    const changed = $('document').value !== current().text;
    message(changed ? 'Source edited. Analyze the new text before reviewing details.' : '');
  }
};
$('boot').remove();
$('shell').inert = false;
if(location.hostname==='127.0.0.1') {
  fetch('/api/config').then(response=>response.ok?response.json():null).then(config=>{
    if (config?.aiAvailable) $('engine').add(new Option(modes.ai.name, 'ai'));
  }).catch(()=>{});
}

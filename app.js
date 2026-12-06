import {extract} from './extract.mjs?v=2';
import {maxModelText} from './model-validation.mjs';
import {normalizeDocument,missingFields,findConflicts,validateBackup,matterNames,isApproved} from './review-model.mjs';
const $ = id => document.getElementById(id);
const key = 'cen4010-matter-review-v1';
let state = {reviews:[], current:null};
let storageAvailable = true;
let analyzing = false;
let browserWorker;
const modes = {
  'browser-ai': {engine:'browser-ai-v1', name:'Browser AI · MiniLM', caption:'AI runs in this browser. First use downloads about 36\u00a0MB.'},
  'rules': {engine:'pattern-based', name:'Rules', caption:'Rules match standard field labels in the document.'},
  // A fresh analysis must not reopen an older Mac review with an omitted ID.
  'ai': {engine:'on-device-v2', name:'On-device AI · Apple', caption:'Apple Intelligence runs locally on this Mac.'}
};

function engineName(review) {
  if (review.engine === 'on-device') return 'On-device AI · Apple (earlier version)';
  if (!review.engine) return modes.rules.name;
  return Object.values(modes).find(mode => mode.engine === review.engine)?.name || 'Earlier extraction';
}

try { const saved=JSON.parse(localStorage.getItem(key)); if(saved) { validateBackup(saved); state=saved; } } catch { storageAvailable=false; }
let workArea = current() ? 'editor' : 'home';
let editingSource = !current();
// Undefined selects the first pending field. Null records an intentional collapse.
let selectedFact;
let jumpedToSource = false;
let returnToReview = null;

function message(text) { $('message').textContent=text; }
function save() {
  try { localStorage.setItem(key,JSON.stringify(state)); storageAvailable=true; }
  catch { storageAvailable=false; message('Browser storage is unavailable or full. Export your review to keep your work.'); }
}
function node(tag,text,className) { const el=document.createElement(tag); el.textContent=text; if(className) el.className=className; return el; }
function button(text,action,className) { const el=node('button',text,className); el.type='button'; el.onclick=action; return el; }
function table(headers,rows) {
  if(!rows.length) return node('div','No entries yet.','muted');
  const table=node('table',''); const head=node('tr',''); headers.forEach(h=>head.append(node('th',h))); const thead=node('thead',''); thead.append(head); table.append(thead); const body=node('tbody',''); rows.forEach(row=>{const tr=node('tr',''); row.forEach(value=>tr.append(node('td',String(value))));body.append(tr);});table.append(body);return table;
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
    message('Confirm the selected matter before approving details.');
    $('warnings').querySelector('button')?.focus();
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
  if (storageAvailable) message(`${fact.label} ${fact.status.toLowerCase()}.`);
  row?.querySelector('.review-next')?.scrollIntoView({block:'nearest'});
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
  $('edit-source').textContent = readMode ? 'Edit text' : 'Read source';
  if ($('back-to-review')) $('back-to-review').hidden = !returnToReview;
  if ($('back-to-field')) {
    const field = review?.facts.find(fact => fact.id === selectedFact);
    $('back-to-field').hidden = !readMode || !jumpedToSource || !field;
    if (field) $('back-to-field').textContent = `Back to ${field.label}`;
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

function renderField(review, fact, index, kind) {
  const item = node('details', '', 'fact field-row');
  item.name = 'review-fields';
  item.dataset.factId = fact.id;
  item.open = selectedFact === fact.id;
  const summary = node('summary', '', 'field-summary');
  const summaryText = node('span', '', 'field-summary-text');
  summaryText.append(node('span', fact.label, 'field-name'), node('span', fact.value, 'field-summary-value'));
  const badge = node('span', fact.status, 'badge');
  badge.dataset.status = fact.status;
  const prior = findConflicts(review, fact, state.reviews);
  if (prior.length) summaryText.append(node('span', 'Compare sources', 'field-warning'));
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
  const label = node('label', 'Review value', 'field-edit-label');
  label.htmlFor = input.id;
  if (kind && fact.label === 'Treatment date') {
    const excerpt = node('blockquote', fact.source, 'mobile-excerpt');
    excerpt.prepend(node('span', kind === 'therapy' ? 'From therapy bill' : 'From follow-up bill'));
    body.append(excerpt);
  }
  body.append(label, input);
  if (prior.length) {
    const flag = node('div', 'Possible discrepancy. Check whether both documents describe the same event.', 'alert');
    for (const other of prior.slice(0, 5)) {
      const earlier = state.reviews.find(document => document.id === other.documentId);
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
  for (const [name, status] of [['Approve','Approved'], ['Reject','Rejected'], ['Escalate','Escalated']]) {
    const action = button(name, () => decide(review, fact, status, input), status === 'Approved' ? 'primary' : '');
    action.dataset.decision = status;
    action.setAttribute('aria-label', `${name} ${fact.label}`);
    actions.append(action);
  }
  tools.append(source, actions);
  body.append(tools);
  const next = node('div', '', 'review-next');
  if (fact.status === 'Escalated') {
    const queue = node('a', 'Open follow-up queue');
    queue.href = '#follow-up';
    queue.prepend(recordIcon('flag'));
    next.append(queue);
  } else if (kind && fact.label === 'Treatment date' && !returnToReview) {
    if (kind === 'therapy' && isApproved(fact)) {
      next.append(button('Compare follow-up bill', () => sample(true), 'quiet'));
    } else if (kind === 'therapy' && fact.status === 'Pending Review') {
      next.append(node('p', 'Check the highlighted date. Only approved values go into the matter record.'));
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

function render() {
  const review = current();
  const matter = $('matter').value;
  const reviews = state.reviews.filter(document => document.matter === matter);
  const openTasks = reviews.flatMap(document => document.tasks || []).filter(task => task.status === 'Open');
  const approved = reviews.flatMap(document => document.facts.filter(isApproved).map(fact => [fact.label, fact.value, fact.source, fact.reviewer]));
  const facts = review?.facts || [];
  const kind = sampleKind(review);
  const date = kind && facts.find(fact => fact.label === 'Treatment date');
  if (selectedFact === undefined && facts.length) {
    selectedFact = (date || facts.find(fact => fact.status === 'Pending Review') || facts[0]).id;
  }
  const pending = facts.filter(fact => fact.status === 'Pending Review').length;
  const reviewed = facts.length - pending;
  $('intake-home').hidden = workArea !== 'home';
  $('review-editor').hidden = workArea !== 'editor';
  $('review-editor').classList.toggle('sample-review', Boolean(date));
  $('case-client').textContent = matterNames[matter];
  $('case-id').textContent = matter;
  $('sample-matter-note').hidden = matter === 'PI-1042';
  optionalText('topbar-matter', matter);
  $('print-matter').textContent = matter + ' · ' + matterNames[matter];
  optionalText('nav-saved-count', reviews.length);
  optionalText('nav-tasks-count', openTasks.length);
  $('document-title').textContent = $('filename').value.trim() || (review ? 'Pasted document' : 'Untitled document');
  $('source-category').textContent = $('category').value;
  renderMode();
  $('metadata').textContent = review ? `Received ${new Date(review.createdAt).toLocaleDateString()} · ${review.uploader || 'Uploader unrecorded'}${review.origin ? ' · ' + review.origin : ''}` : '';
  $('progress-label').textContent = `${reviewed} of ${facts.length} reviewed`;
  $('review-progress').max = facts.length || 1;
  $('review-progress').value = reviewed;
  $('count').textContent = review ? `${pending} pending` : '';
  renderReader(review);
  $('facts').replaceChildren();
  $('warnings').replaceChildren();
  if (!review) {
    $('facts').append(node('p', 'Analyze the document to see its suggested details here.', 'empty'));
  } else {
    if (review.matterConfirmed === false) {
      const ids = facts.filter(fact => fact.label === 'Matter ID').map(fact => fact.original);
      const quotedIds = review.text.match(/\bPI-\d{4}\b/g) || [];
      const match = [...new Set([...ids, ...quotedIds])].join(', ') || 'none found';
      const warning = node('div', `Matter match needs review. ID in source: ${match}. Selected matter: ${review.matter}.`, 'alert');
      if (review.engine === modes.ai.engine && !ids.length) {
        warning.append(node('p', 'No single labeled matter ID could be verified. Check the source before confirming.'));
      }
      warning.append(button('Confirm selected matter', () => {
        if (!reviewerPresent()) return;
        if ($('document').value !== review.text) { message('Analyze the edited document before confirming.'); return; }
        review.matterConfirmed = true;
        log(review, 'Matter confirmed', review.matter);
        save();
        render();
        if (storageAvailable) message('Matter confirmed.');
      }));
      $('warnings').append(warning);
    }
    if (reviews.some(document => document.id !== review.id && document.text === review.text)) {
      $('warnings').append(node('div', 'Possible duplicate. An identical document exists in this matter.', 'alert'));
    }
    const missing = missingFields(review);
    if (missing.length) $('warnings').append(node('div', `Missing expected fields: ${missing.join(', ')}. Review the original document manually.`, 'alert'));
    if (!facts.length) $('facts').append(node('p', 'No supported fields found. Read the source manually or check labels such as Provider, Treatment date, and Amount.', 'empty'));
    const fields = document.createDocumentFragment();
    // Feature the date in the sample workflow without reordering the stored evidence.
    const ordered = date ? [date, ...facts.filter(fact => fact !== date)] : facts;
    ordered.forEach((fact, index) => fields.append(renderField(review, fact, index, kind)));
    $('facts').append(fields);
    renderSelection();
  }
  renderLibrary(reviews);
  renderTasks(reviews);
  $('record').replaceChildren(approved.length
    ? table(['Detail','Approved value','Source excerpt','Reviewer'], approved)
    : recordEmptyState('journal-text', 'No approved details yet', 'Approve a value in document review to add it here with its source.'));
  const history = reviews.flatMap(document => document.history).sort((a,b) => new Date(b.at) - new Date(a.at)).map(entry => [new Date(entry.at).toLocaleString(), entry.reviewer, entry.action, entry.detail]);
  $('history').replaceChildren(table(['Time','Reviewer','Action','Detail'], history));
}

const views = [...document.querySelectorAll('.view')];
const viewLinks = [...document.querySelectorAll('[data-view]')];
function showView(viewName) {
  const active = views.find(view => view.id === viewName) || $('review');
  for (const view of views) view.hidden = view !== active;
  for (const link of viewLinks) {
    if (link.dataset.view === active.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  optionalText('breadcrumb-view', {review:'Document review', saved:'Saved documents', 'follow-up':'Follow-up queue', approved:'Approved record'}[active.id]);
}

window.addEventListener('hashchange', () => {
  if (analyzing && !$('cancel-browser').hidden) $('cancel-browser').click();
  if (storageAvailable) message('');
  showView(location.hash.slice(1));
  window.scrollTo(0, 0);
});
showView(location.hash.slice(1));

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

function enterReview() {
  if ($('review').hidden) {
    showView('review');
    history.pushState(null, '', '#review');
  }
}

function openReview(review, fieldId, previous = null) {
  resetFeedback();
  enterReview();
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
  if (sampleReview) {
    const summary = $('facts').querySelector('.field-row[open] summary');
    summary?.focus({preventScroll:true});
    if (matchMedia('(max-width:45rem)').matches) {
      if (summary?.closest('.field-row') === $('facts').firstElementChild) {
        $('suggestions-heading').closest('.panel').scrollIntoView({block:'start'});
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
function renderLibrary(reviews) {
  const query = $('search').value.toLowerCase().trim();
  const filtered = reviews.filter(review =>
    [review.filename, review.category, review.text].join(' ').toLowerCase().includes(query)
  );
  const container = $('library');
  container.replaceChildren();
  if (!filtered.length) {
    container.append(query
      ? recordEmptyState('search', 'No matching documents', 'Try a different name, category, or phrase from the source text.')
      : recordEmptyState('folder2-open', 'No saved documents yet', 'Analyze a sample bill or a text document to save its review in this matter.'));
    return;
  }
  const list = node('ul', '', 'document-list');
  for (const review of filtered.reverse()) {
    const row = node('li', '', 'document-row');
    const title = review.filename || review.text.split('\n').find(line => line.trim()) || 'Untitled document';
    const pending = review.facts.filter(fact => fact.status === 'Pending Review').length;
    const content = node('div', '', 'document-description');
    const heading = node('h2', title);
    const info = [review.category, engineName(review)];
    const received = new Date(review.createdAt);
    if (!Number.isNaN(received.getTime())) info.push(received.toLocaleDateString(undefined, {year:'numeric', month:'short', day:'numeric'}));
    if (review.id === state.current?.id) info.push('Current review');
    content.append(heading, node('p', info.join(' · ')));
    const status = node('span', pending ? `${pending} pending` : review.facts.length ? 'Reviewed' : 'No suggestions', 'document-status');
    if (pending) status.classList.add('is-pending');
    const open = button('Open review', () => openReview(review), 'document-action');
    open.setAttribute('aria-label', `Open review for ${title}`);
    open.append(recordIcon('chevron-right'));
    row.append(recordIcon('file-earmark-text'), content, status, open);
    list.append(row);
  }
  container.append(list);
}

function recordIcon(name) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('class', 'icon record-icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(namespace, 'use');
  use.setAttribute('href', `assets/icons.svg#${name}`);
  svg.append(use);
  return svg;
}

function recordEmptyState(icon, heading, description) {
  const section = node('section', '', 'record-empty');
  section.append(recordIcon(icon), node('h2', heading), node('p', description));
  return section;
}

function renderTasks(reviews) {
  const container = $('tasks');
  container.replaceChildren();
  const tasks = reviews.flatMap(review => (review.tasks || []).map(task => ({review, task})));
  if (!tasks.length) {
    container.append(recordEmptyState('flag', 'No follow-ups yet', 'Escalate a suggested detail during review when someone needs to investigate it.'));
    return;
  }
  tasks.sort((a, b) => Number(a.task.status === 'Completed') - Number(b.task.status === 'Completed'));
  for (const {review, task} of tasks) {
    const item = node('article', '', 'queue-item');
    const heading = node('header', '', 'queue-heading');
    const title = node('div', '', 'queue-title');
    title.append(node('h2', task.title), node('p', review.filename || review.category));
    const status = node('span', task.status, 'document-status');
    if (task.status === 'Open') status.classList.add('is-open');
    heading.append(recordIcon('flag'), title, status);
    const form = node('div', '', 'queue-fields');
    const fields = {};
    for (const [name, label, type] of [['owner','Assigned to','text'], ['due','Due date','date'], ['notes','Follow-up notes','textarea']]) {
      const group = node('div', '', `queue-${name}`);
      const caption = node('label', label);
      const field = node(type === 'textarea' ? 'textarea' : 'input', '');
      if (type === 'textarea') field.rows = 2;
      else field.type = type;
      field.id = `${task.id}-${name}`;
      caption.htmlFor = field.id;
      field.value = task[name];
      field.maxLength = 1000;
      fields[name] = field;
      group.append(caption, field);
      form.append(group);
    }
    const update = complete => {
      if (!reviewerPresent()) return;
      if (complete && !fields.notes.value.trim()) {
        message('Add a resolution note before completing this item.');
        fields.notes.focus();
        return;
      }
      for (const name of Object.keys(fields)) task[name] = fields[name].value.trim();
      if (complete) task.status = 'Completed';
      task.updatedAt = new Date().toISOString();
      log(review, complete ? 'Follow-up completed' : 'Follow-up updated', `${task.title} | Owner: ${task.owner || 'Unassigned'} | Due: ${task.due || 'Not set'} | ${task.notes}`);
      save();
      render();
      $(`${task.id}-save`)?.focus({preventScroll:true});
      if (storageAvailable) message(complete ? 'Follow-up completed.' : 'Follow-up saved.');
    };
    const actions = node('div', '', 'queue-actions actions');
    const source = button('Open source review', () => openReview(review, task.factId), 'queue-source');
    source.prepend(recordIcon('file-earmark-text'));
    const store = button('Save follow-up', () => update(false));
    store.id = `${task.id}-save`;
    actions.append(source, store);
    if (task.status === 'Open') actions.append(button('Mark completed', () => update(true), 'primary'));
    item.append(heading, form, actions);
    container.append(item);
  }
}
$('search').oninput=()=>renderLibrary(state.reviews.filter(review=>review.matter===$('matter').value));

function restore() {
  const review=current();if(review){$('filename').value=review.filename || 'Pasted document';$('origin').value=review.origin || ''; $('document').value=review.text;$('matter').value=review.matter;$('category').value=review.category;}
  render();
}
function renderMode() {
  const mode = modes[$('engine').value];
  const review = current();
  if (workArea === 'home') {
    const ready = state.reviews.some(saved => sampleKind(saved) === 'therapy'
      && (saved.engine || 'pattern-based') === mode.engine
      && saved.facts.some(fact => fact.label === 'Treatment date' && isApproved(fact)));
    $('sample-guide').textContent = ready
      ? 'The therapy bill has an approved treatment date. Open the follow-up bill to compare the two sources.'
      : 'Start with the therapy bill. Compare its treatment date with the follow-up bill.';
    $('sample').classList.toggle('featured', !ready);
    $('conflict').classList.toggle('featured', ready);
  }
  $('source-mode').textContent = review ? 'Results from ' + engineName(review) : '';
  $('ai-consent').hidden = mode === modes.rules;
  $('format-help').hidden = mode !== modes['browser-ai'] || !editingSource;
  let caption = mode.caption;
  if (review) {
    caption = engineName(review) === mode.name
      ? 'Open a field to check its source or correct its value.'
      : 'Viewing saved results. Choose Analyze document to run ' + mode.name + '.';
  }
  $('review-caption').textContent = caption;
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
  const origin = $('origin').value.trim();
  const uploader = $('reviewer').value.trim();
  const mode = modes[$('engine').value];
  const engine = mode.engine;
  const existing = state.reviews.find(r => r.matter === matter && (r.engine || 'pattern-based') === engine
    && normalizeDocument(r.text) === normalizeDocument(text));
  if (existing) {
    openReview(existing);
    message('Duplicate detected. Opened the saved ' + mode.name + ' review.');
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
    category:result.category, createdAt:new Date().toISOString(),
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
  $('category').value = result.category;
  save();
  render();
  if (storageAvailable) message(review.facts.length ? '' : 'No supported fields found. Use one labeled value per line.');
  if (!$('review').hidden) focusReview();
}

function prepareDocument(area) {
  resetFeedback();
  enterReview();
  workArea = area;
  editingSource = true;
  selectedFact = undefined;
  jumpedToSource = false;
  returnToReview = null;
  state.current = null;
  $('document').value = '';
  $('filename').value = '';
  $('file').value = '';
  $('origin').value = '';
  $('category').value = 'Other';
  $('fictional').checked = false;
}

function startDocument() {
  if (analyzing) return;
  prepareDocument('editor');
  save();
  render();
  message('');
  $('document').focus();
}

function billText(conflict, alternativeLabel = false) {
  const dateHeading = conflict && alternativeLabel ? 'Date of service' : 'Treatment date';
  return `FICTIONAL MEDICAL BILL\nMatter: PI-1042\nPatient: Jordan Ellis\nProvider: Harbor Physical Therapy\n${dateHeading}: ${conflict ? '2026-10-19' : '2026-10-12'}\nAmount: ${conflict ? '$425.00' : '$325.00'}\n\nTherapy session following a fictional motor vehicle incident.\nAll names and details in this sample are fictional.`;
}

// Recognize the unedited sample text, including reviews saved before guided navigation.
function sampleKind(review) {
  if (!review || review.matter !== 'PI-1042') return null;
  if (review.text === billText(false)) return 'therapy';
  if (review.text === billText(true) || review.text === billText(true, true)) return 'follow-up';
  return null;
}

function sample(conflict = false) {
  if (analyzing) return;
  prepareDocument('editor');
  $('filename').value = conflict ? 'Fictional bill with discrepancy.txt' : 'Fictional therapy bill.txt';
  $('origin').value = 'Harbor Physical Therapy';
  $('matter').value = 'PI-1042';
  $('document').value = billText(conflict, $('engine').value === 'browser-ai');
  save();
  render();
  if ($('engine').value === 'ai') {
    message('Sample loaded. Confirm fictional content, then select Analyze document.');
    $('fictional').focus();
    return;
  }
  // Both built-in samples are fictional by construction. Edits clear this flag.
  $('fictional').checked = true;
  window.scrollTo(0, 0);
  analyze();
}

$('sample').onclick = () => sample();
$('conflict').onclick = () => sample(true);
$('analyze').onclick = analyze;
$('start-document').onclick = startDocument;
$('header-new').onclick = startDocument;
$('more-samples').onclick = () => {
  if (analyzing) return;
  prepareDocument('home');
  save();
  render();
  message('');
  $('sample').focus({preventScroll:true});
  window.scrollTo(0, 0);
};
if ($('upload-home')) $('upload-home').onclick = () => $('file').click();
if ($('back-to-review')) $('back-to-review').onclick = () => {
  if (returnToReview) {
    openReview(returnToReview.review, returnToReview.fieldId);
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
  state.current = null;
  selectedFact = undefined;
  jumpedToSource = false;
  returnToReview = null;
  editingSource = true;
  save();
  render();
  message(workArea === 'editor' ? 'Matter changed. Analyze the document for this matter before reviewing.' : 'Switched matter.');
};
$('category').onchange = () => {
  const review = current();
  if (review) {
    review.category = $('category').value;
    log(review, 'Category updated', review.category);
    save();
  }
  render();
};
$('filename').oninput = () => {
  $('document-title').textContent = $('filename').value.trim() || 'Untitled document';
};
function showReviewer() {
  const name = $('reviewer').value.trim();
  const words = name.split(/\s+/);
  optionalText('reviewer-label', name || 'Reviewer');
  optionalText('reviewer-initials', name ? (words[0][0] + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase() : '–');
}
$('reviewer').oninput = showReviewer;
showReviewer();
$('file').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  if (!/\.txt$/i.test(file.name) || file.size > 1000000) {
    event.target.value = '';
    message('Choose a TXT document up to 1 MB.');
    return;
  }
  try {
    const contents = await file.text();
    prepareDocument('editor');
    $('document').value = contents;
    $('filename').value = file.name;
    save();
    render();
    message(`Loaded ${file.name}. Select a matter and analyze the document.`);
    $('document').focus();
  } catch {
    message('The document could not be read. Try pasting its text.');
  }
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
    const incoming=validateBackup(JSON.parse(await file.text()));
    const known=new Set(state.reviews.map(review=>review.id));
    const additions=incoming.filter(review=>!known.has(review.id));
    const next={...state,reviews:[...state.reviews,...additions]};
    // Persist before replacing the active state so a failed import leaves it intact.
    localStorage.setItem(key,JSON.stringify(next));
    state=next;restore();message(`Restored ${additions.length} documents. Existing document IDs were kept.`);
  } catch(error) {message(`Backup could not be restored. ${error.message}`);}
  event.target.value='';
};
$('remove').onclick=()=>{
  if($('remove-confirm').value!=='REMOVE') {message('Type REMOVE to confirm clearing this browser workspace.');return;}
  try {
    localStorage.removeItem(key);
    state = {reviews:[], current:null};
    prepareDocument('home');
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

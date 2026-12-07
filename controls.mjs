// Native selects and inputs remain the source of form values and events.
const dateSelector = 'input[type="date"], input.field-value[aria-label="Treatment date"], input[data-date-picker]';
const dateFields = new WeakMap();
const locale = document.documentElement.lang || 'en';
const monthFormat = new Intl.DateTimeFormat(locale, {month: 'long', year: 'numeric', timeZone: 'UTC'});
const fullDateFormat = new Intl.DateTimeFormat(locale, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
let observer;
let calendar;
let editing;

function dateAt(year, month, day) {
  const result = new Date(0);
  result.setUTCFullYear(year, month, day);
  return result;
}

function parseDate(value) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!parts || Number(parts[1]) === 0) return null;
  const date = dateAt(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  return iso(date) === value ? date : null;
}

function iso(date) {
  return date.toISOString().slice(0, 10);
}

function today() {
  const now = new Date();
  return dateAt(now.getFullYear(), now.getMonth(), now.getDate());
}

function changeMonth(date, count) {
  const newMonth = date.getUTCMonth() + count;
  const end = dateAt(date.getUTCFullYear(), newMonth + 1, 0);
  return dateAt(end.getUTCFullYear(), end.getUTCMonth(), Math.min(end.getUTCDate(), date.getUTCDate()));
}

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function nameOf(input) {
  return input.getAttribute('aria-label') || input.labels?.[0]?.textContent.trim() || 'Date';
}

function action(text, fn, label = text) {
  const button = element('button', text);
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.addEventListener('click', fn);
  return button;
}

function dismiss() {
  const session = editing;
  editing = null;
  calendar.dialog.close();
  if (session?.trigger.isConnected && !session.trigger.disabled) session.trigger.focus({preventScroll:true});
}

function commit(value) {
  const field = editing?.field;
  if (!field?.isConnected || field.disabled || field.readOnly) return dismiss();
  dismiss();
  if (field.value === value && !field.validity.badInput) return;
  field.value = value;
  field.dispatchEvent(new Event('input', {bubbles:true}));
  field.dispatchEvent(new Event('change', {bubbles:true}));
}

function buildCalendar() {
  const dialog = element('dialog', '', 'mr-calendar');
  dialog.setAttribute('aria-labelledby', 'mr-calendar-title');
  const caption = element('h2');
  caption.id = 'mr-calendar-title';
  const head = element('header');
  head.append(caption, action('×', dismiss, 'Close calendar'));
  const month = element('strong');
  month.id = 'mr-calendar-month';
  month.setAttribute('aria-live', 'polite');
  month.setAttribute('aria-atomic', 'true');
  const prev = action('‹', () => move(changeMonth(editing.cursor, -1)), 'Previous month');
  const next = action('›', () => move(changeMonth(editing.cursor, 1)), 'Next month');
  const nav = element('div', '', 'mr-month-nav');
  nav.append(prev, month, next);
  const grid = element('table');
  grid.setAttribute('role', 'grid');
  grid.setAttribute('aria-labelledby', month.id);
  const headings = grid.createTHead().insertRow();
  const weekday = style => new Intl.DateTimeFormat(locale, {weekday:style,timeZone:'UTC'});
  for (let i = 0; i < 7; i++) {
    const d = dateAt(2023, 0, 1+i); // Sunday starts this calendar.
    const cell = element('th', weekday('short').format(d));
    cell.abbr = weekday('long').format(d);
    cell.scope = 'col';
    headings.append(cell);
  }
  const days = grid.createTBody();
  grid.addEventListener('keydown', event => {
    const focused = event.target.closest('[data-day]');
    if (!focused || event.metaKey || event.ctrlKey || event.altKey) return;
    const current = parseDate(focused.dataset.day);
    const increments = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7,
      Home:-current.getUTCDay(), End:6-current.getUTCDay()};
    let nextDate;
    if (Object.hasOwn(increments, event.key)) {
      nextDate = dateAt(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate()+increments[event.key]);
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      nextDate = changeMonth(current, (event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1));
    } else return;
    event.preventDefault();
    move(nextDate, true);
  });
  const foot = element('footer');
  const reset = action('Clear', () => commit(''));
  const useToday = action('Today', () => commit(iso(today())));
  foot.append(reset, useToday);
  dialog.append(head, nav, grid, foot);
  dialog.addEventListener('cancel', event => {event.preventDefault(); dismiss();});
  document.body.append(dialog);
  return {dialog, caption, month, prev, next, days, reset, useToday};
}

function move(date, focusDay = false) {
  const {min, max, field} = editing;
  const cursor = date < min ? min : date > max ? max : date;
  editing.cursor = cursor;
  const year = cursor.getUTCFullYear(), month = cursor.getUTCMonth();
  const first = dateAt(year, month, 1), length = dateAt(year, month+1, 0).getUTCDate();
  calendar.month.textContent = monthFormat.format(cursor);
  calendar.prev.disabled = first <= min;
  calendar.next.disabled = dateAt(year, month+1, 1) > max;
  calendar.reset.hidden = field.required;
  const now = today(), currentDay = iso(now);
  calendar.useToday.disabled = now < min || now > max;
  const rows = document.createDocumentFragment();
  let row, target;
  for (let i = 0; i < 7 * Math.ceil((first.getUTCDay()+length)/7); i++) {
    if (i % 7 === 0) { row = element('tr'); rows.append(row); }
    const cell = element('td');
    row.append(cell);
    const day = i - first.getUTCDay() + 1;
    if (day < 1 || day > length) continue;
    const d = dateAt(year, month, day), key = iso(d);
    const button = action(String(day), () => commit(key), fullDateFormat.format(d));
    button.dataset.day = key;
    button.tabIndex = -1;
    button.disabled = d < min || d > max;
    if (key === currentDay) button.setAttribute('aria-current','date');
    cell.setAttribute('aria-selected', String(key === field.value));
    if (+d === +cursor) { target = button; button.tabIndex = 0; }
    cell.append(button);
  }
  calendar.days.replaceChildren(rows);
  if (focusDay) target?.focus();
}

function openCalendar(field, trigger) {
  if (field.disabled || field.readOnly) return;
  calendar ??= buildCalendar();
  const min = parseDate(field.min) || dateAt(1,0,1);
  const max = parseDate(field.max) || dateAt(9999,11,31);
  if (min > max) return;
  editing = {field, trigger, min, max};
  calendar.caption.textContent = nameOf(field);
  calendar.dialog.showModal();
  move(parseDate(field.value) || today(), true);
}

function decorateDate(input) {
  let trigger = dateFields.get(input);
  if (!trigger) {
    trigger = action('', () => openCalendar(input, trigger), 'Choose date');
    trigger.className = 'mr-date-trigger';
    trigger.setAttribute('aria-haspopup', 'dialog');
    const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('aria-hidden','true');
    const use = document.createElementNS(icon.namespaceURI,'use');
    use.setAttribute('href', new URL('./assets/icons.svg?v=e36787104f#calendar3', import.meta.url).href);
    icon.append(use);
    trigger.append(icon, element('span', 'Choose date'));
    dateFields.set(input, trigger);
  }
  if (trigger.parentElement !== input.parentElement || input.nextElementSibling !== trigger) {
    input.after(trigger);
  }
  input.classList.add('mr-date-input');
  const name = 'Choose date for ' + nameOf(input);
  if (trigger.getAttribute('aria-label') !== name) trigger.setAttribute('aria-label', name);
  const disabled = input.matches(':disabled') || input.readOnly;
  if (trigger.disabled !== disabled) trigger.disabled = disabled;
}

// A native selectedcontent element tracks selectedIndex, .value and option edits.
// Its box can truncate a long custom label without covering the fixed chevron.
function decorateSelect(field, enabled) {
  field.classList.toggle('mr-select', enabled);
  const button = field.querySelector(':scope > button');
  if (!enabled) {
    if (button?.classList.contains('mr-selected-value')) button.remove();
    return;
  }
  if (!button && 'HTMLSelectedContentElement' in window && CSS.supports('appearance', 'base-select')) {
    const display = element('button', '', 'mr-selected-value');
    display.type = 'button';
    display.append(element('selectedcontent'));
    field.prepend(display);
  }
}

function refresh(root) {
  if (root.nodeType !== 1 && root.nodeType !== 9) return;
  const selector = 'select, ' + dateSelector + ', input.mr-date-input';
  const candidates = root.matches?.(selector) ? [root] : root.querySelectorAll(selector);
  for (const field of candidates) {
    const optOut = field.closest('[data-native-control]');
    if (field.tagName === 'SELECT') {
      decorateSelect(field, !optOut && !field.multiple && field.size <= 1);
    } else if (!optOut && field.matches(dateSelector)) {
      decorateDate(field);
    } else if (dateFields.has(field)) {
      dateFields.get(field).remove();
      field.classList.remove('mr-date-input');
      dateFields.delete(field);
    }
  }
}

// Call after bulk form updates when immediate styling is needed before paint.
export function enhanceControls(root = document) {
  refresh(root);
  if (editing && !editing.field.isConnected) dismiss();
  if (observer) return;
  observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') refresh(record.target);
      else {
        if (record.target.matches?.('select')) refresh(record.target);
        for (const node of record.addedNodes) refresh(node);
        for (const node of record.removedNodes) {
          if (dateFields.has(node) && !node.isConnected) dateFields.get(node).remove();
        }
      }
    }
    if (editing && (!editing.field.isConnected || !editing.trigger.isConnected || editing.trigger.disabled)) dismiss();
  });
  observer.observe(document.body, {subtree:true, childList:true, attributes:true,
    attributeFilter:['data-native-control','data-date-picker','disabled','readonly','aria-label','type','multiple','size']});
}

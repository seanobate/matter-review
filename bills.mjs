import {documentType} from './review-model.mjs?v=0930e38fcc';

// A calendar entry represents a date in the bill's source. Never use intake
// timestamps or a reviewer correction as a substitute for a source date.
const fmtDate = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
const fmtMonth = new Intl.DateTimeFormat('en-US', {month:'long', year:'numeric', timeZone:'UTC'});
export function isoDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null;
  const day = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(day.valueOf()) && day.toISOString().slice(0, 10) === value ? value : null;
}
const pretty = value => isoDay(value) ? fmtDate.format(new Date(value + 'T00:00:00Z')) : value;
const dateLabel = status => ({'Pending Review':'Pending', Escalated:'Flagged', Missing:'No date suggestion'}[status] || status);
const sourceValue = (review, fact) => {
  if (!fact || !fact.original?.trim() || !fact.source?.includes(fact.original)) return '';
  if (!Number.isInteger(fact.offset) || fact.offset < 0 || review.text.slice(fact.offset, fact.offset+fact.source.length) !== fact.source) return '';
  return fact.original.trim();
};

function revision(review) {
  const dates = review.facts.filter(f => f.label === 'Treatment date').map(f => ({
    id:f.id, source:sourceValue(review, f), status:f.status, value:f.value
  }));
  const first = label => sourceValue(review, review.facts.find(f => f.label === label));
  return {key:'review-' + review.id, review, title:review.filename || 'Pasted document',
    provider:first('Provider'), amount:first('Amount'),
    dates:dates.length ? dates : [{source:'',status:'Missing',value:''}]};
}

export function collectBills(matter, reviews, samples = []) {
  const local = reviews.filter(r => r.matter === matter);
  const linked = new Set();
  const bills = matter === 'PI-1042' ? samples.map(sample => {
    const review = local.find(r => r.id === sample.reviewId);
    if (review) linked.add(review.id);
    const saved = review && revision(review);
    // The example itself supplies the fixed date when its extractor missed it.
    const dates = saved?.dates.some(d => d.source) ? saved.dates : [{
      source:sample.source, value:'', status:saved ? 'Missing' : 'Not reviewed'
    }];
    return {...sample, key:'sample-' + sample.kind, review, dates};
  }) : [];
  return bills.concat(local.filter(r => documentType(r) === 'Medical Bill' && !linked.has(r.id)).map(revision));
}
function orderedDay(bill, status, order) {
  const valid=bill.dates.filter(d=>!status || d.status===status).map(d=>isoDay(d.source)).filter(Boolean).sort();
  return (order==='new' ? valid.at(-1) : valid[0]) || '';
}
export function visibleBills(bills, query, status, order) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return bills.filter(b => {
    if (status && !b.dates.some(d => d.status === status)) return false;
    const text = [b.title,b.provider,b.amount,b.review?.filename,
      ...b.dates.flatMap(d => [d.source,pretty(d.source),d.value,dateLabel(d.status)])].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  }).sort((a,b) => {
    if (order !== 'name') {
      const x = orderedDay(a,status,order), y = orderedDay(b,status,order);
      if (Boolean(x) !== Boolean(y)) return x ? -1 : 1;
      const byDate = x.localeCompare(y);
      if (byDate) return order === 'new' ? -byDate : byDate;
    }
    return a.title.localeCompare(b.title, 'en', {numeric:true}) || a.key.localeCompare(b.key);
  });
}
export function monthEntries(bills, month, status = '') {
  const days = new Map(), outside = [];
  for (const bill of bills) for (const date of bill.dates) {
    if (status && date.status !== status) continue;
    const when = isoDay(date.source);
    if (!when) outside.push({bill,date});
    else if (when.startsWith(month + '-')) {
      if (!days.has(when)) days.set(when, []);
      days.get(when).push({bill,date});
    }
  }
  return {days, outside};
}
function offsetMonth(month, delta) {
  const d = new Date(month + '-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}
export function monthBounds(month) {
  const first=new Date(month+'-01T00:00:00Z');
  const last=new Date(first);
  last.setUTCMonth(last.getUTCMonth()+1,0);
  return {weekday:first.getUTCDay(),length:last.getUTCDate(),
    previous:month==='0001-01'?null:offsetMonth(month,-1),
    next:month==='9999-12'?null:offsetMonth(month,1)};
}
function el(tag, text = '', cls = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
function action(label, run, cls = '') {
  const btn = el('button', label, cls);
  btn.type = 'button'; btn.onclick = run;
  return btn;
}
const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
function statusBadge(date) {
  const badge = el('span', dateLabel(date.status), 'bill-status');
  badge.dataset.status = date.status;
  return badge;
}

export function createBillBrowser(root, {icon, open, engineLabel}) {
  const get = id => root.querySelector('#'+id);
  const search=get('bill-query'), filter=get('bill-status-filter'), order=get('bill-sort');
  const list=get('bill-table'), calendar=get('bill-calendar'), reset=get('bill-reset');
  let bills=[], matter='', month='', selected='', view='list', locked=true;
  const firstMonth = rows => rows.map(b=>orderedDay(b,filter.value,'old')).filter(Boolean).sort()[0]?.slice(0,7) ||
    new Date().toISOString().slice(0,7);
  function openBill(bill, fieldId) {
    if (bill.kind === 'follow-up' && locked) return;
    open(bill, fieldId);
  }
  function sourceDate(d) {
    return d.source ? pretty(d.source) : 'No verified date';
  }
  function decisions(box, d, identify = false) {
    const wrap=el('div','','bill-decision');
    if (identify) wrap.append(el('small',sourceDate(d),'bill-correction'));
    wrap.append(statusBadge(d));
    if (d.status === 'Corrected') wrap.append(el('span', 'Corrected to ' + d.value, 'bill-correction'));
    box.append(wrap);
  }
  function openButton(bill, fieldId, calendarButton = false) {
    const label = bill.kind === 'therapy' ? 'Open therapy bill' : bill.kind === 'follow-up' ? 'Open follow-up bill' : 'Open review';
    const btn=action(calendarButton ? bill.title : label, () => openBill(bill,fieldId),
      calendarButton ? 'bill-agenda-link' : 'btn');
    btn.setAttribute('aria-label', calendarButton ? 'Open '+bill.title : bill.kind ? label : label+' for '+bill.title);
    btn.disabled = bill.kind === 'follow-up' && locked;
    if (!calendarButton && bill.kind) btn.id=bill.kind === 'therapy' ? 'sample':'conflict';
    if (btn.disabled) {
      btn.title='Approve the first treatment date to compare these samples.';
      btn.setAttribute('aria-describedby','compare-hint');
    }
    if (!calendarButton && ((bill.kind === 'therapy' && locked) || (bill.kind === 'follow-up' && !locked))) btn.classList.add('featured');
    if (!calendarButton) btn.append(icon('arrow-right'));
    return btn;
  }
  function drawList(rows) {
    const out=get('bill-rows');
    const fragment=document.createDocumentFragment();
    for (const b of rows) {
      const item=el('li'), who=el('div','','file-cell'), info=el('div');
      const source=b.kind ? 'Example' : (engineLabel(b.review) || 'Saved');
      info.append(el('h3',b.title),el('span',[source,b.provider,b.amount].filter(Boolean).join(' · ')));
      if (b.review?.category && b.review.category !== 'Medical Bill')
        info.append(el('small','Filed under '+b.review.category));
      who.append(icon('file-earmark-text'),info);
      const when=el('div','','date-cell'), states=el('div','','status-cell');
      for (const d of b.dates) {
        when.append(el('div',sourceDate(d)));
        decisions(states,d,b.dates.length>1);
      }
      if (b.kind) states.querySelector('[data-status]').id=b.kind==='therapy'?'therapy-status':'followup-status';
      item.append(who,when,states,openButton(b));
      fragment.append(item);
    }
    out.replaceChildren(fragment);
  }
  function drawCalendar(rows) {
    const date=new Date(month+'-01T00:00:00Z');
    const name=fmtMonth.format(date);
    get('bill-month-title').textContent=name;
    const bounds=monthBounds(month);
    get('bill-prev').disabled=!bounds.previous;
    get('bill-next').disabled=!bounds.next;
    const {days,outside}=monthEntries(rows,month,filter.value);
    if (!days.has(selected)) selected='';
    const tbody=get('bill-days'), lines=document.createDocumentFragment();
    const length=bounds.length;
    let n=1-bounds.weekday;
    while (n <= length) {
      const tr=el('tr');
      for(let i=0;i<7;i++,n++) {
        const cell=el('td');
        if(n>0 && n<=length) {
          const key=month+'-'+String(n).padStart(2,'0'), events=days.get(key);
          if(events) {
            const btn=action(String(n),()=>{
              selected=selected===key?'':key; render();
              get('bill-days').querySelector('[data-day="'+key+'"]')?.focus({preventScroll:true});
            },'bill-day');
            btn.dataset.day=key;
            btn.setAttribute('aria-label',pretty(key)+', '+count(new Set(events.map(e=>e.bill.key)).size,'bill'));
            btn.setAttribute('aria-pressed',String(key===selected));
            cell.append(btn);
          } else cell.append(el('span',String(n),'bill-day-plain'));
        }
        tr.append(cell);
      }
      lines.append(tr);
    }
    tbody.replaceChildren(lines);
    const agenda=get('bill-agenda');
    agenda.replaceChildren();
    const dates=[...days.keys()].sort().filter(key => !selected || key===selected);
    const hh=el('div','','bill-agenda-head');
    hh.append(el('h3',selected ? pretty(selected) : 'Bills this month'));
    if (selected) hh.append(action('Show whole month',()=>{selected='';render();get('bill-days').querySelector('button')?.focus();},'bill-text-link'));
    agenda.append(hh);
    function entry({bill,date:d}, other) {
      const row=el('div','','bill-agenda-item');
      row.append(el('span',other ? sourceDate(d) : selected ? 'Source date' : pretty(d.source),'bill-agenda-date'),openButton(bill,d.id,true));
      decisions(row,d);
      return row;
    }
    for (const key of dates) for(const event of days.get(key)) agenda.append(entry(event,false));
    if (!dates.length) {
      agenda.append(el('p','No matching bills dated this month.','bill-help'));
      if (rows.some(b=>orderedDay(b,filter.value,'old'))) {
        const jump=action('Go to first matching date',()=>{month=firstMonth(rows);selected='';render();get('bill-prev').focus();},'bill-text-link');
        agenda.append(jump);
      }
    }
    if (outside.length) {
      agenda.append(el('h3','Outside the calendar','bill-outside'));
      agenda.append(el('p','No verified YYYY-MM-DD source date.','bill-help'));
      outside.forEach(event=>agenda.append(entry(event,true)));
    }
  }
  function render() {
    const rows=visibleBills(bills,search.value,filter.value,order.value);
    const hasFilters=Boolean(search.value || filter.value || order.value !== 'old');
    reset.hidden=!hasFilters;
    get('bill-count').textContent=count(rows.length,'bill')+(rows.length!==bills.length?' of '+bills.length:'');
    get('bill-list-toggle').setAttribute('aria-pressed',String(view==='list'));
    get('bill-calendar-toggle').setAttribute('aria-pressed',String(view==='calendar'));
    get('bill-order-label').hidden=view!=='list';
    list.hidden=view!=='list' || !rows.length;
    calendar.hidden=view!=='calendar' || !rows.length;
    get('bill-empty').hidden=!!rows.length;
    get('bill-empty').textContent=bills.length ? 'No bills match these filters.' : 'No medical bills in this case yet. Review a fictional bill to add it here.';
    get('compare-hint').hidden=!locked || !rows.some(b=>b.kind==='follow-up');
    if (view==='calendar' && !month) month=firstMonth(rows);
    if(view==='list') drawList(rows); else drawCalendar(rows);
    root.dispatchEvent(new CustomEvent('bill-view-change',{bubbles:true,detail:{view,month,selected}}));
  }
  function clear() {search.value='';filter.value='';order.value='old';selected='';month='';}
  search.oninput = () => {selected='';month='';render();};
  filter.onchange = () => {selected='';month='';render();};
  order.onchange = render;
  reset.onclick = () => {clear();render();search.focus();};
  get('bill-list-toggle').onclick=()=>{view='list';render();};
  get('bill-calendar-toggle').onclick=()=>{
    view='calendar';render();
    if(matchMedia('(max-width:40rem)').matches && root.getBoundingClientRect().top>80)
      root.scrollIntoView({block:'start'});
  };
  function moveMonth(direction) {
    const target=monthBounds(month)[direction];
    if(target){month=target;selected='';render();}
  }
  get('bill-prev').onclick=()=>moveMonth('previous');
  get('bill-next').onclick=()=>moveMonth('next');
  return function update(active, records, samples) {
    if(matter!==active){clear();view='list';matter=active;}
    bills=collectBills(active,records,samples);
    const first=bills.find(b=>b.kind==='therapy'),second=bills.find(b=>b.kind==='follow-up');
    locked=!first?.dates.some(d=>['Approved','Corrected'].includes(d.status)) && !second?.review;
    render();
  };
}

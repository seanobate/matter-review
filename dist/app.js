import {extract} from './extract.mjs';
import {normalizeDocument,missingFields,findConflicts,validateBackup} from './review-model.mjs';
const $ = id => document.getElementById(id);
const key = 'cen4010-matter-review-v1';
let state = {reviews:[], current:null};
let storageAvailable = true;
let analyzing = false;
try { const saved=JSON.parse(localStorage.getItem(key)); if(saved) { validateBackup(saved); state=saved; } } catch { storageAvailable=false; }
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
function decide(fact,status,input) {
  const review=current();
  if(!$('reviewer').value.trim()) { message('Enter your reviewer name before making a decision.'); $('reviewer').focus(); return; }
  if($('document').value!==review.text || $('matter').value!==review.matter) { message('Analyze the changed document before reviewing suggestions.'); return; }
  if(status==='Approved' && review.matterConfirmed===false) {message('Confirm the selected matter before approving details.');return;}
  if(status==='Approved' && !input.value.trim()) { message('Enter a value or reject this suggestion.'); input.focus(); return; }
  fact.value=input.value.trim() || fact.value;
  fact.status=status==='Approved' && fact.original!==fact.value ? 'Corrected' : status;
  if(status==='Escalated') {
    review.tasks ||= [];
    if(!review.tasks.some(task=>task.factId===fact.id && task.status==='Open')) {
      review.tasks.push({id:crypto.randomUUID(),factId:fact.id,title:`Review ${fact.label}: ${fact.value}`,owner:'',due:'',notes:'',status:'Open',createdAt:new Date().toISOString()});
    }
  }
  fact.reviewer=$('reviewer').value.trim(); fact.reviewedAt=new Date().toISOString();
  log(review,fact.status,`${fact.label}: ${fact.original} → ${fact.value}`);
  save();render();if(storageAvailable) message('Review decision saved.');
}
function render() {
  const review=current(); $('metadata').textContent=review ? `${review.filename || 'Pasted document'} · Received ${new Date(review.createdAt).toLocaleString()} · Uploaded by ${review.uploader || 'Not recorded in earlier version'} · From ${review.origin || 'Not recorded'} · ${review.engine === 'on-device' ? 'On-device AI' : review.engine === 'openai' ? 'Earlier AI extraction' : 'Rule-based extraction'}` : ''; $('facts').replaceChildren(); $('warnings').replaceChildren();
  $('count').textContent=review ? `${review.facts.filter(f=>f.status==='Pending Review').length} pending` : '';
  if(!review) $('facts').append(node('div','Load a sample or upload a text document to begin.','empty'));
  else {
    const ids=review.facts.filter(f=>f.label==='Matter ID');
    if(review.matterConfirmed===false) {
      const match=ids.length ? ids.map(fact=>fact.original).join(', ') : 'none found';
      const warning=node('div',`Matter match needs review. ID in source: ${match}. Selected matter: ${review.matter}.`,'alert');
      warning.append(button('Confirm selected matter',()=>{
        if(!$('reviewer').value.trim() || $('document').value!==review.text) {
          message('Enter a reviewer name and analyze the current document before confirming.');
          return;
        }
        review.matterConfirmed=true;
        log(review,'Matter confirmed',review.matter);
        save();render();if(storageAvailable) message('Matter confirmed.');
      }));
      $('warnings').append(warning);
    }
    if(state.reviews.some(r=>r.id!==review.id && r.matter===review.matter && r.text===review.text)) $('warnings').append(node('div','Possible duplicate document. An identical document exists in this matter.','alert'));
    const missing=missingFields(review);
    if(missing.length) $('warnings').append(node('div',`Missing expected fields: ${missing.join(', ')}. Review the original document manually.`,'alert'));
    if(!review.facts.length) $('facts').append(node('div','No supported fields were found. Try labels such as Provider, Treatment date, or Amount. Review this document manually.','empty'));
    for(const fact of review.facts) {
      const item=node('article','','fact'); const head=node('div','','fact-head');head.append(node('strong',fact.label),node('span',fact.status,`badge ${fact.status}`));item.append(head);
      const input=node('input','');input.value=fact.value;input.setAttribute('aria-label',`${fact.label} value`);item.append(input);
      const prior=findConflicts(review,fact,state.reviews);
        if(prior.length) {
        const flag=node('div','Possible discrepancy. Check whether the sources describe the same event.','alert');
        for(const other of prior.slice(0,5)) {
          const sourceReview=state.reviews.find(r=>r.id===other.documentId);
          flag.append(button(`Earlier source · ${other.source}`,()=>showSource(sourceReview,other),'source'));
        }
        item.append(flag);
      }
      item.append(button(`Source · ${fact.source}`,()=>showSource(review,fact),'source'));
      const actions=node('div','','actions');actions.append(button('Approve',()=>decide(fact,'Approved',input),'primary'),button('Reject',()=>decide(fact,'Rejected',input)),button('Escalate',()=>decide(fact,'Escalated',input)));item.append(actions);$('facts').append(item);
    }
  }
  const reviews=state.reviews.filter(r=>r.matter===$('matter').value);
  renderLibrary(reviews);
  renderTasks(reviews);
  const approved=reviews.flatMap(r=>r.facts.filter(f=>['Approved','Corrected'].includes(f.status)).map(f=>[f.label,f.value,f.source,f.reviewer]));
  $('record').replaceChildren(table(['Detail','Approved value','Source','Reviewer'],approved));
  const history=reviews.flatMap(r=>r.history).sort((a,b)=>new Date(b.at)-new Date(a.at)).map(h=>[new Date(h.at).toLocaleString(),h.reviewer,h.action,h.detail]);
  $('history').replaceChildren(table(['Time','Reviewer','Action','Detail'],history));
}

const views = [...document.querySelectorAll('.view')];
const viewLinks = [...document.querySelectorAll('[data-view]')];

function showView(viewName) {
  const activeView = views.find(view => view.id === viewName) || $('review');
  for (const view of views) view.hidden = view !== activeView;
  for (const link of viewLinks) {
    if (link.dataset.view === activeView.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

window.addEventListener('hashchange', () => {
  showView(location.hash.slice(1));
  window.scrollTo(0, 0);
});
showView(location.hash.slice(1));

function openReview(review) {
  state.current=review;
  save();
  restore();
  message('Opened saved review.');
  if ($('review').hidden) {
    showView('review');
    history.pushState(null, '', '#review');
    window.scrollTo(0, 0);
  }
  $('document').focus();
}
function showSource(review,fact) {
  if(current()?.id!==review.id || $('document').value!==review.text) openReview(review);
  $('document').focus();
  $('document').setSelectionRange(fact.offset,fact.offset+fact.source.length);
}
function renderLibrary(reviews) {
  const query=$('search').value.toLowerCase().trim();
  const filtered=reviews.filter(review=>(review.text+' '+review.category+' '+(review.filename || '')).toLowerCase().includes(query));
  const container=$('library');
  container.replaceChildren();
  if(!filtered.length) { container.append(node('p',query?'No matching documents.':'No saved documents for this matter.','muted')); return; }
  for(const review of [...filtered].reverse()) {
    const row=node('article','','fact');
    const title=review.filename || review.text.split('\n').find(line=>line.trim()) || 'Untitled document';
    row.append(node('strong',title),node('div',`${review.id===current()?.id?'Current review · ':''}${review.category} · ${new Date(review.createdAt).toLocaleString()} · ${review.facts.filter(f=>f.status==='Pending Review').length} pending`,'muted'));
    row.append(button('Open review',()=>openReview(review)));
    container.append(row);
  }
}
function renderTasks(reviews) {
  const container=$('tasks');
  container.replaceChildren();
  let count=0;
  for(const review of reviews) {
    for(const task of review.tasks || []) {
      count++;
      const item=node('article','','fact');
      const head=node('div','','fact-head');
      head.append(node('strong',task.title),node('span',task.status,'badge'));
      item.append(head);
      const fields={};
      for(const [name,label,type] of [['owner','Assigned to','text'],['due','Due date','date'],['notes','Follow-up notes','text']]) {
        const id=`${task.id}-${name}`;
        const caption=node('label',label);caption.htmlFor=id;
        const field=node('input','');field.id=id;field.type=type;field.value=task[name];field.maxLength=1000;
        fields[name]=field;
        item.append(caption,field);
      }
      const update=(complete)=>{
        if(!$('reviewer').value.trim()) {message('Enter your reviewer name before updating follow-up.');return;}
        if(complete && !fields.notes.value.trim()) {message('Add a resolution note before completing this item.');fields.notes.focus();return;}
        for(const name of Object.keys(fields)) task[name]=fields[name].value.trim();
        if(complete) task.status='Completed';
        task.updatedAt=new Date().toISOString();
        log(review,complete?'Follow-up completed':'Follow-up updated',`${task.title} | Owner: ${task.owner || 'Unassigned'} | Due: ${task.due || 'Not set'} | ${task.notes}`);
        save();render();
        if(storageAvailable) message(complete?'Follow-up completed.':'Follow-up saved.');
      };
      const actions=node('div','','actions');
      actions.append(button('Open source review',()=>openReview(review)),button('Save follow-up',()=>update(false)));
      if(task.status==='Open') actions.append(button('Mark completed',()=>update(true),'primary'));
      item.append(actions);container.append(item);
    }
  }
  if(!count) container.append(node('p','Escalate a suggested detail to create a follow-up item.','muted'));
}
$('search').oninput=()=>renderLibrary(state.reviews.filter(review=>review.matter===$('matter').value));

function restore() {
  const review=current();if(review){$('filename').value=review.filename || 'Pasted document';$('origin').value=review.origin || ''; $('document').value=review.text;$('matter').value=review.matter;$('category').value=review.category;}
  render();
}
async function analyze() {
  if(analyzing) return;
  const text=$('document').value;
  if(!text.trim()) {message('Load or paste a document first.');return;}
  if(text.length>1000000) {message('Please use a document under 1 MB.');return;}
  if(!$('reviewer').value.trim()){message('Enter your reviewer name.');return;}
  const matter=$('matter').value;
  const filename=$('filename').value.trim() || 'Pasted document';
  const origin=$('origin').value.trim();
  const uploader=$('reviewer').value.trim();
  const ai=$('engine').value==='ai';
  const engine=ai?'on-device':'pattern-based';
  const existing=state.reviews.find(r=>normalizeDocument(r.text)===normalizeDocument(text) && r.matter===matter && (r.engine || 'pattern-based')===engine);
  if(existing){state.current=existing;save();restore();message('Duplicate detected. Opened the saved review instead of creating another copy.');return;}
  let result;
  if(ai) {
    if(!$('fictional').checked) { message('Confirm that the text is fictional before using AI.'); return; }
    if(text.length>4000) { message('AI mode supports up to 4,000 characters.'); return; }
    analyzing=true;
    $('analyze').disabled=true;
    message('Extracting candidate details…');
    try {
      const response=await fetch('/api/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,fictional:true})});
      const data=await response.json();
      if(!response.ok) {message(data.error || 'AI extraction could not finish.');return;}
      result=data;
    } catch { message('The local AI service could not be reached. Retry or choose Rules.'); return; }
    finally { analyzing=false; $('analyze').disabled=false; }
    if(text!==$('document').value || matter!==$('matter').value) {
      message('Document or matter changed during extraction. Analyze the current selection.');
      return;
    }
  } else {
    result=extract(text);
  }
  const ids=result.facts.filter(fact=>fact.label==='Matter ID');
  const matterConfirmed=ids.length>0 && ids.every(fact=>fact.value===matter);
  const review={filename,origin,uploader,engine,matterConfirmed,id:crypto.randomUUID(),matter,text,category:result.category,createdAt:new Date().toISOString(),facts:result.facts.map(f=>({...f,original:f.value})),history:[]};
  log(review,'Analyzed',ai?'AI suggestions verified against source text and queued for human review.':'Rule-based suggestions generated for human review.');state.reviews.push(review);state.current=review;$('category').value=result.category;save();render();if(storageAvailable)message('Suggestions ready. Select a source to locate it in the document.');
}
function sample(conflict=false) {
  if(analyzing) return;
  $('fictional').checked=false;
  $('filename').value=conflict?'Fictional bill with discrepancy.txt':'Fictional therapy bill.txt';$('origin').value='Harbor Physical Therapy';
  $('matter').value='PI-1042';$('document').value=`FICTIONAL MEDICAL BILL\nMatter: PI-1042\nPatient: Jordan Ellis\nProvider: Harbor Physical Therapy\nTreatment date: ${conflict?'2026-10-19':'2026-10-12'}\nAmount: ${conflict?'$425.00':'$325.00'}\n\nTherapy session following a fictional motor vehicle incident.\nAll names and details in this sample are fictional.`;
  if($('engine').value==='ai') {state.current=null;render();message('Sample loaded. Confirm fictional content, then analyze.');return;}
  analyze();
}
$('sample').onclick=()=>sample();$('conflict').onclick=()=>sample(true);$('analyze').onclick=analyze;
$('clear').onclick=()=>{state.current=null;$('document').value='';$('file').value='';$('filename').value='';$('origin').value='';$('category').value='Other';save();render();message('Ready for a new document.');};
$('matter').onchange=()=>{state.current=null;save();render();message('Matter changed. Analyze the document for this matter before reviewing.');};
$('category').onchange=()=>{if(current()){current().category=$('category').value;log(current(),'Category updated',$('category').value);save();}};
$('file').onchange=async event=>{const file=event.target.files[0];if(!file)return;$('fictional').checked=false;$('origin').value='';if(!/\.txt$/i.test(file.name)||file.size>1000000){message('Choose a TXT document up to 1 MB.');return;}try{$('document').value=await file.text();$('filename').value=file.name;state.current=null;save();render();message(`Loaded ${file.name}. Select a matter and analyze the document.`);}catch{message('The document could not be read. Try pasting its text.');}};
$('export').onclick=()=>{const data={exportedAt:new Date().toISOString(),...state};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=node('a','');a.href=url;a.download='matter-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
restore();if(!storageAvailable)message('Browser storage unavailable. Export your review to keep your work.');

$('print').onclick=()=>{document.querySelectorAll('details').forEach(item=>item.open=true);window.print();};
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
  try { localStorage.removeItem(key);state={reviews:[],current:null};$('document').value='';$('filename').value='';$('origin').value='';$('remove-confirm').value='';render();message('Browser workspace removed.'); }
  catch {message('Browser storage could not be cleared.');}
};

$('engine').onchange=()=>{$('ai-consent').hidden=$('engine').value!=='ai';$('fictional').checked=false;};
$('document').oninput=()=>{$('fictional').checked=false;};
if(location.hostname==='127.0.0.1') {
  fetch('/api/config').then(response=>response.ok?response.json():null).then(config=>{
    if(config?.aiAvailable) $('mode-options').hidden=false;
  }).catch(()=>{});
}

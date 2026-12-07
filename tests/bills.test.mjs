import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectBills, visibleBills, monthEntries, monthBounds, isoDay} from '../dist/bills.mjs';
const sample=[{kind:'therapy', title:'Therapy bill',source:'2026-10-12',reviewId:'r1'}];
function review(id, dates, extra={}) {
  let text='';
  const facts=dates.map(([source, value, status],i)=>{
    const quote='Treatment date: '+source, offset=text.length;
    text+=quote+'\n';
    return {id:id+i,label:'Treatment date',original:source,value:value||source,source:quote,offset,status:status||'Pending Review'};
  });
  return {id,category:'Medical Bill',matter:'PI-1042',text,filename:id+' bill',facts,...extra};
}
test('case bills respect the selected matter, saved categories and the exact linked sample review',()=>{
  const one=review('r1',[['2026-10-12']]), otherEngine=review('r2',[['2026-10-12']]),
    otherMatter=review('r3',[],{matter:'PI-1086'}), otherType=review('r4',[],{category:'Insurance Correspondence'});
  const all=[one,otherEngine,otherMatter,otherType];
  const bills=collectBills('PI-1042',all,sample);
  assert.deepEqual(bills.map(b=>b.key),['sample-therapy','review-r2']);
  assert.equal(bills[0].review,one);
  assert.deepEqual(collectBills('PI-1086',all,sample).map(b=>b.review.id),['r3']);
  assert.equal(collectBills('PI-1042',[otherType],[]).length,0);
  assert.equal(collectBills('PI-1042',[],sample)[0].dates[0].status,'Not reviewed');
});
test('calendar anchors multiple dates to their source, even after corrections and rejection',()=>{
  const bill=review('edit',[['2026-10-12','2026-11-12','Corrected'],['2026-10-19','','Rejected'],
    ['2026-10-19','','Pending Review'],['10/29/26','','Approved']]);
  const [b]=collectBills('PI-1042',[bill]);
  const {days,outside}=monthEntries([b],'2026-10');
  assert.equal(days.get('2026-10-12')[0].date.value,'2026-11-12');
  assert.equal(days.get('2026-10-19').length,2);
  assert.equal(outside[0].date.source,'10/29/26');
  assert.equal(monthEntries([b],'2026-11').days.size,0);
  assert.equal(monthEntries([b],'2026-10','Rejected').days.get('2026-10-19').length,1);
});
test('a custom filing category retains the detected bill type in the calendar',()=>{
  const custom=review('uploaded',[['2026-11-07']],{category:'Follow-up invoices',detectedCategory:'Medical Bill'});
  const reclassified=review('letter',[['2026-11-10']],{category:'Insurance Correspondence',detectedCategory:'Medical Bill'});
  const rows=collectBills('PI-1042',[custom,reclassified]);
  assert.deepEqual(rows.map(b=>b.review.id),['uploaded']);
  assert.equal(monthEntries(rows,'2026-11').days.get('2026-11-07')[0].bill.review.category,'Follow-up invoices');
});
test('invalid and unsupported dates stay outside the calendar, including malformed old evidence',()=>{
  for(const value of ['', '2026-02-30','01/02/26','2026-1-01','0000-01-01']) assert.equal(isoDay(value),null);
  assert.equal(isoDay('2028-02-29'),'2028-02-29');
  const bad=review('bad',[['2026-02-13']]);bad.facts[0].original='2026-02-12';
  const rows=collectBills('PI-1042',[bad,review('none',[])]);
  assert.deepEqual(monthEntries(rows,'2026-02').outside.map(e=>e.date.source),['','']);
  assert.equal(rows[1].dates[0].status,'Missing');
});
test('calendar navigation handles leap years and stops at the four-digit year limits',()=>{
  assert.deepEqual(monthBounds('0001-01'), {weekday:1,length:31,previous:null,next:'0001-02'});
  assert.deepEqual(monthBounds('9999-12'), {weekday:3,length:31,previous:'9999-11',next:null});
  assert.equal(monthBounds('2000-02').length,29);
  assert.equal(monthBounds('1900-02').length,28);
  assert.equal(monthBounds('2027-01').previous,'2026-12');
});
test('search, date filters and sorting use eligible source dates, with undated items last',()=>{
  const rows=collectBills('PI-1042',[
    review('y',[['2026-10-01','','Rejected'],['2026-12-01','2027-12-01','Corrected']]),
    review('a',[['2026-10-19']]),review('undated',[])
  ]);
  const names = result => result.map(b=>b.review.id);
  assert.deepEqual(names(visibleBills(rows,'','', 'old')),['y','a','undated']);
  assert.deepEqual(names(visibleBills(rows,'','', 'new')),['y','a','undated']);
  assert.deepEqual(names(visibleBills(rows,'','', 'name')),['a','undated','y']);
  assert.deepEqual(names(visibleBills(rows,'2027-12-01 bill','Corrected','old')),['y']);
  assert.equal(visibleBills(rows,'a bill','Missing','old').length,1);
});

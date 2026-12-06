import test from 'node:test';
import assert from 'node:assert/strict';
import {extract} from '../dist/extract.mjs';
import {dateGap,findConflicts,missingFields,validateBackup,normalizeDocument} from '../dist/review-model.mjs';
const text='MEDICAL BILL\nMatter: PI-1042\nPatient: Jordan Ellis\nProvider: Harbor Therapy\nTreatment date: 2026-10-12\nAmount: $325.00';
function review(id='a',source=text) {
  const result=extract(source);
  return {id,matter:'PI-1042',text:source,category:result.category,createdAt:'2026-11-29T12:00:00Z',facts:result.facts.map(f=>({...f,original:f.value})),history:[]};
}
test('extracts a bill and preserves exact source locations',()=>{
  const r=review();assert.equal(r.facts.length,5);assert.equal(r.category,'Medical Bill');
  for(const fact of r.facts) assert.equal(r.text.slice(fact.offset,fact.offset+fact.source.length),fact.source);
  assert.deepEqual(missingFields(r),[]);
});
test('empty labels never consume the next line',()=>{
  const r=review('b','MEDICAL BILL\nProvider:\nAmount: $45.00');
  assert.equal(r.facts.some(f=>f.label==='Provider'),false);
  assert.ok(missingFields(r).includes('Provider'));
});
test('unreadable documents return no invented facts',()=>{assert.equal(extract('???').facts.length,0);});
test('normalizes Windows newlines for duplicate comparison',()=>{assert.equal(normalizeDocument(text),normalizeDocument(text.replaceAll('\n','\r\n')+'\n'));});
test('finds discrepancies for the same provider but excludes other providers and matters',()=>{
  const first=review();first.facts.forEach(f=>f.status='Approved');
  const second=review('b',text.replace('$325.00','$425.00'));
  const amount=second.facts.find(f=>f.label==='Amount');
  assert.equal(findConflicts(second,amount,[first,second]).length,1);
  const third=review('c',text.replace('Harbor Therapy','Other Clinic'));third.facts.forEach(f=>f.status='Approved');
  assert.equal(findConflicts(second,amount,[third,second]).length,0);
  first.matter='PI-1086';assert.equal(findConflicts(second,amount,[first]).length,0);
});
test('accepts older backups with no follow-up array',()=>{assert.equal(validateBackup({reviews:[review()]}).length,1);});
test('rejects corrupt source references and duplicate IDs',()=>{
  const r=review();r.facts[0].offset=10000;assert.throws(()=>validateBackup({reviews:[r]}));
  assert.throws(()=>validateBackup({reviews:[review(),review()]}));
});
test('rejects invalid task relationships and statuses',()=>{
  const r=review();r.tasks=[{id:'t',factId:'missing',title:'x',owner:'',due:'',notes:'',createdAt:'now',status:'Open'}];
  assert.throws(()=>validateBackup({reviews:[r]}));
});

test('date comparison counts exact calendar days and skips invalid or ambiguous dates', () => {
  assert.equal(dateGap('2026-10-12', '2026-10-19'), 7);
  assert.equal(dateGap('2026-10-19', '2026-10-12'), 7);
  assert.equal(dateGap('2026-10-12', '2026-10-12'), 0);
  assert.equal(dateGap('2024-02-28', '2024-03-01'), 2);
  assert.equal(dateGap('2026-03-08', '2026-03-09'), 1);
  for (const value of ['2026-02-29', '2026-00-12', '10/12/26', '', '2026-10-12T06:30Z']) {
    assert.equal(dateGap(value, '2026-10-12'), null);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extractWithLocalModel, validateCandidates} from '../server/ai-extraction.mjs';

const document = 'Client Jordan Ellis paid $325.00.';
const candidate = {label: 'Amount', value: '$325.00', quote: document};
test('returns a uniquely located candidate in pending status', () => {
  assert.deepEqual(validateCandidates(document, {category: 'Medical Bill', facts: [candidate, candidate]}).facts, [{
    id: 'Amount-0-25', label: 'Amount', value: '$325.00', source: document, offset: 0, status: 'Pending Review'
  }]);
});
test('drops invented, mismatched, repeated and unsupported source claims', () => {
  const facts = [
    {...candidate, quote: 'This text is absent'},
    {...candidate, value: '$425.00'},
    {...candidate, label: 'Claim value'},
    {...candidate, value: 'Ellis', quote: 'Ellis'}
  ];
  assert.equal(validateCandidates(`${document} Ellis`, {category: 'Medical Bill', facts}).facts.length, 0);
});
test('parses on-device output and passes the exact source text to the model', async () => {
  const generate = async input => {
    assert.equal(input, document);
    return JSON.stringify({category: 'Medical Bill', facts: [candidate]});
  };
  assert.equal((await extractWithLocalModel(document, generate)).facts.length, 1);
});
test('rejects unavailable models and malformed output before a review is saved', async () => {
  await assert.rejects(extractWithLocalModel(document, async () => {throw new Error('unavailable');}));
  await assert.rejects(extractWithLocalModel(document, async () => 'not JSON'));
  await assert.rejects(extractWithLocalModel('Matter: PI-1042', async () => '{"category":"Other"}'));
});

const appleResult = facts => async () => JSON.stringify({category:'Medical Bill', facts});

test('Mac mode recovers the omitted ID from the incomplete bill without filling blank fields', async () => {
  const bill = await readFile(new URL('../samples/fictional-missing-fields.txt', import.meta.url), 'utf8');
  const {facts} = await extractWithLocalModel(bill, appleResult([
    {label:'Client', value:'Jordan Ellis', quote:'Patient: Jordan Ellis'},
    {label:'Amount', value:'$85.00', quote:'Amount: $85.00'}
  ]));
  assert.deepEqual(facts.map(f => f.label), ['Matter ID','Client','Amount']);
  const [id] = facts;
  assert.equal(id.value, 'PI-1042');
  assert.equal(id.source, 'Matter: PI-1042');
  assert.equal(id.offset, bill.indexOf(id.source));
  assert.ok(facts.every(f => f.status === 'Pending Review'));
});

test('Mac mode keeps one source ID even when the model repeats it, mislabels it or invents another', async () => {
  const text = 'Fictional bill\r\n  Case ID:\tPI-1086\r\nClaim: C-9';
  const match = {label:'Matter ID', value:'PI-1086', quote:'PI-1086'};
  const {facts} = await extractWithLocalModel(text, appleResult([
    match, match, {...match, label:'Claim number'}, {...match, value:'PI-1042'},
    {label:'Claim number',value:'C-9', quote:'Claim: C-9'}
  ]));
  assert.deepEqual(facts.map(f=>f.value), ['PI-1086','C-9']);
  assert.equal(facts[0].source, 'Case ID:\tPI-1086');
  assert.equal(facts[0].offset, text.indexOf('Case ID'));
  assert.equal(facts[0].status, 'Pending Review');
});

test('Mac mode declines missing, unlabeled, partial, repeated or conflicting matter IDs', async () => {
  for (const text of [
    'Matter:\nPI-1042', 'Mentioned PI-1042', 'Claim number: PI-1042',
    'Matter: PI-10423', 'Matter: PI-1042-A', 'Case: PI-1042 or PI-1086',
    'Matter: PI-1042\nMatter: PI-1042', 'Case ID: PI-1042\nMatter: PI-1086',
    'Matter: PI-1042\nSee PI-1086', 'Matter: PI-1042\nCase ID: invalid'
  ]) {
    const {facts} = await extractWithLocalModel(text, appleResult([
      {label:'Matter ID', value:'PI-1042', quote:text}
    ]));
    assert.equal(facts.some(f => f.label === 'Matter ID'), false, text);
  }
  // A live Apple response labeled the second PI number as a claim number.
  const {facts} = await extractWithLocalModel('Matter: PI-1042\nReference: PI-1086', appleResult([
    {label:'Claim number', value:'PI-1086', quote:'Reference: PI-1086'}
  ]));
  assert.deepEqual(facts, []);
});

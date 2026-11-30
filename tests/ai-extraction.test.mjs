import test from 'node:test';
import assert from 'node:assert/strict';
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
});

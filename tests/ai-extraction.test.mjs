import test from 'node:test';
import assert from 'node:assert/strict';
import {extractWithOpenAI, validateCandidates} from '../server/ai-extraction.mjs';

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
test('parses structured model output and disables response storage', async () => {
  const fetcher = async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(options.body);
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    return Response.json({status: 'completed', output: [{type: 'message', content: [{
      type: 'output_text', text: JSON.stringify({category: 'Medical Bill', facts: [candidate]})
    }]}]});
  };
  assert.equal((await extractWithOpenAI(document, {apiKey: 'mock-key', model: 'mock', fetcher})).facts.length, 1);
});
test('rejects refusals and provider errors before any review is saved', async () => {
  for (const response of [new Response('', {status: 429}), Response.json({status: 'completed',output: [{type: 'message',content: [{type: 'refusal'}]}]})]) {
    await assert.rejects(extractWithOpenAI(document, {apiKey: 'mock-key', model: 'mock', fetcher: async () => response}));
  }
});

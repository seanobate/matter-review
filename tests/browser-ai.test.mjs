import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createBrowserExtractor} from '../dist/browser-fields.mjs';
import {encode} from '../dist/ai/encoder.mjs';
import {missingFields} from '../dist/review-model.mjs';

// Execute the bundled model. Node reads the same assets from disk that the
// browser downloads by GET. Nothing in the document goes into a URL.
test('MiniLM maps unfamiliar bill headings and retains exact source evidence', async t => {
  const progress = [];
  let modelBytes;
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.protocol, 'file:');
    const bytes = await readFile(url);
    if (url.pathname.endsWith('.onnx')) modelBytes = bytes.byteLength;
    return new Response(bytes, {headers:{'Content-Length':bytes.byteLength}});
  });
  const extract = await createBrowserExtractor(headings => encode(headings, event => progress.push(event)));
  assert.equal(progress[0].stage, 'download');
  assert.deepEqual(progress.at(-2), {stage:'download', received:modelBytes, total:modelBytes});
  assert.equal(progress.at(-1).stage, 'prepare');
  const initialized = progress.length;
  const document = [
    'FICTIONAL BILL', 'Case ID: PI-1042', 'Injured party: Jordan Ellis',
    'Billing facility: Harbor Therapy', 'Date patient received care: 2026-10-19',
    'Total payable: $425.00', 'Client address: Demo Street', 'Insured name: Morgan Reed'
  ].join('\n');
  const result = await extract(document);
  assert.equal(result.category, 'Medical Bill');
  assert.deepEqual(result.facts.map(({label, value}) => [label, value]), [
    ['Matter ID', 'PI-1042'], ['Client', 'Jordan Ellis'], ['Provider', 'Harbor Therapy'],
    ['Treatment date', '2026-10-19'], ['Amount', '$425.00']
  ]);
  for (const {offset, source, status} of result.facts) {
    assert.equal(document.slice(offset, offset + source.length), source);
    assert.equal(status, 'Pending Review');
  }

  const incomplete = await readFile(new URL('../samples/fictional-missing-fields.txt', import.meta.url), 'utf8');
  assert.deepEqual(missingFields(await extract(incomplete)), ['Provider', 'Treatment date']);
  const repeated = await extract('Provider: Harbor\nProvider: Harbor\nDate of birth: 2000-01-01');
  assert.deepEqual(repeated.facts, []);
  assert.equal(progress.length, initialized, 'Saved model should not repeat download progress');
});

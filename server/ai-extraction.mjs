import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {categories} from '../dist/review-model.mjs';

export const maxModelText = 4000;
const labels = ['Matter ID', 'Client', 'Provider', 'Treatment date', 'Amount', 'Claim number', 'Event'];
const executable = fileURLToPath(new URL('../.build/matter-review-model', import.meta.url));

function runModel(args, input, timeout) {
  return new Promise((resolve, reject) => {
    const child = execFile(executable, args, {timeout, maxBuffer: 128 * 1024}, (error, stdout) => {
      if (error) reject(new Error('On-device model process failed'));
      else resolve(stdout);
    });
    // The helper can exit before it reads standard input.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

export async function isLocalModelAvailable() {
  if (process.platform !== 'darwin') return false;
  try {
    await runModel(['--check'], '', 3000);
    return true;
  } catch {
    return false;
  }
}

export function validateCandidates(text, output) {
  if (!categories.includes(output?.category) || !Array.isArray(output.facts)) {
    throw new Error('Unexpected extraction response');
  }
  const facts = [];
  const seen = new Set();
  for (const candidate of output.facts.slice(0, 40)) {
    if (!candidate || !labels.includes(candidate.label) || typeof candidate.value !== 'string' ||
        typeof candidate.quote !== 'string') continue;
    const value = candidate.value.trim();
    const quote = candidate.quote;
    if (!value || value.length > 250 || !quote.trim() || quote.length > 600 || !quote.includes(value)) continue;
    const offset = text.indexOf(quote);
    if (offset < 0 || text.indexOf(quote, offset + 1) >= 0) continue;
    const id = `${candidate.label}-${offset}-${quote.indexOf(value)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    facts.push({id, label: candidate.label, value, source: quote, offset, status: 'Pending Review'});
  }
  return {category: output.category, facts};
}

export async function extractWithLocalModel(text, generate = input => runModel([], input, 25000)) {
  return validateCandidates(text, JSON.parse(await generate(text)));
}

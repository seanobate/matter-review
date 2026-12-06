import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateCandidates} from '../dist/model-validation.mjs';

export {validateCandidates, maxModelText} from '../dist/model-validation.mjs';

const executable = fileURLToPath(new URL('../.build/matter-review-model', import.meta.url));
const matterId = /^PI-\d{4}$/;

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

// Matter matching must not depend on whether Apple enumerates a field.
// Require one explicit label, one PI number in the document and no suffix.
// An empty or ambiguous match leaves the app's confirmation gate in force.
function sourceMatter(text) {
  const heading = /^(?:matter|case)(?:[ \t]+(?:id|number|no\.?|#))?[ \t]*:/i;
  const lines = text.split(/\r\n?|\n/).map(line => line.trim()).filter(line => heading.test(line));
  if (lines.length !== 1 || text.match(/\bPI-\d+/gi)?.length !== 1) return null;
  const quote = lines[0];
  const value = quote.slice(quote.indexOf(':') + 1).trim();
  return matterId.test(value) ? {label:'Matter ID', value, quote} : null;
}

export async function extractWithLocalModel(text, generate = input => runModel([], input, 25000)) {
  const output = JSON.parse(await generate(text));
  if (!Array.isArray(output?.facts)) throw new Error('Unexpected extraction response');
  const matter = sourceMatter(text);
  // Reserve standalone PI numbers for matter IDs, even on ambiguous documents.
  const facts = output.facts.filter(candidate =>
    candidate?.label !== 'Matter ID' &&
    !(typeof candidate?.value === 'string' && matterId.test(candidate.value.trim())));
  if (matter) facts.unshift(matter);
  return validateCandidates(text, {category:output.category, facts});
}

import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateCandidates} from '../dist/model-validation.mjs';

export {validateCandidates, maxModelText} from '../dist/model-validation.mjs';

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

export async function extractWithLocalModel(text, generate = input => runModel([], input, 25000)) {
  return validateCandidates(text, JSON.parse(await generate(text)));
}

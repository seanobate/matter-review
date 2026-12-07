import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extractWithLocalModel, isLocalModelAvailable, maxModelText} from './ai-extraction.mjs';

const port = Number(process.env.PORT || 4173);
const origin = `http://127.0.0.1:${port}`;
const localModelAvailable = await isLocalModelAvailable();
let modelBusy = false;
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/slides/', ['slides/index.html', 'text/html']],
  ['/slides/viewer.css', ['slides/viewer.css', 'text/css']],
  ['/slides/viewer.mjs', ['slides/viewer.mjs', 'text/javascript']],
  ['/slides/slides.mjs', ['slides/slides.mjs', 'text/javascript']],
  ['/slides/Matter-Review.pdf', ['slides/Matter-Review.pdf', 'application/pdf']],
  ...Array.from({length:9}, (_, i) => {
    const file = `slides/${i + 1}.webp`;
    return [`/${file}`, [file, 'image/webp']];
  }),
  ['/records.css', ['records.css', 'text/css']],
  ['/library.mjs', ['library.mjs', 'text/javascript']],
  ['/controls.css', ['controls.css', 'text/css']],
  ['/controls.mjs', ['controls.mjs', 'text/javascript']],
  ['/intake.css', ['intake.css', 'text/css']],
  ['/intake.mjs', ['intake.mjs', 'text/javascript']],
  ['/bills.css', ['bills.css', 'text/css']],
  ['/bills.mjs', ['bills.mjs', 'text/javascript']],
  ['/theme.css', ['theme.css', 'text/css']],
  ['/feedback.css', ['feedback.css', 'text/css']],
  ['/tasks.css', ['tasks.css', 'text/css']],
  ['/workspace.css', ['workspace.css', 'text/css']],
  ['/assets/bootstrap-components.css', ['assets/bootstrap-components.css', 'text/css']],
  ['/assets/icons.svg', ['assets/icons.svg', 'image/svg+xml']],
  ['/assets/matter-icon.svg', ['assets/matter-icon.svg', 'image/svg+xml']],
  ['/assets/public-sans-latin.woff2', ['assets/public-sans-latin.woff2', 'font/woff2']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/extract.mjs', ['extract.mjs', 'text/javascript']],
  ['/model-validation.mjs', ['model-validation.mjs', 'text/javascript']],
  ['/browser-fields.mjs', ['browser-fields.mjs', 'text/javascript']],
  ['/browser-worker.mjs', ['browser-worker.mjs', 'text/javascript']],
  ['/ai/encoder.mjs', ['ai/encoder.mjs', 'text/javascript']],
  ['/ai/model_quantized.onnx', ['ai/model_quantized.onnx', 'application/octet-stream']],
  ['/ai/ort.wasm.min.mjs', ['ai/ort.wasm.min.mjs', 'text/javascript']],
  ['/ai/ort-wasm-simd-threaded.mjs', ['ai/ort-wasm-simd-threaded.mjs', 'text/javascript']],
  ['/ai/ort-wasm-simd-threaded.wasm', ['ai/ort-wasm-simd-threaded.wasm', 'application/wasm']],
  ['/ai/tokenizer.json', ['ai/tokenizer.json', 'application/json']],
  ['/ai/tokenizer_config.json', ['ai/tokenizer_config.json', 'application/json']],
  ['/ai/tokenizers.mjs', ['ai/tokenizers.mjs', 'text/javascript']],
  ['/review-model.mjs', ['review-model.mjs', 'text/javascript']]
]);

function json(response, status, body) {
  response.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
  response.end(JSON.stringify(body));
}

async function analyze(request, response) {
  if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') {
    return json(response, 403, {error: 'Open the app at its printed local address.'});
  }
  if (!localModelAvailable) return json(response, 503, {error: 'On-device AI is unavailable. Use Rules or set up the local model and restart.'});
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 100000) return json(response, 413, {error: 'Document is too large for AI extraction.'});
  }
  let input;
  try { input = JSON.parse(body); }
  catch { return json(response, 400, {error: 'Invalid request body.'}); }
  if (input?.fictional !== true || typeof input.text !== 'string' || !input.text.trim() || input.text.length > maxModelText) {
    return json(response, 400, {error: 'Confirm fictional content and use up to 4,000 characters.'});
  }
  if (modelBusy) return json(response, 409, {error: 'The local model is working on another document. Try again shortly.'});
  modelBusy = true;
  try {
    const result = await extractWithLocalModel(input.text);
    json(response, 200, result);
  } catch {
    json(response, 502, {error: 'On-device extraction could not finish. Try a shorter document or choose Rules.'});
  } finally {
    modelBusy = false;
  }
}

createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.headers.host !== `127.0.0.1:${port}`) return json(response, 403, {error: 'Unexpected local host.'});
  if (request.method === 'POST' && request.url === '/api/extract') return analyze(request, response);
  if (request.method === 'GET' && request.url === '/api/config') return json(response, 200, {aiAvailable: localModelAvailable});
  const asset = request.method === 'GET' && assets.get(request.url.split('?', 1)[0]);
  if (!asset) return json(response, 404, {error: 'Not found.'});
  try {
    const content = await readFile(new URL(`../dist/${asset[0]}`, import.meta.url));
    response.writeHead(200, {'Content-Type': asset[1], 'Content-Length': content.length, 'Cache-Control': 'no-store'});
    response.end(content);
  } catch {
    json(response, 500, {error: 'App file could not be loaded.'});
  }
}).listen(port, '127.0.0.1', () => console.log(`Matter Review at ${origin} (Apple on-device AI ${localModelAvailable ? 'available on device' : 'unavailable'})`));

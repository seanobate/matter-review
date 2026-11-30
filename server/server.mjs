import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extractWithOpenAI, maxModelText} from './ai-extraction.mjs';

const port = Number(process.env.PORT || 4173);
const origin = `http://127.0.0.1:${port}`;
const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/extract.mjs', ['extract.mjs', 'text/javascript']],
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
  if (!apiKey) return json(response, 503, {error: 'AI extraction is unavailable. Use rules or configure a local API key.'});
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
    return json(response, 400, {error: 'Confirm fictional content and use up to 16,000 characters.'});
  }
  try {
    const result = await extractWithOpenAI(input.text, {apiKey, model});
    json(response, 200, result);
  } catch {
    json(response, 502, {error: 'AI extraction could not finish. Retry or use rules.'});
  }
}

createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (request.headers.host !== `127.0.0.1:${port}`) return json(response, 403, {error: 'Unexpected local host.'});
  if (request.method === 'POST' && request.url === '/api/extract') return analyze(request, response);
  if (request.method === 'GET' && request.url === '/api/config') return json(response, 200, {aiAvailable: Boolean(apiKey)});
  const asset = request.method === 'GET' && assets.get(request.url);
  if (!asset) return json(response, 404, {error: 'Not found.'});
  try {
    const content = await readFile(new URL(`../dist/${asset[0]}`, import.meta.url));
    response.writeHead(200, {'Content-Type': `${asset[1]}; charset=utf-8`, 'Cache-Control': 'no-store'});
    response.end(content);
  } catch {
    json(response, 500, {error: 'App file could not be loaded.'});
  }
}).listen(port, '127.0.0.1', () => console.log(`Matter Review at ${origin} (AI mode ${apiKey ? 'configured' : 'unavailable'})`));

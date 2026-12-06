import {env, InferenceSession, Tensor} from './ort.wasm.min.mjs';
import {Tokenizer} from './tokenizers.mjs';

const directory = new URL('./', import.meta.url);
const maxTokens = 256;
let resources;

async function load(name, report) {
  const response = await fetch(new URL(name, directory), {redirect: 'error'});
  if (!response.ok) throw new Error(`Could not load ${name} (${response.status}).`);
  if (name.endsWith('.json')) return response.json();
  if (!report || !response.body?.pipeThrough || !globalThis.TransformStream) return response.arrayBuffer();
  // Stream chunks are decoded. A compressed Content-Length would give false percentages.
  const encoding = response.headers.get('Content-Encoding');
  const total = (!encoding || encoding === 'identity') ? Number(response.headers.get('Content-Length')) : 0;
  let received = 0, last = -Infinity;
  const stream = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength;
      const now = performance.now();
      if (now - last >= 80 || received === total) {
        report({stage:'download', received, total});
        last = now;
      }
      controller.enqueue(chunk);
    }
  }));
  return new Response(stream).arrayBuffer();
}

async function initialize(report) {
  env.wasm.wasmPaths = directory.href;
  env.wasm.numThreads = 1;
  env.wasm.proxy = false;
  report?.({stage:'download'});
  const [vocabulary, settings, weights] = await Promise.all([
    load('tokenizer.json'),
    load('tokenizer_config.json'),
    load('model_quantized.onnx', report)
  ]);
  report?.({stage:'prepare'});
  const tokenizer = new Tokenizer(vocabulary, settings);
  const session = await InferenceSession.create(weights, {executionProviders: ['wasm']});
  return {tokenizer, session};
}

// A single unpadded sequence keeps dynamic quantization independent of other texts.
async function embed(text, tokenizer, session) {
  const {ids} = tokenizer.encode(text);
  if (ids.length > maxTokens) {
    ids[maxTokens - 1] = ids.at(-1); // Preserve the final [SEP] token.
    ids.length = maxTokens;
  }
  const shape = [1, ids.length];
  const result = await session.run({
    input_ids: new Tensor('int64', BigInt64Array.from(ids, BigInt), shape),
    attention_mask: new Tensor('int64', new BigInt64Array(ids.length).fill(1n), shape),
    token_type_ids: new Tensor('int64', new BigInt64Array(ids.length), shape)
  });
  const {dims, data} = result.last_hidden_state;
  const width = dims[2];
  const pooled = Array(width).fill(0);
  for (let i = 0; i < data.length; i++) pooled[i % width] += data[i];
  // Normalizing a sum gives the same unit vector as normalizing the mean.
  const norm = Math.hypot(...pooled);
  if (!Number.isFinite(norm) || norm === 0) throw new Error('Invalid model output.');
  return pooled.map(value => value / norm);
}

export async function encode(texts, report) {
  if (!texts.length) return [];
  resources ??= initialize(report).catch(error => {
    resources = undefined;
    throw error;
  });
  const {tokenizer, session} = await resources;
  const vectors = [];
  for (const text of texts) vectors.push(await embed(text, tokenizer, session));
  return vectors;
}

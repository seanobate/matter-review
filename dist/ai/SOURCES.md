# Browser sentence encoder

`encoder.mjs` is the project's adapter. The other runtime files below are unmodified copies of published model and library files. The adapter loads them relative to its own URL. The browser downloads about 36 MB before compression on a cold start. Inference uses one CPU thread and requires WebAssembly SIMD. [ONNX Runtime Web configuration](https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html)

The encoder processes each text separately, with up to 256 WordPiece tokens including the start and end tokens. It pools the token vectors and normalizes the result to a 384-dimensional unit vector. Cosine similarity measures how close two texts are in this model's representation. It cannot verify that a document's contents are true. [Sentence Transformers model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)

## Sources and distribution terms

| Local files | Published source | License |
| --- | --- | --- |
| `model_quantized.onnx`, `tokenizer.json`, `tokenizer_config.json` | [Xenova/all-MiniLM-L6-v2, revision 751bff3](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9). The model is the 8-bit ONNX conversion of [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2). Its source path is `onnx/model_quantized.onnx`. | [Apache 2.0](licenses/model.txt) |
| `tokenizers.mjs` | `dist/tokenizers.mjs` from [Hugging Face Tokenizers.js 0.2.0](https://registry.npmjs.org/@huggingface/tokenizers/-/tokenizers-0.2.0.tgz) | [Apache 2.0](licenses/tokenizers.txt) |
| `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm` | `dist/` files from [Microsoft ONNX Runtime Web 1.23.2](https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.23.2.tgz). Microsoft's [same-version Python distribution](https://pypi.org/project/onnxruntime/1.23.2/) supplied the runtime license and third-party notices. | [MIT](licenses/onnxruntime.txt) and [third-party notices](licenses/ThirdPartyNotices.txt) |

## Verification

The model matches the repository's LFS SHA-256 digest `afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1`. Both JSON files match their Git blob IDs at the pinned revision. Both npm archives match their registry SHA-512 integrity values. The distribution used for the runtime notices matches its PyPI SHA-256 digest.

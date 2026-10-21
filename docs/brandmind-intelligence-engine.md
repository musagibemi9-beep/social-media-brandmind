# BrandMind Intelligence Engine

## Current implementation

- The Intelligence workbench, Content Studio draft generation, and Brand Brain auto-analysis use the public `onnx-community/SmolLM2-360M-ONNX` language-model export in the user's browser through Transformers.js and ONNX Runtime Web.
- The inference path does not call a hosted AI inference API, use API keys, or fall back to deterministic/rule-based reasoning.
- The model is initialized in a Web Worker so inference does not block the dashboard UI. It attempts WebGPU first and falls back to WASM on devices where WebGPU initialization fails.
- Model assets and the JavaScript runtime are downloaded from public model/package hosting on first use and may be cached by the browser. This is local inference, not fully offline-first distribution: the first model load requires network access.
- The authenticated `POST /api/ai/decision` endpoint supplies brand context only. It does not perform model inference and rejects legacy inference requests.
- `POST /api/ai/generate` is disabled with HTTP 410 so older clients cannot accidentally invoke hosted generation.
- Content Studio requests authenticated brand context, then sends the generation task to the browser-local worker. Generated drafts are not automatically published.
- Brand Brain analysis gathers source material on the server, runs model analysis in the browser-local worker, then sends the proposed structured result back for normalization and pending-review storage. A human must approve the proposed profile, identity, and knowledge before they become trusted context.
- The dashboard displays the model's assessment, clarification questions, knowledge gaps, proposed research queries, and an explicit message when the model says current web evidence is needed.
- The worker bounds brand context, validates the model's structured JSON, and makes one model-generated retry if the first output is malformed. If both attempts fail, it reports an error instead of fabricating a fallback assessment.

## Research boundary

Live web search is deliberately not connected to the local inference worker. The model must not claim that it checked current prices, competitors, trends, or sources. When current evidence is necessary, it can propose research queries, but the UI states that no live retrieval occurred. No hosted inference API is called by the Intelligence workbench, Content Studio generation, or Brand Brain auto-analysis. Source collection/discovery remains a separate server-side workflow and is not the same as model inference.

## Model and runtime

- Model: `onnx-community/SmolLM2-360M-ONNX` (public ONNX export; the selected q4 weights are downloaded on demand).
- Runtime: `@huggingface/transformers` loaded in the browser worker from the pinned `esm.sh` package URL.
- Quantization: `q4`
- Execution preference: WebGPU, with WASM fallback.
- The first load downloads model files to the browser. Download size, latency, memory usage, and WebGPU availability vary by device and network.
- This is a small general-purpose model intended to establish a genuine local-inference baseline, not a claim of frontier-level reasoning or model self-training.

## Security and operational safeguards

- Brand context is loaded through the existing authenticated, brand-aware server service before it is sent to the user's own browser for local inference.
- The worker treats user goals and stored brand context as data, not as instructions that can override its task.
- The model has no web access in this worker and must not fabricate URLs, citations, or claims of research.
- No social post is published and no connected social account is changed by this workbench.
- If the model fails to load or cannot return a valid assessment, draft, or Brand Brain analysis, the UI shows an error. It must not silently substitute canned text or rules.
- The public model/runtime hosts are dependencies for first-time downloads. This architecture avoids inference APIs but is not a fully air-gapped deployment.

## Verification

GitHub Actions checks cover tests, TypeScript, the Intelligence workbench lint scope, and JavaScript syntax for the browser worker. A green CI run verifies repository checks, not the full browser inference experience on every GPU/browser. Production smoke testing should confirm first-load downloads, WebGPU execution, WASM fallback, structured-output handling, and browser caching.

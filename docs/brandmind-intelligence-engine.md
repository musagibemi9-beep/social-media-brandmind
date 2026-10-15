# BrandMind Intelligence Engine

## What is implemented

- A bounded decision cycle that asks a reasoning backend to identify the goal, important knowledge gaps, whether research can change the decision, and the next step.
- A deterministic built-in reasoning algorithm that works without model API calls. Optional hosted free-tier Groq/Cerebras reasoning is disabled by default and requires explicit opt-in; failures fall back to built-in rules.
- An explicit `reasoningMethod` field so the UI distinguishes a hosted free-tier model assessment from a built-in rule assessment.
- Paid model providers are not eligible in the Intelligence Engine; model keys for OpenAI/OpenRouter are ignored.
- A Brave Search adapter for web retrieval. Search results retain source URLs, snippets, and retrieval timestamps.
- An authenticated, brand-context-aware API endpoint at `POST /api/ai/decision`.
- A dashboard workbench at `/dashboard/intelligence` that displays assessments, clarification questions, research plans, and retrieved sources.
- Automated tests for decision-cycle behaviour, provider fallback, and research result handling.

This is a first reasoning-and-research capability, not a claim of general intelligence or model self-training. The system currently improves its operational context through stored feedback and evidence; model-weight training is not implemented.

## Server environment configuration

Set these only in the server-side environment for the deployment. Never expose provider keys through `NEXT_PUBLIC_*` variables.

### Reasoning provider

Built-in deterministic reasoning is the default and does not call a model API. BrandMind does not use local hosting. To explicitly opt into hosted free-tier model requests, set `BRANDMIND_ENABLE_FREE_HOSTED_REASONING=true`; without this flag, API keys alone never trigger a request.

Configure a hosted free-tier provider if desired:

- `BRANDMIND_ENABLE_FREE_HOSTED_REASONING=true` — explicit opt-in; omit or set false to guarantee the reasoning engine does not call a hosted model.
- `GROQ_API_KEY` — first optional provider.
- `CEREBRAS_API_KEY` — second default provider.

Optional model overrides:

- `GROQ_MODEL`
- `CEREBRAS_MODEL`
- `BRANDMIND_REASONING_PROVIDER_ORDER` — comma-separated order using `groq,cerebras` only.

The engine attempts at most two configured providers per assessment and uses request timeouts to bound latency.

### Paid model providers

OpenAI and OpenRouter are deliberately not eligible for this engine. Their environment variables are ignored. No paid-provider fallback is performed. Free hosted-provider quotas can change; if all configured free providers fail or are unavailable, BrandMind uses its built-in deterministic rules.

### Web research

- `BRANDMIND_ENABLE_FREE_WEB_RESEARCH=true` — explicit opt-in for hosted search; omit or set false to guarantee the engine will not call a search API.
- `BRAVE_SEARCH_API_KEY` — required only after explicit opt-in, and only if the account usage is confirmed to be free.
- Without both settings, the engine identifies knowledge gaps and proposes queries but does not retrieve live results; it reports research as unavailable rather than pretending it searched.

## Operational safeguards

- The decision endpoint does not publish posts or mutate connected social accounts.
- Research is bounded and each result is treated as untrusted data.
- Source links are preserved so users can inspect evidence.
- The reasoning endpoint returns a clear configuration error when no eligible provider is available.
- Provider and search credentials stay server-side. Both hosted model inference and hosted web search are disabled by default so configured keys alone cannot initiate external usage.
- A user-visible confidence score is heuristic and is not a statistically calibrated guarantee. Built-in assessments disclose that they use deterministic rules.

## Production rollout notes

- Git commits to `main` trigger the configured production deployment workflow.
- The learning-event and learning-profile migrations introduced in the Intelligence Engine foundation are present in the repository, but must be applied to Supabase in timestamp order before the learning-event processor can run successfully. Do not assume the live database has those tables or RPC functions until migration status is verified.
- Repository-wide lint currently has pre-existing failures in unrelated files. The test suite is the required first check for changes; do not describe the entire CI workflow as green while lint remains red.

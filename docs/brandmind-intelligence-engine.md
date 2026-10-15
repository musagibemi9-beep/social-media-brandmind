# BrandMind Intelligence Engine

## What is implemented

- A bounded decision cycle that asks a reasoning backend to identify the goal, important knowledge gaps, whether research can change the decision, and the next step.
- A reasoning adapter that uses only configured free-tier Groq/Cerebras endpoints, then falls back to deterministic built-in rules if no free provider is available or a request fails.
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

Hosted free-tier models are optional; built-in deterministic reasoning works without any model API key. BrandMind does not use local hosting.

Configure a hosted free-tier provider if desired:

- `GROQ_API_KEY` — first default provider.
- `CEREBRAS_API_KEY` — second default provider.

Optional model overrides:

- `GROQ_MODEL`
- `CEREBRAS_MODEL`
- `BRANDMIND_REASONING_PROVIDER_ORDER` — comma-separated order using `groq,cerebras` only.

The engine attempts at most two configured providers per assessment and uses request timeouts to bound latency.

### Paid model providers

OpenAI and OpenRouter are deliberately not eligible for this engine. Their environment variables are ignored. No paid-provider fallback is performed. Free hosted-provider quotas can change; if all configured free providers fail or are unavailable, BrandMind uses its built-in deterministic rules.

### Web research

- `BRAVE_SEARCH_API_KEY` — enables live web search through Brave Search API.
- Without this key, the reasoning backend can still identify knowledge gaps and propose queries, but live retrieval may return `research_unavailable`.

## Operational safeguards

- The decision endpoint does not publish posts or mutate connected social accounts.
- Research is bounded and each result is treated as untrusted data.
- Source links are preserved so users can inspect evidence.
- The reasoning endpoint returns a clear configuration error when no eligible provider is available.
- Provider and search credentials stay server-side.
- A user-visible confidence score is an estimate from the model, not a calibrated guarantee.

## Production rollout notes

- Git commits to `main` trigger the configured production deployment workflow.
- The learning-event and learning-profile migrations introduced in the Intelligence Engine foundation are present in the repository, but must be applied to Supabase in timestamp order before the learning-event processor can run successfully. Do not assume the live database has those tables or RPC functions until migration status is verified.
- Repository-wide lint currently has pre-existing failures in unrelated files. The test suite is the required first check for changes; do not describe the entire CI workflow as green while lint remains red.

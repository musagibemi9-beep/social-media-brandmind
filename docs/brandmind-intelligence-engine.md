# BrandMind Intelligence Engine

## What is implemented

- A bounded decision cycle that asks a reasoning backend to identify the goal, important knowledge gaps, whether research can change the decision, and the next step.
- A reasoning adapter for OpenAI-compatible APIs with ordered fallback across configured providers.
- A Brave Search adapter for web retrieval. Search results retain source URLs, snippets, and retrieval timestamps.
- An authenticated, brand-context-aware API endpoint at `POST /api/ai/decision`.
- A dashboard workbench at `/dashboard/intelligence` that displays assessments, clarification questions, research plans, and retrieved sources.
- Automated tests for decision-cycle behaviour, provider fallback, and research result handling.

This is a first reasoning-and-research capability, not a claim of general intelligence or model self-training. The system currently improves its operational context through stored feedback and evidence; model-weight training is not implemented.

## Server environment configuration

Set these only in the server-side environment for the deployment. Never expose provider keys through `NEXT_PUBLIC_*` variables.

### Reasoning provider

Configure at least one provider:

- `GROQ_API_KEY` — first default provider.
- `CEREBRAS_API_KEY` — second default provider.

Optional model overrides:

- `GROQ_MODEL`
- `CEREBRAS_MODEL`
- `BRANDMIND_REASONING_PROVIDER_ORDER` — comma-separated order using `groq,cerebras,openrouter,openai`.

The engine attempts at most two configured providers per assessment and uses request timeouts to bound latency.

### Optional paid fallback providers

OpenRouter and OpenAI are excluded unless `BRANDMIND_ALLOW_PAID_REASONING_FALLBACK=true` is explicitly set. If enabled, configure the corresponding key:

- `OPENROUTER_API_KEY`, optionally `OPENROUTER_MODEL`
- `OPENAI_API_KEY`, optionally `OPENAI_REASONING_MODEL`

These services may incur charges. Enabling the flag is an explicit operator decision; it should not be enabled unless billing and usage limits are understood. Free-tier availability, quotas, and model names can change.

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

# Private Digital Biosphere Lab

This feature lives at `/private-biosphere` and is isolated from BrandMind's existing social publishing workflows.

## Access control

- Requires a valid Supabase-authenticated session.
- Requires the signed-in email to match `BIOSPHERE_OWNER_EMAIL`.
- The page fails closed if that environment variable is absent.
- Configure `BIOSPHERE_OWNER_EMAIL` in the Vercel project environment settings to the owner's verified sign-in email. Never expose it as a `NEXT_PUBLIC_*` variable.

## Current scope

The route contains a calm, microscope-inspired animated visual prototype with pause/resume, gentle speed options, trails, and selectable cells. It is intentionally labelled as illustrative: it does not claim to be connected to the Windows Digital Biosphere simulation or represent real organism telemetry.

## Next integration steps

1. Add an explicit export/checkpoint format to the Python simulation without interrupting a running session.
2. Build a persistent simulation worker and authenticated event ingestion endpoint.
3. Store checkpoints, organism snapshots, births/deaths, movement, food, energy transfers, genome IDs, and ticks.
4. Replace illustrative cells and metrics with persisted real observations.
5. Add an owner-only navigation link once the authenticated app shell is established.

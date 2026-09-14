# Brand Brain Design

**Date:** 2026-09-14
**Project:** BrandMind
**Status:** Design approved in chat; implementation pending written-spec review

## Goal

Turn BrandMind's current brand profile and identity records into a coherent Brand Brain subsystem that becomes the approved source of truth for future AI content generation, while preserving multi-brand isolation and leaving room for website, document, asset, and research ingestion.

## Product Model

Brand Brain is the intelligence layer for one brand. It combines structured brand strategy, visual identity, and sourced knowledge into a controlled context that downstream features can consume.

A brand has these conceptual layers:

1. **Profile** — mission, vision, audience, positioning, tone of voice, values, content pillars, preferred vocabulary, and prohibited vocabulary.
2. **Identity** — logo, colors, fonts, visual style, imagery rules, and logo rules.
3. **Knowledge** — sourced or manually approved facts and guidance about the brand.
4. **Assets** — brand files and media that can later support content creation.
5. **Context** — a normalized, read-only representation assembled from approved profile, identity, and knowledge for AI consumers.

## User Experience

Opening a brand from the brand portfolio should lead to a Brand Brain area with clear navigation for:

- Overview
- Brand Profile
- Brand Identity
- Knowledge
- Assets (initially a placeholder or future-ready entry, without implementing upload in this milestone)

The Overview should communicate brand name, website, status, completeness, and the number/type of knowledge sources. It should make the next action obvious without requiring the user to understand the underlying database.

Profile and identity remain editable source-of-truth records. The UI must make it clear that manually approved information is authoritative.

## Knowledge Trust Model

Knowledge records must distinguish their provenance and review state. The initial model supports:

- `source_type`: `manual`, `website`, `document`, `asset`, or `research`
- `review_status`: `approved`, `pending`, or `rejected`
- source reference metadata where available
- title/content fields suitable for human review
- timestamps

Only approved knowledge is eligible for the future AI context builder. Imported or AI-inferred material must never silently become approved facts.

## Context Contract

Future AI consumers should not query arbitrary Brand Brain tables. A dedicated context builder/service will assemble a normalized object containing:

- brand profile
- brand identity
- approved knowledge
- source metadata sufficient for traceability

The context builder must be deterministic for the same database state and must never include rejected or pending knowledge.

## Authorization and Security

All Brand Brain data remains scoped through the existing user → workspace → brand relationship. Supabase Row Level Security is the authorization boundary. Server-side services must authenticate before reading or writing brand data.

OAuth credentials and other secrets are not part of Brand Brain's browser-visible data model.

## Multi-Brand Requirements

A user may own multiple brands. Brand Brain routes and queries must always include a brand identifier and enforce membership through the workspace relationship. No UI or service may assume that the first brand is the only brand.

## Initial Knowledge Ingestion Boundary

This milestone prepares the data model and UI for knowledge sources. It does not yet implement unrestricted web crawling, autonomous research, document parsing, embeddings, or vector search.

The first ingestion capability after this milestone should be a controlled website-source workflow that fetches public brand information, stores source material, and presents extracted knowledge for approval before it enters AI context.

## Existing Components Reused

The implementation must reuse the existing:

- `brands` table and workspace membership authorization
- `brand_identity` table
- brand profile validation/service patterns
- Next.js App Router and server actions
- Supabase server client
- Vitest test setup

Do not replace working authentication or the existing brand creation flow.

## Engineering Milestones

1. Brand Brain shell and overview route.
2. Profile view/edit integration.
3. Identity integration and navigation.
4. Knowledge schema, validation, service, and review UI.
5. Context builder with approved-only filtering.
6. Security and isolation tests.
7. Remove the accidentally committed duplicate `BrandMind-Authentication` directory without changing the root authentication implementation.
8. Run tests, lint, and production build.
9. Commit and push to `main` so Vercel deploys the change.
10. Verify the production Brand Brain flow.

## Non-Goals for This Milestone

- Social OAuth connections
- Social publishing
- Content generation
- AI provider integration
- Vector embeddings/search
- Automatic posting
- Campaign management
- Analytics
- Asset upload processing

## Acceptance Criteria

- A user can open any of their brands and reach its Brand Brain.
- Brand Profile and Brand Identity are accessible from the Brand Brain.
- Brand Brain can store and display knowledge with source and review state.
- Pending/rejected knowledge is excluded from the AI context contract.
- Approved knowledge is included with provenance metadata.
- A brand cannot read another user's brand data through Brand Brain routes/services.
- Existing authentication and brand creation continue to work.
- Tests, lint, and production build pass before deployment.

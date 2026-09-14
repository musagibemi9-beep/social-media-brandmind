# BrandMind Architecture Specification

## Goal
Build BrandMind as a multi-brand social media management SaaS that understands each brand, creates brand-consistent content, connects authorized social accounts, and eventually publishes and schedules content across Facebook, Instagram, LinkedIn, and Bluesky.

## Core Architecture
User -> Brand -> Brand Profile, Brand Knowledge, Brand Assets, Content, Social Accounts, Campaigns, Publishing.

## Brand Brain
The Brand Brain is the central intelligence layer. It stores mission, vision, values, audience, positioning, products and services, communication goals, tone of voice, vocabulary, words and claims to avoid, content pillars, visual identity, colors, fonts, logo information, public brand information, uploaded documents, brand assets, approved examples, and AI-generated brand rules.

AI content generation must use the selected brand approved knowledge as grounding context.

## Content Studio
Users can create content manually, generate content with AI, generate captions, upload media, select a brand, select one or more social destinations, adapt content for each platform, preview content, post immediately, and schedule content.

## Social Accounts
A social connection represents an authorized account or publishing destination. BrandMind retrieves only destinations the authenticated user is actually permitted to manage.

Facebook: retrieve authorized Pages and allow the user to select one or more.
Instagram: retrieve eligible Instagram professional accounts available through the authorized Meta connection.
LinkedIn: retrieve destinations permitted by the authenticated member and granted API permissions.
Bluesky: connect the users Bluesky account.

## Publishing
Compose -> Select Brand -> Select Destination(s) -> Platform Adaptation -> Preview -> Post Now or Schedule -> Publishing Result.

Each publishing attempt has its own status so one platform failure does not incorrectly mark the entire multi-platform post as successful.

## Security
OAuth access tokens and sensitive credentials must never be exposed to the browser unnecessarily. Supabase Row Level Security must protect user-owned records. The publishable Supabase key may be used on the client; privileged secrets remain server-side.

## Database
Core records will be relational and strongly typed. JSONB will be used only where flexible AI metadata or platform-specific data genuinely requires it. Every user-owned resource must have an ownership relationship enforceable through Row Level Security.

## Storage
Supabase Storage will initially handle uploaded brand assets and media where appropriate. The architecture must allow the storage strategy to change later without redesigning the content system.

## User Interface
Primary navigation: Overview, Create, Calendar, Content Library, Brand Brain, Social Accounts, Campaigns, Analytics, Settings.

The dashboard prioritizes creation and publishing rather than administrative complexity.

## Long-Term Direction
BrandMind must support multiple brands, multiple social destinations, multiple publishing targets per post, campaigns, analytics, scheduling, AI provider flexibility, future teams and collaboration, future paid plans, and future integrations.

## Development Method
Design -> Test -> Minimal implementation -> Verification -> Commit -> Next subsystem.

The user should not manually create application files or folders. Build operations are performed through automated commands supplied by the assistant.

## Initial Technology
Next.js, TypeScript, Tailwind CSS, Supabase, Supabase SSR, Vitest, ESLint.

## Initial Success Criteria
The foundation must start successfully, tests must execute successfully, lint must pass, Supabase browser and server foundations must work, authentication must work, database ownership must be protected, users must be able to create and select brands, Brand Brain information must be stored and retrieved, content must belong to a selected brand, social destinations must be represented independently, and publishing must support one or multiple destinations.

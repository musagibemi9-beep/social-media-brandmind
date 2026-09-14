# BrandMind Website & Social Intelligence Design

## Goal
Turn a brand website into a structured, reviewable intelligence set by crawling relevant public pages, discovering related brand names and public social profiles, and storing evidence as pending Brand Knowledge.

## Scope
- Two crawl modes: Controlled Deep and Full Website.
- Crawl only publicly accessible HTTP(S) pages on the same hostname by default.
- Discover internal links, page titles, metadata, headings, useful body text, and public social links.
- Extract likely brand/product/program names from page metadata and headings.
- Discover public social profiles linked from the website.
- Persist every useful discovery with source URL, discovery type, confidence, and pending review state.
- Keep discovered facts separate from approved Brand Brain knowledge until a user approves them.

## Crawl Modes
### Controlled Deep
Default. Scan the supplied URL plus relevant internal pages, with a bounded page budget and prioritized paths. The implementation uses a maximum of 20 pages per run.

### Full Website
Explicit advanced mode. Continue through publicly accessible internal links up to 100 pages per run. The limit is a safety boundary, not permission to bypass access controls.

## Discovery Rules
1. Normalize the supplied URL and require HTTP(S).
2. Restrict crawling to the supplied hostname, including normal trailing-slash/query normalization and fragment removal.
3. Ignore non-HTML resources, authentication pages, mailto/tel/sms links, downloads, and obvious media assets.
4. Prioritize paths containing about, service, product, program, project, blog, news, faq, contact, team, mission, vision, story, and organization terms.
5. Extract readable text without attempting to reproduce entire pages in the UI.
6. Detect public profile URLs for Facebook, Instagram, LinkedIn, X/Twitter, YouTube, TikTok, and Bluesky.
7. Extract likely related names from titles, Open Graph metadata, headings, and repeated brand-like phrases. Store these as discoveries rather than assertions.
8. Every finding includes evidence URL and starts pending.
9. Crawl failures are recorded in the run status without exposing raw server errors to the user.

## Data Flow
Website URL → crawl queue → page extraction → discovery normalization → persisted findings → review → approved Brand Knowledge → Brand Context.

## Data Model
`brand_discovery_runs` stores one scan: brand, root URL, mode, status, counters, timestamps, and error summary.

`brand_discovery_findings` stores evidence: run, brand, finding type, title, content, source URL, confidence, review status, and metadata.

The findings table intentionally has its own review state so unverified web information cannot enter the AI context automatically.

## UI
Brand Brain gets a Website Intelligence section with:
- URL field prefilled from the brand website when available.
- Crawl mode selector.
- Scan button.
- Latest run status and page/finding counts.
- Findings grouped into pages, related names, and social profiles.
- Review controls that convert approved findings into Brand Knowledge.

## Security
- Server-side crawling only.
- No credentials or private social content.
- No access-control bypassing.
- RLS on discovery tables through the same workspace membership boundary used by Brand Knowledge.
- AI context continues to consume approved Brand Knowledge only.

## Non-Goals
- Posting to social platforms.
- Scraping private/login-protected content.
- Unlimited crawling.
- Automatically trusting discovered information.
- Building a general-purpose search engine.

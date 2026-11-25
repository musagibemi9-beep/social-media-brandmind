# ARSTARCOM brand-first design standard
Updated 2026-11-25. User rule: sapphire and gold must dominate product identity; black and white are supporting neutrals. No new decorative imagery, opacity-based text styling, gradients or unrequested effects. Keep compact navigation and date-grouped post grids.
## Research reviewed
- Atlassian color, typography, spacing: https://atlassian.design/foundations/color/ ; https://atlassian.design/foundations/typography/ ; https://atlassian.design/foundations/spacing/
- IBM Carbon typography and data tables: https://www.carbondesignsystem.com/building-blocks/foundations/typography/overview ; https://www.carbondesignsystem.com/building-blocks/core/components/data-table/specifications
- Shopify visual design: https://shopify.dev/docs/apps/design/visual-design
- Figma design-system video lesson written equivalent: https://help.figma.com/hc/en-us/articles/14552740206743-Lesson-2-Define-your-design-system
- NN/g minimalism and progressive disclosure: https://www.nngroup.com/articles/aesthetic-minimalist-design/ ; https://www.nngroup.com/articles/progressive-disclosure/
- W3C contrast: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum
- GitHub Primer functional color tokens: https://primer.style/product/getting-started/foundations/color-usage/
- GOV.UK focus treatment: https://design-system.service.gov.uk/get-started/focus-states/
- Linear consistent navigation and grouping: https://linear.app/now/behind-the-latest-design-refresh ; https://linear.app/docs/display-options
These are a targeted reference sample, not 290 separately inspected sites. Reviewed the written video course, not playback. Do not claim a completed 290-site benchmark or 15 independent design iterations.
## Implementation
Single last-loaded brand role layer, scoped to dashboard chrome and studio headers; primary colors exact #0F52BA #D4A63A #111111 #FFFFFF. Derived shades only from approved palette. Sapphire sidebar white text, gold selected row black text, sapphire headings/actions, gold keylines. White working surfaces. Keep existing semantic status colors and user artwork/media intact. No blanket recoloring of charts or canvas. No changes to authorization, billing, content, or databases.
## 15 verified palette-role contrast checks
Calculated using WCAG relative luminance, derived solid shades rounded to 8-bit. These are palette checks, not browser pixel or WCAG certification.
| Role | Foreground | Background | Ratio |
|---|---|---|---:|
| Navigation | #FFFFFF | #0F52BA | 7.15:1 |
| Active navigation | #111111 | #D4A63A | 8.38:1 |
| Hover | #FFFFFF | #0f48a1 | 8.53:1 |
| Workspace picker | #FFFFFF | #0f48a1 | 8.53:1 |
| Brand mark | #111111 | #D4A63A | 8.38:1 |
| Headings | #0F52BA | #FFFFFF | 7.15:1 |
| Headings on canvas | #0F52BA | #f5f8fc | 6.71:1 |
| Body | #111111 | #FFFFFF | 18.88:1 |
| Body on canvas | #111111 | #f5f8fc | 17.73:1 |
| Secondary text | #414141 | #FFFFFF | 10.21:1 |
| Metadata | #414141 | #f5f8fc | 9.58:1 |
| Primary action | #FFFFFF | #0F52BA | 7.15:1 |
| Primary hover | #FFFFFF | #0f48a1 | 8.53:1 |
| Selected tab | #FFFFFF | #0F52BA | 7.15:1 |
| Keyboard focus on white | #0F52BA | #FFFFFF | 7.15:1 |
Gold on white (2.25) and gold on sapphire (3.17) are not approved for normal text. Gold can be a decorative nontext accent or a filled selection with black lettering. 
## 15-point visual review gate (must be executed on authenticated rendered pages)
1. Brand colors across navigation; 2. wordmark; 3. workspace picker; 4. active and hover states; 5. mobile navigation; 6. header; 7. compact type hierarchy; 8. tool selector; 9. tabs; 10. grouped post grids; 11. integration/AI selection; 12. focus and keyboard access; 13. studio chrome, not artwork; 14. readable labels and metadata; 15. responsive/reduced-motion behavior. Check each page in both supported themes, 100%/200% zoom and mobile; verify real controls and error states. Record actual pass/fail and fix each failure. Pending authenticated browser testing and 290-site research; do not mark S04 done.

## Approved workspace-first refinement (2026-11-25)
The user's latest approval supersedes the thumbnail restriction for real posts only. No decorative imagery. Keep actual post previews visible in compact grids; consistent image dimensions, complete media in original edit/preview; no crop of uploaded art. Remove account management from sidebar; use Social accounts page and workspace count. Use small card radius, restrained depth, clear spacing; sapphire and gold remain dominant. Design Studio opens with main navigation collapsed and optional properties; full-window remains available. Plan Studio prioritizes canvas with compact toolbar and map toggle. Calendar left unchanged. Motion: short position-only entry and hover, reduced-motion preference respected. Research: https://www.figma.com/blog/behind-our-redesign-ui3/ ; https://www.carbondesignsystem.com/building-blocks/core/components/tile/guidelines ; https://www.nngroup.com/articles/cards-component/ ; https://atlassian.design/components/navigation-system/layout . Targeted research only, not full 290-site benchmark or 15 independent iterations. Authenticated visual verification still required.

## Customer-facing correction rules — 2026-11-25
Use concise business terminology. Only show brand-group selection where necessary; do not repeat workspace labels. Keep screens action-first, target approximately 5% explanatory copy, with help in expandable instructions or Support. Never misrepresent an unavailable integration, checkout or unverified result as active. No invented discounts. Replace character-glyph controls with verified, locally embedded free SVG icons; use Lucide ISC with upstream license retained at docs/licenses/lucide.txt. Generic AI icons are not official provider logos. CRM is a lead pipeline first; capture form on demand. Brand setup readiness is separate from active use. Plan Studio canvas must support pan, locate cards, and edit independently of focus mode. Current icon/copy migration is incremental and authenticated visual and interaction acceptance remains required.

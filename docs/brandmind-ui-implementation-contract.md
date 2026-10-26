# BrandMind UI Implementation Contract

## Approved direction
Build an original social publishing workspace using shadcn/ui-style component patterns: neutral canvas, white surfaces, fine borders, readable typography, restrained cobalt action color, compact sidebar, strong content previews, and purposeful motion. Do not copy Buffer or Facebook pixel-for-pixel.

## Product rules
- Keep existing Supabase authentication, workspace/brand scoping, social account connections, content data, and publishing endpoints.
- Never invent metrics, accounts, connection statuses, or successful publishing states.
- Do not show controls unless their action is implemented. A visible control must navigate, submit, filter, open a working panel, or be clearly disabled with a reason.
- Preserve the actual routes and existing server actions.
- Publish/schedule actions must reflect server-confirmed state and channel-specific errors.
- Support keyboard navigation, visible focus, responsive layouts, and prefers-reduced-motion.

## Section contracts
1. Home: workspace greeting; real counts for drafts, scheduled destinations, published destinations, failed destinations; upcoming queue; needs-attention list; recent content. All metrics must be derived from database results.
2. Create: existing content studio only; select actual connected channels; caption and media editing; brand-specific preview; save draft/publish/schedule only where supported by existing actions.
3. Library: real drafts/scheduled/published/failed content; searchable/filterable records; actual media previews; safe actions already implemented.
4. Calendar: month/week/agenda view only where implemented; real scheduled targets; do not claim a drag/drop change until server update succeeds.
5. Accounts: real connected account list, OAuth connect/reconnect flows that exist, actual status and permission feedback.
6. Analytics: report only metrics available from connected APIs/database; label internal publishing counts separately from platform reach/engagement.
7. Settings and Brands: use existing settings/brand forms and actions; do not add fake toggles or integrations.
8. Global shell: workspace switcher, navigation, search only over actual supported routes, notifications only for actual events, profile actions that work.

## Motion
- Page entry: 160–220ms fade + 6–8px vertical movement.
- Menus/dialogs: 120–200ms fade/scale.
- Buttons: 160ms state transition, subtle press state.
- Charts/metric count-up only if the underlying visualization supports it and never imply fabricated values.
- Honor reduced-motion preference.

## Release rules
- Work on feature branch and review through pull request.
- Production target is main on https://social-media-brandmind.vercel.app/.
- Never deploy to the duplicate social-media-brandmind-evei project.
- Run build/typecheck/tests and inspect production routes before merge.

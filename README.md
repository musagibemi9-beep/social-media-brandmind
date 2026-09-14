# BrandMind Foundation

This package contains the first application foundation for the BrandMind project.

## Included

- Vitest configuration
- BrandProfile domain type
- BrandProfile tests
- Supabase public environment validation
- Supabase browser client
- Supabase server client using `@supabase/ssr`

## Installation

Copy the included files into the root of the existing `social-media-brandmind` project, preserving the directory structure.

Do not replace `.env.local`. The existing Supabase environment variables should remain in place.

After copying, run:

    npm test
    npm run lint

The next stage will add the authenticated session/proxy layer and database schema.

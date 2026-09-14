# AI Content Engine

The generation endpoint is server-side and reads `OPENAI_API_KEY` and optional `OPENAI_MODEL` from deployment environment variables. Keys are never exposed to the browser.

The generator always builds context through `buildBrandContext`, which includes only approved Brand Knowledge.

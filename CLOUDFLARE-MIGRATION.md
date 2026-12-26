# Cloudflare Pages migration

Cloudflare production uses the `cloudflare-migration` branch. Netlify retains `main` during the cutover for rollback.

Build command: `node build-public.mjs`. Output: `dist`. Pages Functions live in `functions/api`.

Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (encrypted secret), and `ADMIN_EMAIL` in Cloudflare Production and Preview. Retain legacy keys only until every dependent integration is migrated. Never commit secret values.

Preview verified on 2026-12-25: Studio Login, gallery listing, private photo thumbnails, public configuration, and booking form rendering. Production deployment, domain cutover, and end-to-end write and email delivery tests remain separate checks.

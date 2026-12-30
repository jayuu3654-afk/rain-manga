# Rain Manga

An Apple Books-style full-stack **Manga, Manhwa & Webtoon Reader** powered by the free **MangaDex API** (all languages, zero API key required) with a **Supabase Postgres + Deno Edge Functions** serverless backend.

## Features

- **Apple Books-Inspired UI:** Pure obsidian theme, frosted floating pill navbar, blurred Hero Spotlight, smooth 60fps horizontal rails, `⌘K` instant search.
- **All Languages & Formats:** Manga (JP), Manhwa (KR), Manhua (CN) — filter chapters & browse across **18 languages** including English, Hindi, Spanish, French, Portuguese, Indonesian, Russian, Japanese, Korean, Chinese, Arabic, Turkish & more.
- **Ultra-Smooth Reader:**
  - **Vertical Webtoon Scroll** & **Single Page Flip** modes (`← / →` keys).
  - **4 Reading Themes:** `OLED`, `Dark`, `Sepia`, `Light`.
  - **Page Width Controls:** `Compact`, `Comfortable`, `Full`.
  - **Data Saver Toggle** & **Auto-Resume** exact chapter and page.
  - **Auto-Hiding Floating Glass HUD** + Prev/Next chapter navigation.
- **Library & Progress Tracking:** Reading / Plan to Read / Completed status synced via **Supabase Postgres (RLS)** with seamless `localStorage` fallback.

## Local Development

```bash
npm install
npm run dev
```

## Supabase / Bolt / Lovable Deployment

1. Run [`supabase/schema.sql`](supabase/schema.sql) in your Supabase SQL Editor.
2. Deploy the Edge Function:
   ```bash
   supabase functions deploy mangadex-proxy --no-verify-jwt
   ```
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (see `.env.example`).

### Copy-Paste Bolt / Lovable Prompt

```text
Connect this Rain Manga React + Vite app to Supabase:
1. Run supabase/schema.sql in Postgres to create profiles, library, reading_progress, and reader_settings tables with RLS.
2. Deploy supabase/functions/mangadex-proxy/index.ts with --no-verify-jwt for MangaDex CORS proxying.
3. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, run `npm run build`, and publish `dist/`.
```

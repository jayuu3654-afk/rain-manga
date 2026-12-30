// Rain Manga — Supabase Deno Edge Function CORS + Image Proxy for MangaDex
// Deploy with: supabase functions deploy mangadex-proxy --no-verify-jwt

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const ALLOWED_IMG_HOSTS = ['uploads.mangadex.org', 'mangadex.network'];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);

    // 1. Image proxy mode (strips browser Sec-Fetch-Site headers so MangaDex returns 200)
    const imgUrl = url.searchParams.get('img');
    if (imgUrl) {
      const parsed = new URL(imgUrl);
      const allowed = ALLOWED_IMG_HOSTS.some(
        (h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`)
      );
      if (!allowed) {
        return new Response('Forbidden image host', { status: 403, headers: corsHeaders });
      }
      const upstream = await fetch(imgUrl, {
        headers: { 'User-Agent': 'RainManga/1.0' },
      });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          ...corsHeaders,
          'Content-Type': upstream.headers.get('content-type') || 'image/jpeg',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    // 2. JSON API proxy mode
    const path = url.searchParams.get('path') || '';
    if (!path.startsWith('/') || path.includes('..') || path.includes('://')) {
      return new Response(JSON.stringify({ error: 'Invalid path' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const upstream = await fetch(`https://api.mangadex.org${path}`, {
      headers: {
        'User-Agent': 'RainManga/1.0 (+https://rainmanga.app)',
        Accept: 'application/json',
      },
    });

    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        ...corsHeaders,
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'public, max-age=180',
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Proxy error' }),
      { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

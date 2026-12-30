// Rain Manga — Supabase Deno Edge Function Multi-Source Proxy
// Supports: MangaDex (primary) + WeebCentral + MangaPill + MangaKatana + unified image proxy
// Deploy with: supabase functions deploy mangadex-proxy --no-verify-jwt

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const ALLOWED_IMG_HOSTS = [
  'uploads.mangadex.org',
  'mangadex.network',
  'planeptune.us',
  'readdetectiveconan.com',
  'mangakatana.com',
  'compsci88.com',
  'leanbox.us',
  'lowee.us',
  'lastation.us',
];

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function normTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function scoreTitle(candidate: string, target: string): number {
  const c = normTitle(candidate);
  const t = normTitle(target);
  if (!c || !t) return 0;
  if (c === t) return 1000;
  let score = 0;
  if (c.startsWith(t)) score += 250;
  else if (c.includes(t)) score += 150;
  const cWords = new Set(c.split(' '));
  const tWords = t.split(' ');
  const overlap = tWords.filter((w) => cWords.has(w)).length;
  score += (overlap / Math.max(1, tWords.length)) * 120;
  if (c.includes('novel') && !t.includes('novel')) score -= 300;
  if (c.includes('volume version') && !t.includes('volume')) score -= 80;
  score -= Math.abs(c.length - t.length) * 0.5;
  return score;
}

function extractChapterNum(text: string): string {
  const m = text.match(/(?:ch(?:apter)?\.?\s*|\/c)(\d+(?:\.\d+)?)/i) || text.match(/(\d+(?:\.\d+)?)/);
  return m ? m[1] : text.trim();
}

async function fetchText(url: string, headers: Record<string, string> = {}): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function getWeebCentralChapters(title: string) {
  const searchHtml = await fetchText(
    `https://weebcentral.com/search/data?limit=12&offset=0&text=${encodeURIComponent(title)}&display_mode=Full+Display`,
    { 'HX-Request': 'true', Referer: 'https://weebcentral.com/' }
  );
  const matches: Array<{ id: string; title: string; url: string }> = [];
  const seen = new Set<string>();
  const re = /href="(https:\/\/weebcentral\.com\/series\/([A-Z0-9]+)\/([^"]+))"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(searchHtml)) !== null) {
    if (seen.has(m[2])) continue;
    seen.add(m[2]);
    matches.push({ id: m[2], url: m[1], title: decodeHtml(m[3].replace(/-/g, ' ')) });
  }
  if (!matches.length) return { matchedTitle: undefined, chapters: [] };
  matches.sort((a, b) => scoreTitle(b.title, title) - scoreTitle(a.title, title));
  const best = matches[0];

  const chHtml = await fetchText(`https://weebcentral.com/series/${best.id}/full-chapter-list`, {
    'HX-Request': 'true',
    Referer: best.url,
  });
  const chapters: Array<{ id: string; chapter: string; title: string }> = [];
  const chSeen = new Set<string>();
  const cre = /<a[^>]+href="(\/chapters\/[A-Z0-9]+)"[^>]*>([\s\S]*?)<\/a>/g;
  while ((m = cre.exec(chHtml)) !== null) {
    const chUrl = `https://weebcentral.com${m[1]}`;
    if (chSeen.has(chUrl)) continue;
    chSeen.add(chUrl);
    const label = decodeHtml(m[2].replace(/<[^>]+>/g, ' '));
    chapters.push({ id: chUrl, chapter: extractChapterNum(label), title: label.slice(0, 60) });
  }
  return { matchedTitle: best.title, chapters };
}

async function getWeebCentralPages(chapterUrl: string): Promise<string[]> {
  const html = await fetchText(
    `${chapterUrl.replace(/\/$/, '')}/images?is_prev=False&current_page=1&reading_style=long_strip`,
    { 'HX-Request': 'true', Referer: chapterUrl }
  );
  const imgs: string[] = [];
  const re = /<img[^>]+src="(https?:\/\/[^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) imgs.push(m[1]);
  return imgs;
}

async function getMangaPillChapters(title: string) {
  const searchHtml = await fetchText(
    `https://mangapill.com/search?q=${encodeURIComponent(title)}`,
    { Referer: 'https://mangapill.com/' }
  );
  const matches: Array<{ path: string; title: string }> = [];
  const seen = new Set<string>();
  const re = /<a href="(\/manga\/\d+\/[^"]+)"[^>]*>[\s\S]*?leading-tight[^>]*>([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(searchHtml)) !== null) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    matches.push({ path: m[1], title: decodeHtml(m[2]) });
  }
  if (!matches.length) return { matchedTitle: undefined, chapters: [] };
  matches.sort((a, b) => scoreTitle(b.title, title) - scoreTitle(a.title, title));
  const best = matches[0];

  const seriesHtml = await fetchText(`https://mangapill.com${best.path}`, {
    Referer: 'https://mangapill.com/',
  });
  const chapters: Array<{ id: string; chapter: string; title: string }> = [];
  const chSeen = new Set<string>();
  const cre = /<a[^>]+href="(\/chapters\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  while ((m = cre.exec(seriesHtml)) !== null) {
    const chUrl = `https://mangapill.com${m[1]}`;
    if (chSeen.has(chUrl)) continue;
    chSeen.add(chUrl);
    const label = decodeHtml(m[2].replace(/<[^>]+>/g, ' '));
    chapters.push({ id: chUrl, chapter: extractChapterNum(label), title: label });
  }
  return { matchedTitle: best.title, chapters };
}

async function getMangaPillPages(chapterUrl: string): Promise<string[]> {
  const html = await fetchText(chapterUrl, { Referer: 'https://mangapill.com/' });
  const imgs: string[] = [];
  const re = /class="js-page"[^>]*data-src="(https?:\/\/[^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) imgs.push(m[1]);
  if (!imgs.length) {
    const alt = /data-src="(https?:\/\/[^"]*readdetectiveconan[^"]*)"/g;
    while ((m = alt.exec(html)) !== null) imgs.push(m[1]);
  }
  return imgs;
}

async function getMangaKatanaChapters(title: string) {
  const searchHtml = await fetchText(
    `https://mangakatana.com/?search=${encodeURIComponent(title)}&search_by=book_name`,
    { Referer: 'https://mangakatana.com/' }
  );
  const matches: Array<{ url: string; title: string }> = [];
  const seen = new Set<string>();
  const re = /<h3 class="title"[^>]*>\s*<a[^>]+href="(https:\/\/mangakatana\.com\/manga\/[^"/]+)"[^>]*>([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(searchHtml)) !== null) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    matches.push({ url: m[1], title: decodeHtml(m[2]) });
  }
  if (!matches.length) return { matchedTitle: undefined, chapters: [] };
  matches.sort((a, b) => scoreTitle(b.title, title) - scoreTitle(a.title, title));
  const best = matches[0];

  const seriesHtml = await fetchText(best.url, { Referer: 'https://mangakatana.com/' });
  const chapters: Array<{ id: string; chapter: string; title: string }> = [];
  const chSeen = new Set<string>();
  const esc = best.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cre = new RegExp(`href="(${esc}/c[^"]+)"[^>]*>([^<]+)`, 'g');
  while ((m = cre.exec(seriesHtml)) !== null) {
    if (chSeen.has(m[1])) continue;
    chSeen.add(m[1]);
    const label = decodeHtml(m[2]);
    chapters.push({ id: m[1], chapter: extractChapterNum(label || m[1]), title: label });
  }
  return { matchedTitle: best.title, chapters };
}

async function getMangaKatanaPages(chapterUrl: string): Promise<string[]> {
  const html = await fetchText(chapterUrl, { Referer: 'https://mangakatana.com/' });
  const m = html.match(/var\s+thzq\s*=\s*\[([^\]]+)\]/);
  if (!m) return [];
  const imgs: string[] = [];
  const ire = /'([^']+)'/g;
  let im: RegExpExecArray | null;
  while ((im = ire.exec(m[1])) !== null) {
    if (im[1].startsWith('http')) imgs.push(im[1]);
  }
  return imgs;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);

    // 1. Unified image proxy (MangaDex + WeebCentral + MangaPill + MangaKatana CDNs)
    const imgUrl = url.searchParams.get('img');
    if (imgUrl) {
      const parsed = new URL(imgUrl);
      const allowed = ALLOWED_IMG_HOSTS.some(
        (h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`)
      );
      if (!allowed) {
        return new Response('Forbidden image host', { status: 403, headers: corsHeaders });
      }
      const ref = url.searchParams.get('ref');
      const headers: Record<string, string> = { 'User-Agent': UA };
      if (ref) headers.Referer = ref;
      const upstream = await fetch(imgUrl, { headers });
      const ct = upstream.headers.get('content-type') || '';
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          ...corsHeaders,
          'Content-Type': ct.startsWith('image/') ? ct : 'image/jpeg',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    // 2. Multi-source fallback chapters endpoint
    if (url.pathname.endsWith('/chapters')) {
      const source = url.searchParams.get('source') || '';
      const title = url.searchParams.get('title') || '';
      let data;
      if (source === 'weebcentral') data = await getWeebCentralChapters(title);
      else if (source === 'mangapill') data = await getMangaPillChapters(title);
      else if (source === 'mangakatana') data = await getMangaKatanaChapters(title);
      else {
        return new Response(JSON.stringify({ error: 'Unknown source' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
      });
    }

    // 3. Multi-source fallback pages endpoint
    if (url.pathname.endsWith('/pages')) {
      const source = url.searchParams.get('source') || '';
      const chapterId = url.searchParams.get('chapterId') || '';
      let pages: string[] = [];
      if (source === 'weebcentral') pages = await getWeebCentralPages(chapterId);
      else if (source === 'mangapill') pages = await getMangaPillPages(chapterId);
      else if (source === 'mangakatana') pages = await getMangaKatanaPages(chapterId);
      else {
        return new Response(JSON.stringify({ error: 'Unknown source' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ pages }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
      });
    }

    // 4. MangaDex JSON API proxy mode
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

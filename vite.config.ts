import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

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
  // Penalize novels / volume versions / spin-offs unless requested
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
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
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

  const chHtml = await fetchText(
    `https://weebcentral.com/series/${best.id}/full-chapter-list`,
    { 'HX-Request': 'true', Referer: best.url }
  );
  const chapters: Array<{ id: string; chapter: string; title: string }> = [];
  const chSeen = new Set<string>();
  const cre = /<a[^>]+href="(\/chapters\/[A-Z0-9]+)"[^>]*>([\s\S]*?)<\/a>/g;
  while ((m = cre.exec(chHtml)) !== null) {
    const chUrl = `https://weebcentral.com${m[1]}`;
    if (chSeen.has(chUrl)) continue;
    chSeen.add(chUrl);
    const label = decodeHtml(m[2].replace(/<[^>]+>/g, ' '));
    const num = extractChapterNum(label);
    chapters.push({ id: chUrl, chapter: num, title: label.slice(0, 60) });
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
  if (!matches.length) {
    const alt = /href="(https:\/\/mangakatana\.com\/manga\/([^"/]+))"/g;
    while ((m = alt.exec(searchHtml)) !== null) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      matches.push({ url: m[1], title: decodeHtml(m[2].replace(/\.\d+$/, '').replace(/-/g, ' ')) });
    }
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

function multiSourcePlugin(): Plugin {
  return {
    name: 'rain-manga-sources',
    configureServer(server) {
      server.middlewares.use('/api/sources', async (req, res) => {
        try {
          const url = new URL(req.url || '/', 'http://localhost');

          if (url.pathname === '/img') {
            const target = url.searchParams.get('url');
            const ref = url.searchParams.get('ref') || 'https://mangapill.com/';
            if (!target) {
              res.statusCode = 400;
              res.end('Missing url');
              return;
            }
            const up = await fetch(target, { headers: { 'User-Agent': UA, Referer: ref } });
            res.statusCode = up.status;
            const ct = up.headers.get('content-type') || '';
            res.setHeader(
              'Content-Type',
              ct.startsWith('image/') ? ct : 'image/jpeg'
            );
            res.setHeader('Cache-Control', 'public, max-age=86400');
            const buf = Buffer.from(await up.arrayBuffer());
            res.end(buf);
            return;
          }

          res.setHeader('Content-Type', 'application/json');
          const source = url.searchParams.get('source') || '';

          if (url.pathname === '/chapters') {
            const title = url.searchParams.get('title') || '';
            if (!title) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Missing title' }));
              return;
            }
            let data;
            if (source === 'weebcentral') data = await getWeebCentralChapters(title);
            else if (source === 'mangapill') data = await getMangaPillChapters(title);
            else if (source === 'mangakatana') data = await getMangaKatanaChapters(title);
            else {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Unknown source' }));
              return;
            }
            res.end(JSON.stringify(data));
            return;
          }

          if (url.pathname === '/pages') {
            const chapterId = url.searchParams.get('chapterId') || '';
            if (!chapterId) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Missing chapterId' }));
              return;
            }
            let pages: string[] = [];
            if (source === 'weebcentral') pages = await getWeebCentralPages(chapterId);
            else if (source === 'mangapill') pages = await getMangaPillPages(chapterId);
            else if (source === 'mangakatana') pages = await getMangaKatanaPages(chapterId);
            else {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Unknown source' }));
              return;
            }
            res.end(JSON.stringify({ pages }));
            return;
          }

          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'Not found' }));
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Source error' }));
        }
      });
    },
  };
}

function mdProxyPlugin(): Plugin {
  return {
    name: 'mangadex-page-proxy',
    configureServer(server) {
      server.middlewares.use('/api/md-proxy', async (req, res) => {
        try {
          const parsed = new URL(req.url || '', 'http://localhost');
          const target = parsed.searchParams.get('url') || '';
          if (!target.startsWith('https://')) {
            res.statusCode = 400;
            res.end('Invalid URL');
            return;
          }
          const tUrl = new URL(target);
          const allowed =
            tUrl.hostname === 'uploads.mangadex.org' ||
            tUrl.hostname === 'mangadex.network' ||
            tUrl.hostname.endsWith('.mangadex.network');
          if (!allowed) {
            res.statusCode = 403;
            res.end('Host not allowed');
            return;
          }
          const upstream = await fetch(target, {
            headers: { 'User-Agent': 'curl/8.0.0' },
          });
          res.statusCode = upstream.status;
          res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/jpeg');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Cache-Control', 'public, max-age=3600');
          const buf = Buffer.from(await upstream.arrayBuffer());
          res.end(buf);
        } catch (err) {
          res.statusCode = 502;
          res.end(err instanceof Error ? err.message : 'Proxy error');
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), mdProxyPlugin(), multiSourcePlugin()],
  server: {
    port: 5174,
    proxy: {
      '/api/mangadex': {
        target: 'https://api.mangadex.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/mangadex/, ''),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.removeHeader('sec-fetch-site');
            proxyReq.removeHeader('sec-fetch-mode');
            proxyReq.removeHeader('sec-fetch-dest');
            proxyReq.removeHeader('referer');
            proxyReq.removeHeader('origin');
            proxyReq.setHeader('user-agent', 'RainManga/1.0');
          });
        },
      },
      '/api/md-covers': {
        target: 'https://uploads.mangadex.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/md-covers/, ''),
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            // MangaDex CDN returns 403 when Chrome sends Sec-Fetch-Site: cross-site
            proxyReq.removeHeader('sec-fetch-site');
            proxyReq.removeHeader('sec-fetch-mode');
            proxyReq.removeHeader('sec-fetch-dest');
            proxyReq.removeHeader('sec-ch-ua');
            proxyReq.removeHeader('sec-ch-ua-mobile');
            proxyReq.removeHeader('sec-ch-ua-platform');
            proxyReq.removeHeader('referer');
            proxyReq.removeHeader('origin');
            proxyReq.setHeader('user-agent', 'curl/8.0.0');
          });
        },
      },
    },
  },
});

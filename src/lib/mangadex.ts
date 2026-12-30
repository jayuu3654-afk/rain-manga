import { ChapterItem, ChapterPages, MangaSource, MangaSummary } from '../types/manga';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const CUSTOM_PROXY = import.meta.env.VITE_PROXY_URL as string | undefined;

export const MANGA_SOURCES: Array<{ id: MangaSource; label: string; hint: string }> = [
  { id: 'mangadex', label: 'MangaDex', hint: 'Multi-lang official API' },
  { id: 'weebcentral', label: 'WeebCentral', hint: 'HD English & Manhwa' },
  { id: 'mangapill', label: 'MangaPill', hint: 'Fast English backup' },
  { id: 'mangakatana', label: 'MangaKatana', hint: 'Archive backup' },
];

export const FALLBACK_SOURCES: MangaSource[] = ['weebcentral', 'mangapill', 'mangakatana'];

export function encodeChapterParam(id: string): string {
  const bytes = new TextEncoder().encode(id);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeChapterParam(param: string): string {
  if (/^[0-9a-f-]{32,36}$/i.test(param)) return param;
  try {
    const padded = param.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(param.length / 4) * 4, '=');
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return param;
  }
}

export const MANGA_LANGUAGES = [
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'hi', label: 'Hindi', flag: '🇮🇳' },
  { code: 'es', label: 'Spanish', flag: '🇪🇸' },
  { code: 'es-la', label: 'Latino', flag: '🇲🇽' },
  { code: 'fr', label: 'French', flag: '🇫🇷' },
  { code: 'de', label: 'German', flag: '🇩🇪' },
  { code: 'pt-br', label: 'Portuguese', flag: '🇧🇷' },
  { code: 'id', label: 'Indonesian', flag: '🇮🇩' },
  { code: 'ru', label: 'Russian', flag: '🇷🇺' },
  { code: 'ja', label: 'Japanese', flag: '🇯🇵' },
  { code: 'ko', label: 'Korean', flag: '🇰🇷' },
  { code: 'zh', label: 'Chinese', flag: '🇨🇳' },
  { code: 'ar', label: 'Arabic', flag: '🇸🇦' },
  { code: 'tr', label: 'Turkish', flag: '🇹🇷' },
  { code: 'vi', label: 'Vietnamese', flag: '🇻🇳' },
  { code: 'th', label: 'Thai', flag: '🇹🇭' },
  { code: 'it', label: 'Italian', flag: '🇮🇹' },
  { code: 'pl', label: 'Polish', flag: '🇵🇱' },
];

const cache = new Map<string, { data: unknown; expires: number }>();

function buildUrls(path: string): string[] {
  const list: string[] = [];
  if (CUSTOM_PROXY) {
    list.push(`${CUSTOM_PROXY.replace(/\/$/, '')}?path=${encodeURIComponent(path)}`);
  }
  if (SUPABASE_URL) {
    list.push(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/mangadex-proxy?path=${encodeURIComponent(path)}`);
  }
  if (import.meta.env.DEV) {
    list.push(`/api/mangadex${path}`);
  }
  list.push(`https://api.mangadex.org${path}`);
  return list;
}

async function fetchMD<T>(path: string, ttlMs = 120_000): Promise<T> {
  const hit = cache.get(path);
  if (hit && hit.expires > Date.now()) return hit.data as T;

  let lastErr: unknown = null;
  for (const url of buildUrls(path)) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 14000);
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as T;
      cache.set(path, { data, expires: Date.now() + ttlMs });
      return data;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('MangaDex request failed');
}

function pickLocalized(map?: Record<string, string>): string {
  if (!map) return '';
  return map.en || map['ja-ro'] || map['ko-ro'] || map.ja || map.ko || Object.values(map)[0] || '';
}

function proxyImageUrl(directUrl: string): string {
  if (CUSTOM_PROXY) {
    return `${CUSTOM_PROXY.replace(/\/$/, '')}?img=${encodeURIComponent(directUrl)}`;
  }
  if (SUPABASE_URL) {
    return `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/mangadex-proxy?img=${encodeURIComponent(directUrl)}`;
  }
  if (import.meta.env.DEV) {
    if (directUrl.startsWith('https://uploads.mangadex.org/')) {
      return directUrl.replace('https://uploads.mangadex.org', '/api/md-covers');
    }
    if (directUrl.includes('mangadex.network') || directUrl.includes('mangadex.org')) {
      return `/api/md-proxy?url=${encodeURIComponent(directUrl)}`;
    }
  }
  return directUrl;
}

function coverUrl(mangaId: string, filename?: string, size: '256' | '512' | 'full' = '512'): string | undefined {
  if (!filename) return undefined;
  const suffix = size === 'full' ? filename : `${filename}.${size}.jpg`;
  return proxyImageUrl(`https://uploads.mangadex.org/covers/${mangaId}/${suffix}`);
}

interface RawManga {
  id: string;
  attributes: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    status?: string;
    year?: number;
    originalLanguage?: string;
    publicationDemographic?: string;
    contentRating?: string;
    tags?: Array<{ attributes?: { name?: Record<string, string> } }>;
  };
  relationships?: Array<{
    type: string;
    attributes?: { fileName?: string; name?: string };
  }>;
}

function normalizeManga(raw: RawManga): MangaSummary {
  const attr = raw.attributes || {};
  const coverRel = raw.relationships?.find((r) => r.type === 'cover_art');
  const authors = (raw.relationships || [])
    .filter((r) => r.type === 'author' || r.type === 'artist')
    .map((r) => r.attributes?.name || '')
    .filter(Boolean);

  return {
    id: raw.id,
    title: pickLocalized(attr.title) || 'Untitled',
    altTitle: attr.altTitles?.[0] ? pickLocalized(attr.altTitles[0]) : undefined,
    description: pickLocalized(attr.description) || 'No synopsis available.',
    coverUrl: coverUrl(raw.id, coverRel?.attributes?.fileName, '512'),
    status: attr.status || 'unknown',
    year: attr.year || undefined,
    originalLanguage: attr.originalLanguage || 'ja',
    demographic: attr.publicationDemographic || undefined,
    tags: (attr.tags || []).map((t) => pickLocalized(t.attributes?.name)).filter(Boolean),
    authors: Array.from(new Set(authors)),
    contentRating: attr.contentRating || 'safe',
  };
}

export interface MangaListParams {
  limit?: number;
  offset?: number;
  order?: 'followedCount' | 'rating' | 'latestUploadedChapter';
  title?: string;
  originalLanguage?: string[]; // ['ja'] Manga, ['ko'] Manhwa, ['zh'] Manhua
  translatedLanguage?: string; // 'en', 'hi', etc.
  demographic?: string;
  status?: string;
}

export async function getMangaList(params: MangaListParams = {}): Promise<{ items: MangaSummary[]; total: number }> {
  const qs = new URLSearchParams();
  qs.set('limit', String(params.limit ?? 20));
  qs.set('offset', String(params.offset ?? 0));
  qs.append('includes[]', 'cover_art');
  qs.append('includes[]', 'author');
  qs.append('contentRating[]', 'safe');
  qs.append('contentRating[]', 'suggestive');

  const orderKey = params.order || 'followedCount';
  qs.set(`order[${orderKey}]`, 'desc');

  if (params.title?.trim()) qs.set('title', params.title.trim());
  if (params.originalLanguage?.length) {
    params.originalLanguage.forEach((l) => qs.append('originalLanguage[]', l));
  }
  if (params.translatedLanguage && params.translatedLanguage !== 'all') {
    qs.append('availableTranslatedLanguage[]', params.translatedLanguage);
  }
  if (params.demographic && params.demographic !== 'all') {
    qs.append('publicationDemographic[]', params.demographic);
  }
  if (params.status && params.status !== 'all') {
    qs.append('status[]', params.status);
  }

  const res = await fetchMD<{ data?: RawManga[]; total?: number }>(`/manga?${qs.toString()}`, 180_000);
  return {
    items: (res.data || []).map(normalizeManga),
    total: res.total || 0,
  };
}

export async function getMangaDetail(id: string): Promise<MangaSummary> {
  const res = await fetchMD<{ data: RawManga }>(
    `/manga/${encodeURIComponent(id)}?includes[]=cover_art&includes[]=author&includes[]=artist`,
    300_000
  );
  return normalizeManga(res.data);
}

export async function getMangaChapters(
  mangaId: string,
  lang = 'en',
  order: 'desc' | 'asc' = 'desc',
  limit = 120
): Promise<ChapterItem[]> {
  const qs = new URLSearchParams();
  qs.set('limit', String(limit));
  qs.append('includes[]', 'scanlation_group');
  qs.set('order[chapter]', order);
  qs.append('contentRating[]', 'safe');
  qs.append('contentRating[]', 'suggestive');
  if (lang && lang !== 'all') {
    qs.append('translatedLanguage[]', lang);
  }

  const res = await fetchMD<{
    data?: Array<{
      id: string;
      attributes: {
        volume?: string;
        chapter?: string;
        title?: string;
        translatedLanguage: string;
        pages: number;
        publishAt: string;
        externalUrl?: string | null;
      };
      relationships?: Array<{ type: string; attributes?: { name?: string } }>;
    }>;
  }>(`/manga/${encodeURIComponent(mangaId)}/feed?${qs.toString()}`, 120_000);

  return (res.data || [])
    // Skip official external-link placeholder cards (e.g. 1-page "Read on Manga UP!" notices)
    .filter((c) => !c.attributes.externalUrl && c.attributes.pages > 1)
    .map((c) => {
      const group = c.relationships?.find((r) => r.type === 'scanlation_group')?.attributes?.name;
      return {
        id: c.id,
        volume: c.attributes.volume || undefined,
        chapter: c.attributes.chapter || undefined,
        title: c.attributes.title || undefined,
        translatedLanguage: c.attributes.translatedLanguage,
        pages: c.attributes.pages,
        publishAt: c.attributes.publishAt,
        scanlationGroup: group,
      };
    });
}

export async function getChapterPages(chapterId: string): Promise<ChapterPages> {
  const realId = decodeChapterParam(chapterId);
  const res = await fetchMD<{
    baseUrl: string;
    chapter: { hash: string; data: string[]; dataSaver: string[] };
  }>(`/at-home/server/${encodeURIComponent(realId)}`, 60_000);

  return {
    baseUrl: res.baseUrl,
    hash: res.chapter.hash,
    data: res.chapter.data || [],
    dataSaver: res.chapter.dataSaver || [],
  };
}

export function buildPageUrl(pages: ChapterPages, file: string, dataSaver: boolean): string {
  if (pages.directPages && pages.directPages.length > 0) return file;
  const folder = dataSaver ? 'data-saver' : 'data';
  return proxyImageUrl(`${pages.baseUrl}/${folder}/${pages.hash}/${file}`);
}

function buildSourceEndpoints(path: string): string[] {
  const list: string[] = [];
  if (CUSTOM_PROXY) {
    list.push(`${CUSTOM_PROXY.replace(/\/$/, '')}${path}`);
  }
  if (SUPABASE_URL) {
    list.push(`${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/mangadex-proxy${path}`);
  }
  if (import.meta.env.DEV) {
    list.push(`/api/sources${path}`);
  }
  return list;
}

export async function getExternalChapters(
  source: Exclude<MangaSource, 'mangadex'>,
  title: string,
  order: 'desc' | 'asc' = 'desc'
): Promise<{ matchedTitle?: string; chapters: ChapterItem[] }> {
  const qs = new URLSearchParams({ source, title: title.trim() });
  const cacheKey = `ext-ch:${source}:${title.trim().toLowerCase()}`;
  const hit = cache.get(cacheKey);
  let chapters: ChapterItem[] = [];
  let matchedTitle: string | undefined;

  if (hit && hit.expires > Date.now()) {
    const val = hit.data as { matchedTitle?: string; chapters: ChapterItem[] };
    chapters = val.chapters;
    matchedTitle = val.matchedTitle;
  } else {
    let lastErr: unknown = null;
    for (const url of buildSourceEndpoints(`/chapters?${qs.toString()}`)) {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 16000);
        const res = await fetch(url, { signal: controller.signal });
        window.clearTimeout(timer);
        if (!res.ok) {
          lastErr = new Error(`HTTP ${res.status}`);
          continue;
        }
        const data = (await res.json()) as {
          matchedTitle?: string;
          chapters?: Array<{ id: string; chapter?: string; title?: string; url?: string }>;
        };
        matchedTitle = data.matchedTitle;
        chapters = (data.chapters || []).map((c) => ({
          id: c.id,
          chapter: c.chapter,
          title: c.title,
          translatedLanguage: 'en',
          pages: 0,
          publishAt: '',
          scanlationGroup: source,
          source,
        }));
        cache.set(cacheKey, { data: { matchedTitle, chapters }, expires: Date.now() + 300_000 });
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (lastErr) throw lastErr instanceof Error ? lastErr : new Error(`${source} chapters failed`);
  }

  const sorted = [...chapters].sort((a, b) => {
    const na = parseFloat(a.chapter || '0') || 0;
    const nb = parseFloat(b.chapter || '0') || 0;
    return order === 'desc' ? nb - na : na - nb;
  });
  return { matchedTitle, chapters: sorted };
}

export async function getExternalPages(
  source: Exclude<MangaSource, 'mangadex'>,
  chapterId: string
): Promise<ChapterPages> {
  const qs = new URLSearchParams({ source, chapterId });
  const cacheKey = `ext-pg:${source}:${chapterId}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.data as ChapterPages;

  let lastErr: unknown = null;
  for (const url of buildSourceEndpoints(`/pages?${qs.toString()}`)) {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 16000);
      const res = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as { pages?: string[] };
      const proxied = (data.pages || []).map((p) => {
        if (p.startsWith('/api/sources/') || p.includes('/functions/v1/mangadex-proxy')) return p;
        const ref =
          source === 'weebcentral'
            ? 'https://weebcentral.com/'
            : source === 'mangapill'
            ? 'https://mangapill.com/'
            : 'https://mangakatana.com/';
        if (CUSTOM_PROXY) {
          return `${CUSTOM_PROXY.replace(/\/$/, '')}?img=${encodeURIComponent(p)}&ref=${encodeURIComponent(ref)}`;
        }
        if (SUPABASE_URL) {
          return `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/mangadex-proxy?img=${encodeURIComponent(p)}&ref=${encodeURIComponent(ref)}`;
        }
        return `/api/sources/img?url=${encodeURIComponent(p)}&ref=${encodeURIComponent(ref)}`;
      });
      const out: ChapterPages = {
        baseUrl: '',
        hash: '',
        data: proxied,
        dataSaver: proxied,
        directPages: proxied,
        source,
      };
      cache.set(cacheKey, { data: out, expires: Date.now() + 300_000 });
      return out;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`${source} pages failed`);
}

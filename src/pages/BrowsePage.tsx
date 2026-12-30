import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { getMangaList, MANGA_LANGUAGES } from '../lib/mangadex';
import { MangaSummary } from '../types/manga';
import { MangaCard } from '../components/MangaCard';

export const BrowsePage: React.FC = () => {
  const [params] = useSearchParams();
  const [type, setType] = useState(params.get('type') || 'all');
  const [lang, setLang] = useState(params.get('lang') || 'all');
  const [demo, setDemo] = useState('all');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState<'followedCount' | 'rating' | 'latestUploadedChapter'>(
    (params.get('sort') as 'followedCount' | 'rating' | 'latestUploadedChapter') || 'followedCount'
  );

  const [items, setItems] = useState<MangaSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const offsetRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setType(params.get('type') || 'all');
    if (params.get('lang')) setLang(params.get('lang')!);
    if (params.get('sort')) setSort(params.get('sort') as typeof sort);
  }, [params]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    offsetRef.current = 0;
    getMangaList({
      limit: 24,
      offset: 0,
      order: sort,
      originalLanguage: type === 'all' ? undefined : [type],
      translatedLanguage: lang,
      demographic: demo,
      status,
    })
      .then((res) => {
        if (!active) return;
        const seen = new Set<string>();
        const unique = res.items.filter((x) => {
          if (seen.has(x.id)) return false;
          seen.add(x.id);
          return true;
        });
        setItems(unique);
        setTotal(res.total);
        offsetRef.current = res.items.length;
      })
      .catch(() => { if (active) setItems([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [type, lang, demo, status, sort]);

  const loadMore = useCallback(async () => {
    if (loadingMore || loading || offsetRef.current >= total) return;
    setLoadingMore(true);
    try {
      const res = await getMangaList({
        limit: 24,
        offset: offsetRef.current,
        order: sort,
        originalLanguage: type === 'all' ? undefined : [type],
        translatedLanguage: lang,
        demographic: demo,
        status,
      });
      offsetRef.current += res.items.length;
      setItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...res.items.filter((x) => !seen.has(x.id))];
      });
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, loading, total, sort, type, lang, demo, status]);

  // Auto infinite scroll when approaching bottom of page
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: '600px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [loadMore]);

  return (
    <div className="min-h-screen bg-black pt-20 sm:pt-24 pb-28 md:pb-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">Browse</h1>
            <p className="mt-1 text-[14px] text-white/50">
              Manga, Manhwa & Manhua across every language — MangaDex · WeebCentral · MangaPill · MangaKatana.
            </p>
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="rounded-full bg-white/[0.08] border border-white/10 px-4 py-2 text-[12.5px] font-medium text-white outline-none cursor-pointer"
          >
            <option value="followedCount" className="bg-[#111]">Most Popular</option>
            <option value="rating" className="bg-[#111]">Top Rated</option>
            <option value="latestUploadedChapter" className="bg-[#111]">Recently Updated</option>
          </select>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 mb-8">
          {[
            { id: 'all', label: 'All Types' },
            { id: 'ja', label: 'Manga (JP)' },
            { id: 'ko', label: 'Manhwa (KR)' },
            { id: 'zh', label: 'Manhua (CN)' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setType(t.id)}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium transition ${
                type === t.id ? 'bg-white text-black' : 'bg-white/[0.06] text-white/75 border border-white/10 hover:bg-white/[0.12]'
              }`}
            >
              {t.label}
            </button>
          ))}

          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="rounded-full bg-white/[0.07] border border-white/10 px-3.5 py-1.5 text-[12.5px] text-white/85 outline-none cursor-pointer"
          >
            <option value="all" className="bg-[#111]">🌍 All Languages</option>
            {MANGA_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="bg-[#111]">
                {l.flag} {l.label}
              </option>
            ))}
          </select>

          <select
            value={demo}
            onChange={(e) => setDemo(e.target.value)}
            className="rounded-full bg-white/[0.07] border border-white/10 px-3.5 py-1.5 text-[12.5px] text-white/85 outline-none cursor-pointer"
          >
            <option value="all" className="bg-[#111]">All Demographics</option>
            <option value="shounen" className="bg-[#111]">Shounen</option>
            <option value="seinen" className="bg-[#111]">Seinen</option>
            <option value="shoujo" className="bg-[#111]">Shoujo</option>
            <option value="josei" className="bg-[#111]">Josei</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-full bg-white/[0.07] border border-white/10 px-3.5 py-1.5 text-[12.5px] text-white/85 outline-none cursor-pointer"
          >
            <option value="all" className="bg-[#111]">Any Status</option>
            <option value="ongoing" className="bg-[#111]">Ongoing</option>
            <option value="completed" className="bg-[#111]">Completed</option>
            <option value="hiatus" className="bg-[#111]">Hiatus</option>
          </select>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {Array.from({ length: 18 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[2/3] rounded-2xl skeleton" />
                <div className="mt-2.5 h-3.5 w-3/4 rounded skeleton" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
              {items.map((m) => (
                <MangaCard key={m.id} manga={m} />
              ))}
            </div>
            <div ref={sentinelRef} className="mt-10 flex justify-center min-h-[48px]">
              {loadingMore && (
                <div className="inline-flex items-center gap-2 rounded-full glass px-5 py-2.5 text-[13px] text-white/75">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading more...
                </div>
              )}
              {!loadingMore && items.length >= total && total > 0 && (
                <p className="text-[12.5px] text-white/40">You’ve reached the end ({items.length} unique titles)</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

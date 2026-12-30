import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { getMangaList } from '../lib/mangadex';
import { MangaSummary } from '../types/manga';
import { HeroSpotlight } from '../components/HeroSpotlight';
import { MangaRail } from '../components/MangaRail';
import { useManga } from '../context/MangaContext';

export const HomePage: React.FC = () => {
  const { progress } = useManga();
  const [loading, setLoading] = useState(true);
  const [popular, setPopular] = useState<MangaSummary[]>([]);
  const [manhwa, setManhwa] = useState<MangaSummary[]>([]);
  const [manhua, setManhua] = useState<MangaSummary[]>([]);
  const [topRated, setTopRated] = useState<MangaSummary[]>([]);
  const [latest, setLatest] = useState<MangaSummary[]>([]);
  const [hindi, setHindi] = useState<MangaSummary[]>([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      getMangaList({ order: 'followedCount', originalLanguage: ['ja'], limit: 18 }),
      getMangaList({ order: 'followedCount', originalLanguage: ['ko'], limit: 18 }),
      getMangaList({ order: 'followedCount', originalLanguage: ['zh'], limit: 18 }),
      getMangaList({ order: 'rating', limit: 18 }),
      getMangaList({ order: 'latestUploadedChapter', translatedLanguage: 'en', limit: 18 }),
      getMangaList({ order: 'followedCount', translatedLanguage: 'hi', limit: 18 }),
    ]).then((res) => {
      if (!active) return;
      const pick = (i: number) =>
        res[i].status === 'fulfilled'
          ? (res[i] as PromiseFulfilledResult<{ items: MangaSummary[] }>).value.items
          : [];
      const seen = new Set<string>();
      const uniquePick = (i: number) =>
        pick(i).filter((m) => {
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          return true;
        });
      setPopular(uniquePick(0));
      setManhwa(uniquePick(1));
      setManhua(uniquePick(2));
      setTopRated(uniquePick(3));
      setLatest(uniquePick(4));
      setHindi(uniquePick(5));
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const continueItems: MangaSummary[] = useMemo(
    () =>
      progress.map((p) => ({
        id: p.manga_id,
        title: p.manga_title,
        description: '',
        coverUrl: p.cover_url,
        status: 'reading',
        originalLanguage: 'ja',
        tags: [],
        authors: [],
        contentRating: 'safe',
      })),
    [progress]
  );

  const progressMap = useMemo(() => {
    const map: Record<string, { pct: number; label: string }> = {};
    progress.forEach((p) => {
      map[p.manga_id] = {
        pct: p.total_pages > 0 ? ((p.page_index + 1) / p.total_pages) * 100 : 10,
        label: `Ch. ${p.chapter_number || '?'} · p.${p.page_index + 1}/${p.total_pages}`,
      };
    });
    return map;
  }, [progress]);

  const seeAll = (to: string) => (
    <Link to={to} className="hidden sm:inline-flex items-center gap-0.5 text-[12.5px] font-medium text-white/55 hover:text-white mr-2">
      See All <ChevronRight className="h-3.5 w-3.5" />
    </Link>
  );

  return (
    <div className="min-h-screen bg-black pb-28 md:pb-20">
      <HeroSpotlight items={[...popular.slice(0, 4), ...manhwa.slice(0, 2)]} />

      <div className="-mt-6 relative z-20 space-y-2">
        {continueItems.length > 0 && (
          <MangaRail title="Continue Reading" items={continueItems} progressMap={progressMap} />
        )}
        <MangaRail title="Popular Manga" subtitle="Most followed Japanese series" items={popular} loading={loading} action={seeAll('/browse?type=ja')} />
        <MangaRail title="Trending Manhwa" subtitle="Top Korean webtoons in full color" items={manhwa} loading={loading} action={seeAll('/browse?type=ko')} />
        <MangaRail title="Hindi Translated" subtitle="Read Manga & Manhwa in हिन्दी" items={hindi} loading={loading} action={seeAll('/browse?lang=hi')} />
        <MangaRail title="Top Rated" subtitle="Highest community rated" items={topRated} loading={loading} action={seeAll('/browse?sort=rating')} />
        <MangaRail title="Popular Manhua" subtitle="Chinese action & fantasy comics" items={manhua} loading={loading} action={seeAll('/browse?type=zh')} />
        <MangaRail title="Recently Updated" subtitle="Freshly uploaded chapters" items={latest} loading={loading} action={seeAll('/browse?sort=latestUploadedChapter')} />
      </div>
    </div>
  );
};

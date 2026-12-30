import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { useManga } from '../context/MangaContext';
import { MangaCard } from '../components/MangaCard';
import { LibraryStatus } from '../types/manga';

export const LibraryPage: React.FC = () => {
  const { library } = useManga();
  const [tab, setTab] = useState<'all' | LibraryStatus>('all');

  const items = library
    .filter((x) => tab === 'all' || x.status === tab)
    .map((x) => ({
      id: x.manga_id,
      title: x.title,
      description: '',
      coverUrl: x.cover_url,
      status: x.status,
      year: x.year,
      originalLanguage: x.original_lang || 'ja',
      tags: [],
      authors: [],
      contentRating: 'safe',
    }));

  return (
    <div className="min-h-screen bg-black pt-20 sm:pt-24 pb-28 md:pb-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">Library</h1>
            <p className="mt-1 text-[14px] text-white/50">{library.length} saved titles</p>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-white/[0.06] p-1 border border-white/10">
            {([
              { id: 'all', label: 'All' },
              { id: 'reading', label: 'Reading' },
              { id: 'plan', label: 'Plan' },
              { id: 'completed', label: 'Done' },
            ] as const).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium transition ${
                  tab === t.id ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="rounded-3xl glass py-24 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-white/30 mb-3" />
            <h2 className="text-[18px] font-semibold text-white">Your library is empty</h2>
            <p className="mt-1 text-[14px] text-white/50 mb-6">Add Manga, Manhwa or Manhua to track your reading progress.</p>
            <Link to="/browse" className="inline-flex rounded-full bg-white px-6 py-2.5 text-[13.5px] font-semibold text-black hover:bg-white/90">
              Browse Catalog
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
            {items.map((m) => (
              <MangaCard key={m.id} manga={m} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

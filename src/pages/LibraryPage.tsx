import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, HardDriveDownload, Trash2 } from 'lucide-react';
import { useManga } from '../context/MangaContext';
import { MangaCard } from '../components/MangaCard';
import {
  formatBytes,
  listOfflineChapters,
  OfflineChapterMeta,
  removeOfflineChapter,
} from '../lib/offlineDb';
import { LibraryStatus } from '../types/manga';

export const LibraryPage: React.FC = () => {
  const { library } = useManga();
  const [tab, setTab] = useState<'all' | LibraryStatus | 'offline'>('all');
  const [offlineList, setOfflineList] = useState<OfflineChapterMeta[]>([]);

  const refreshOffline = () => {
    listOfflineChapters().then(setOfflineList).catch(() => {});
  };

  useEffect(() => {
    refreshOffline();
  }, []);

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

  const totalOfflineBytes = offlineList.reduce((sum, c) => sum + (c.size_bytes || 0), 0);

  return (
    <div className="min-h-screen bg-black pt-20 sm:pt-24 pb-28 md:pb-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">Library</h1>
            <p className="mt-1 text-[14px] text-white/50">
              {tab === 'offline'
                ? `${offlineList.length} offline chapters · ${formatBytes(totalOfflineBytes)}`
                : `${library.length} saved titles`}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-white/[0.06] p-1 border border-white/10 overflow-x-auto no-scrollbar">
            {([
              { id: 'all', label: 'All' },
              { id: 'reading', label: 'Reading' },
              { id: 'plan', label: 'Plan' },
              { id: 'completed', label: 'Done' },
              { id: 'offline', label: `Offline (${offlineList.length})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-full px-3.5 sm:px-4 py-1.5 text-[12px] sm:text-[12.5px] font-medium transition ${
                  tab === t.id ? 'bg-white text-black' : 'text-white/65 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {tab === 'offline' ? (
          offlineList.length === 0 ? (
            <div className="rounded-3xl glass py-24 text-center px-4">
              <HardDriveDownload className="mx-auto h-8 w-8 text-white/30 mb-3" />
              <h2 className="text-[18px] font-semibold text-white">No offline chapters yet</h2>
              <p className="mt-1 text-[14px] text-white/50">
                Open any chapter and tap the <strong>Offline</strong> button in the reader header to save it inside your browser.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {offlineList.map((ch) => (
                <div
                  key={ch.chapter_id}
                  className="flex items-center gap-3.5 rounded-2xl glass p-3 border border-white/[0.08]"
                >
                  <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-white/[0.06]">
                    {ch.cover_url && (
                      <img src={ch.cover_url} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-white">{ch.manga_title}</p>
                    <p className="text-[12px] text-[#2997FF]">
                      Chapter {ch.chapter_number || '?'}
                      {ch.chapter_title ? ` · ${ch.chapter_title}` : ''}
                    </p>
                    <p className="mt-1 text-[11px] text-white/45">
                      {ch.page_count} pages · {formatBytes(ch.size_bytes)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <Link
                      to={`/read/${ch.manga_id}/${ch.chapter_id}`}
                      className="rounded-full bg-white px-3.5 py-1.5 text-center text-[11.5px] font-semibold text-black hover:bg-white/90"
                    >
                      Read
                    </Link>
                    <button
                      onClick={async () => {
                        await removeOfflineChapter(ch.chapter_id);
                        refreshOffline();
                      }}
                      className="flex items-center justify-center rounded-full bg-white/10 py-1.5 text-white/65 hover:text-red-300 hover:bg-red-500/15"
                      title="Delete offline chapter"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : items.length === 0 ? (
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

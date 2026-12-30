import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Search, X } from 'lucide-react';
import { getMangaList } from '../lib/mangadex';
import { MangaSummary } from '../types/manga';
import { useManga } from '../context/MangaContext';

export const SearchModal: React.FC = () => {
  const { searchOpen, setSearchOpen } = useManga();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MangaSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (searchOpen) window.setTimeout(() => inputRef.current?.focus(), 60);
    else { setQuery(''); setResults([]); }
  }, [searchOpen]);

  useEffect(() => {
    if (!query.trim()) { setResults([]); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    const t = window.setTimeout(() => {
      getMangaList({ title: query.trim(), limit: 16 })
        .then((r) => { if (!cancelled) setResults(r.items); })
        .catch(() => { if (!cancelled) setResults([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 320);
    return () => { cancelled = true; window.clearTimeout(t); };
  }, [query]);

  return (
    <AnimatePresence>
      {searchOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setSearchOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[12vh] backdrop-blur-xl"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-3xl glass-strong shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
              {loading ? <Loader2 className="h-5 w-5 animate-spin text-white/60" /> : <Search className="h-5 w-5 text-white/50" />}
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any Manga, Manhwa, Webtoon or Manhua..."
                className="w-full bg-transparent text-[16px] text-white placeholder:text-white/35 outline-none"
              />
              <button onClick={() => setSearchOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/70 hover:bg-white/20">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3">
              {!query.trim() && (
                <div className="py-8 text-center">
                  <p className="text-[14px] text-white/55 mb-4">Popular searches across every language</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {['Solo Leveling', 'One Piece', 'Berserk', 'Chainsaw Man', 'Jujutsu Kaisen', 'Vagabond'].map((s) => (
                      <button
                        key={s}
                        onClick={() => setQuery(s)}
                        className="rounded-full bg-white/[0.07] px-3.5 py-1.5 text-[12px] text-white/80 border border-white/10 hover:bg-white/15"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {results.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => { setSearchOpen(false); navigate(`/manga/${m.id}`); }}
                    className="flex items-center gap-3 rounded-2xl p-2 text-left hover:bg-white/[0.08] transition"
                  >
                    <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-white/[0.06]">
                      {m.coverUrl && <img src={m.coverUrl} alt={m.title} className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-white">{m.title}</p>
                      <p className="mt-0.5 text-[12px] text-white/50 capitalize">
                        {m.originalLanguage === 'ko' ? 'Manhwa' : m.originalLanguage === 'zh' ? 'Manhua' : 'Manga'}
                        {m.year ? ` · ${m.year}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

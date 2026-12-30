import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, BookOpen, Check } from 'lucide-react';
import { MangaSummary } from '../types/manga';
import { useManga } from '../context/MangaContext';

export const HeroSpotlight: React.FC<{ items: MangaSummary[] }> = ({ items }) => {
  const { getLibraryStatus, updateLibrary } = useManga();
  const featured = items.slice(0, 6);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (featured.length <= 1) return;
    const t = window.setInterval(() => setIdx((p) => (p + 1) % featured.length), 8500);
    return () => window.clearInterval(t);
  }, [featured.length]);

  if (featured.length === 0) {
    return <div className="h-[72vh] min-h-[500px] w-full skeleton" />;
  }

  const current = featured[idx] || featured[0];
  const saved = Boolean(getLibraryStatus(current.id));

  return (
    <section className="relative h-[60vh] sm:h-[70vh] min-h-[420px] max-h-[760px] w-full overflow-hidden bg-black">
      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.65 }}
          className="absolute inset-0 will-change-transform"
        >
          {current.coverUrl && (
            <img
              src={current.coverUrl}
              alt={current.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center blur-2xl scale-110 opacity-45"
            />
          )}
        </motion.div>
      </AnimatePresence>

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/35" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/90 via-black/50 to-transparent" />

      <div className="relative z-10 mx-auto flex h-full max-w-[1440px] flex-col md:flex-row items-start md:items-end justify-end md:justify-between gap-8 px-5 pb-14 pt-24 sm:px-8 lg:px-12">
        <motion.div
          key={`txt-${current.id}`}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="max-w-2xl"
        >
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px] font-medium text-white/80">
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 uppercase tracking-wider text-[10px]">
              {current.originalLanguage === 'ko' ? 'Manhwa' : current.originalLanguage === 'zh' ? 'Manhua' : 'Manga'}
            </span>
            {current.year && <span>{current.year}</span>}
            <span className="capitalize">· {current.status}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.03em] text-white leading-[1.06]">
            {current.title}
          </h1>

          {current.tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-x-2.5 gap-y-1">
              {current.tags.slice(0, 3).map((t) => (
                <span key={t} className="text-[11.5px] sm:text-[12px] text-white/65">{t}</span>
              ))}
            </div>
          )}

          <p className="mt-3 line-clamp-2 sm:line-clamp-3 max-w-xl text-[13.5px] sm:text-[15px] leading-relaxed text-white/75">
            {current.description}
          </p>

          <div className="mt-5 sm:mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3">
            <Link
              to={`/manga/${current.id}`}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 sm:px-7 py-2.5 sm:py-3 text-[13px] sm:text-[14px] font-semibold text-black hover:bg-white/90 transition"
            >
              <BookOpen className="h-4 w-4" />
              Start Reading
            </Link>
            <button
              onClick={() => updateLibrary(current, saved ? null : 'reading')}
              className="inline-flex items-center gap-2 rounded-full glass-pill px-4 sm:px-6 py-2.5 sm:py-3 text-[13px] sm:text-[14px] font-medium text-white hover:bg-white/15 transition"
            >
              {saved ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
              {saved ? 'Saved' : 'Library'}
            </button>
          </div>

          <div className="mt-7 flex items-center gap-2">
            {featured.map((f, i) => (
              <button
                key={f.id}
                onClick={() => setIdx(i)}
                className={`h-1 rounded-full transition-all ${i === idx ? 'w-8 bg-white' : 'w-2 bg-white/30'}`}
                aria-label={f.title}
              />
            ))}
          </div>
        </motion.div>

        {current.coverUrl && (
          <Link to={`/manga/${current.id}`} className="hidden md:block w-[220px] lg:w-[250px] shrink-0">
            <div className="aspect-[2/3] overflow-hidden rounded-3xl border border-white/15 shadow-2xl">
              <img src={current.coverUrl} alt={current.title} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            </div>
          </Link>
        )}
      </div>
    </section>
  );
};

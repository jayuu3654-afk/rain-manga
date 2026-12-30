import React from 'react';
import { Link } from 'react-router-dom';
import { MangaSummary } from '../types/manga';

const LANG_BADGE: Record<string, string> = {
  ja: 'Manga',
  ko: 'Manhwa',
  zh: 'Manhua',
  'zh-hk': 'Manhua',
  en: 'Comic',
};

interface MangaCardProps {
  manga: MangaSummary;
  compact?: boolean;
  progress?: number; // 0..100
  subtitle?: string;
}

export const MangaCard: React.FC<MangaCardProps> = ({ manga, compact, progress, subtitle }) => {
  return (
    <Link
      to={`/manga/${manga.id}`}
      className={`group relative block shrink-0 snap-start outline-none [contain:layout_style] ${
        compact ? 'w-[126px] sm:w-[162px]' : 'w-full'
      }`}
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-2xl bg-[#111114] border border-white/[0.08] transition-[transform,border-color] duration-200 ease-out group-hover:scale-[1.03] group-hover:border-white/25 will-change-transform">
        {manga.coverUrl ? (
          <img
            src={manga.coverUrl}
            alt={manga.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onError={(e) => {
              const img = e.currentTarget;
              const step = img.dataset.step || '0';
              if (step === '0' && manga.coverUrl) {
                img.dataset.step = '1';
                img.src = manga.coverUrl.replace('.512.jpg', '.256.jpg');
              } else if (step === '1' && manga.coverUrl) {
                img.dataset.step = '2';
                img.src = manga.coverUrl.replace('.512.jpg', '');
              } else if (step === '2' && manga.coverUrl) {
                img.dataset.step = '3';
                img.src = manga.coverUrl.replace('https://uploads.mangadex.org', '/api/md-covers');
              }
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-4 text-center text-xs text-white/40">
            {manga.title}
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 opacity-60 group-hover:opacity-100 transition-opacity" />

        <span className="absolute left-2.5 top-2.5 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/90 border border-white/10">
          {LANG_BADGE[manga.originalLanguage] || 'Manga'}
        </span>

        {typeof progress === 'number' && progress > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <div className="h-full bg-[#2997FF]" style={{ width: `${Math.min(100, Math.max(4, progress))}%` }} />
          </div>
        )}
      </div>

      <div className="mt-2.5 px-0.5">
        <h3 className="truncate text-[13px] font-medium text-[#F5F5F7] group-hover:text-white">
          {manga.title}
        </h3>
        <p className="mt-0.5 truncate text-[11px] text-white/45">
          {subtitle || [manga.year, manga.status].filter(Boolean).join(' · ') || 'MangaDex'}
        </p>
      </div>
    </Link>
  );
};

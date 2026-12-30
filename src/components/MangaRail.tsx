import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MangaSummary } from '../types/manga';
import { MangaCard } from './MangaCard';

interface MangaRailProps {
  title: string;
  subtitle?: string;
  items: MangaSummary[];
  loading?: boolean;
  progressMap?: Record<string, { pct: number; label: string }>;
  action?: React.ReactNode;
}

export const MangaRail: React.FC<MangaRailProps> = ({
  title,
  subtitle,
  items,
  loading,
  progressMap,
  action,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const scroll = (dir: -1 | 1) => {
    if (!ref.current) return;
    ref.current.scrollBy({ left: dir * Math.max(360, ref.current.clientWidth * 0.78), behavior: 'smooth' });
  };

  if (!loading && items.length === 0) return null;

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-12 py-4 sm:py-5">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[13px] text-white/45">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {action}
          <button
            onClick={() => scroll(-1)}
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full glass text-white/75 hover:bg-white/15"
            aria-label="Scroll left"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={() => scroll(1)}
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full glass text-white/75 hover:bg-white/15"
            aria-label="Scroll right"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div ref={ref} className="no-scrollbar flex gap-4 overflow-x-auto pb-2 snap-x snap-proximity overscroll-x-contain">
        {loading
          ? Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="w-[148px] sm:w-[168px] shrink-0">
                <div className="aspect-[2/3] rounded-2xl skeleton" />
                <div className="mt-2.5 h-3.5 w-3/4 rounded skeleton" />
                <div className="mt-1.5 h-3 w-1/2 rounded skeleton" />
              </div>
            ))
          : items.map((m) => (
              <MangaCard
                key={m.id}
                manga={m}
                compact
                progress={progressMap?.[m.id]?.pct}
                subtitle={progressMap?.[m.id]?.label}
              />
            ))}
      </div>
    </section>
  );
};

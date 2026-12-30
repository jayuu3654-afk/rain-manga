import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns,
  Download,
  Loader2,
  ScrollText,
  SlidersHorizontal,
} from 'lucide-react';
import {
  buildPageUrl,
  decodeChapterParam,
  encodeChapterParam,
  getChapterPages,
  getExternalPages,
  getMangaChapters,
  getMangaDetail,
} from '../lib/mangadex';
import { downloadChapterCbz } from '../lib/downloader';
import { ChapterItem, ChapterPages, MangaSource, MangaSummary, ReaderTheme, ReaderWidth } from '../types/manga';
import { useManga } from '../context/MangaContext';

const THEME_CLASS: Record<ReaderTheme, string> = {
  oled: 'bg-black text-white',
  dark: 'bg-[#111115] text-white',
  sepia: 'bg-[#f4ecd8] text-[#2b2416]',
  light: 'bg-[#f5f5f7] text-[#111114]',
};

const WIDTH_CLASS: Record<ReaderWidth, string> = {
  compact: 'max-w-xl',
  comfortable: 'max-w-3xl',
  full: 'max-w-full',
};

export const ReaderPage: React.FC = () => {
  const { mangaId, chapterId: rawChapterId } = useParams<{ mangaId: string; chapterId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { settings, updateSettings, recordProgress } = useManga();

  const locState = (location.state || {}) as {
    manga?: MangaSummary;
    chapters?: ChapterItem[];
    source?: MangaSource;
  };
  const querySource = new URLSearchParams(location.search).get('source') as MangaSource | null;
  const activeSource: MangaSource = querySource || locState.source || 'mangadex';
  const chapterId = useMemo(() => (rawChapterId ? decodeChapterParam(rawChapterId) : ''), [rawChapterId]);
  const [manga, setManga] = useState<MangaSummary | null>(locState.manga || null);
  const [chapters, setChapters] = useState<ChapterItem[]>(locState.chapters || []);
  const [pages, setPages] = useState<ChapterPages | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageIdx, setPageIdx] = useState(0);
  const [showHud, setShowHud] = useState(true);
  const [showOptions, setShowOptions] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [dlLabel, setDlLabel] = useState<string | null>(null);

  const currentChapter = useMemo(
    () => chapters.find((c) => c.id === chapterId),
    [chapters, chapterId]
  );

  // Ordered ascending for Prev/Next navigation
  const ordered = useMemo(
    () =>
      [...chapters].sort(
        (a, b) => (parseFloat(a.chapter || '0') || 0) - (parseFloat(b.chapter || '0') || 0)
      ),
    [chapters]
  );
  const chPos = ordered.findIndex((c) => c.id === chapterId);
  const prevChapter = chPos > 0 ? ordered[chPos - 1] : null;
  const nextChapter = chPos >= 0 && chPos < ordered.length - 1 ? ordered[chPos + 1] : null;

  useEffect(() => {
    if (!manga && mangaId) getMangaDetail(mangaId).then(setManga).catch(() => {});
  }, [manga, mangaId]);

  useEffect(() => {
    if (chapters.length === 0 && mangaId) {
      getMangaChapters(mangaId, settings.preferredLang || 'en', 'asc', 200)
        .then(setChapters)
        .catch(() => {});
    }
  }, [chapters.length, mangaId, settings.preferredLang]);

  useEffect(() => {
    if (!chapterId) return;
    setLoading(true);
    setPageIdx(0);
    window.scrollTo({ top: 0 });
    const req =
      activeSource !== 'mangadex'
        ? getExternalPages(activeSource, chapterId)
        : getChapterPages(chapterId);
    req
      .then(setPages)
      .catch(() => setPages(null))
      .finally(() => setLoading(false));
  }, [chapterId, activeSource]);

  const files = useMemo(
    () => (pages ? (settings.dataSaver ? pages.dataSaver : pages.data) : []),
    [pages, settings.dataSaver]
  );

  // Save reading progress
  useEffect(() => {
    if (!manga || !chapterId || files.length === 0) return;
    const t = window.setTimeout(() => {
      recordProgress({
        manga_id: manga.id,
        manga_title: manga.title,
        cover_url: manga.coverUrl,
        chapter_id: chapterId,
        chapter_number: currentChapter?.chapter,
        chapter_title: currentChapter?.title,
        page_index: pageIdx,
        total_pages: files.length,
      });
    }, 600);
    return () => window.clearTimeout(t);
  }, [manga, chapterId, currentChapter, pageIdx, files.length, recordProgress]);

  // Keyboard navigation in page flip mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settings.mode !== 'page') return;
      if (e.key === 'ArrowRight') setPageIdx((p) => Math.min(files.length - 1, p + 1));
      if (e.key === 'ArrowLeft') setPageIdx((p) => Math.max(0, p - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settings.mode, files.length]);

  const goChapter = (ch: ChapterItem) => {
    const src = ch.source || activeSource;
    const encoded = encodeChapterParam(ch.id);
    const url = src === 'mangadex' ? `/read/${mangaId}/${encoded}` : `/read/${mangaId}/${encoded}?source=${src}`;
    navigate(url, { state: { manga, chapters, source: src }, replace: true });
  };

  return (
    <div className={`min-h-screen transition-colors duration-300 ${THEME_CLASS[settings.theme]}`}>
      {/* Top Floating HUD */}
      <header
        className={`fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-3 bg-black/80 px-4 py-3 text-white backdrop-blur-xl border-b border-white/10 transition-opacity duration-200 ${
          showHud ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate(`/manga/${mangaId}`)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full glass text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[14.5px] font-semibold">{manga?.title || 'Reader'}</h1>
            <p className="truncate text-[11.5px] text-white/60">
              Chapter {currentChapter?.chapter || '?'}
              {activeSource !== 'mangadex' ? ` · ${activeSource}` : ''}
              {files.length > 0 ? ` · Page ${pageIdx + 1} / ${files.length}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            disabled={downloading || !chapterId || !manga}
            onClick={async () => {
              if (!chapterId || !manga || downloading) return;
              setDownloading(true);
              setDlLabel('Starting...');
              try {
                await downloadChapterCbz(
                  manga.title,
                  currentChapter || { id: chapterId, chapter: '?' },
                  settings.dataSaver,
                  (p) => setDlLabel(`${p.done}/${p.total}`)
                );
              } catch (err) {
                alert(err instanceof Error ? err.message : 'Download failed');
              } finally {
                setDownloading(false);
                setDlLabel(null);
              }
            }}
            title="Download full chapter as CBZ"
            className="inline-flex items-center gap-1.5 rounded-full glass px-3 py-1.5 text-[12px] font-medium hover:bg-white/20 disabled:opacity-60"
          >
            {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>{dlLabel || 'CBZ'}</span>
          </button>

          <button
            onClick={() => updateSettings({ ...settings, mode: settings.mode === 'vertical' ? 'page' : 'vertical' })}
            className="inline-flex items-center gap-1.5 rounded-full glass px-3 py-1.5 text-[12px] font-medium hover:bg-white/20"
          >
            {settings.mode === 'vertical' ? <ScrollText className="h-3.5 w-3.5" /> : <Columns className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{settings.mode === 'vertical' ? 'Vertical' : 'Page'}</span>
          </button>

          <button
            onClick={() => setShowOptions((p) => !p)}
            className="flex h-9 w-9 items-center justify-center rounded-full glass text-white hover:bg-white/20"
            aria-label="Reader settings"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Options Popover */}
      {showOptions && (
        <div className="fixed right-4 top-16 z-50 w-72 rounded-3xl glass-strong p-4 text-white shadow-2xl space-y-4">
          <div>
            <p className="text-[11.5px] font-medium text-white/55 mb-2">Reading Theme</p>
            <div className="grid grid-cols-4 gap-1.5">
              {(['oled', 'dark', 'sepia', 'light'] as ReaderTheme[]).map((t) => (
                <button
                  key={t}
                  onClick={() => updateSettings({ ...settings, theme: t })}
                  className={`rounded-xl py-1.5 text-[11.5px] font-medium capitalize border transition ${
                    settings.theme === t ? 'bg-[#2997FF] border-[#2997FF] text-white' : 'bg-white/[0.06] border-white/10 text-white/75'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11.5px] font-medium text-white/55 mb-2">Page Width</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(['compact', 'comfortable', 'full'] as ReaderWidth[]).map((w) => (
                <button
                  key={w}
                  onClick={() => updateSettings({ ...settings, width: w })}
                  className={`rounded-xl py-1.5 text-[11.5px] font-medium capitalize border transition ${
                    settings.width === w ? 'bg-white border-white text-black' : 'bg-white/[0.06] border-white/10 text-white/75'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between text-[12.5px] cursor-pointer">
            <span className="text-white/80">Data Saver (Faster load)</span>
            <input
              type="checkbox"
              checked={settings.dataSaver}
              onChange={(e) => updateSettings({ ...settings, dataSaver: e.target.checked })}
              className="h-4 w-4 accent-[#2997FF]"
            />
          </label>
        </div>
      )}

      {/* Main Content */}
      <main
        onClick={() => { setShowHud((p) => !p); setShowOptions(false); }}
        className="min-h-screen pt-14 pb-24"
      >
        {loading ? (
          <div className="flex h-[70vh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin opacity-60" />
          </div>
        ) : !pages || files.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-[15px] opacity-70">Could not load chapter pages.</p>
          </div>
        ) : settings.mode === 'vertical' ? (
          <div className={`mx-auto ${WIDTH_CLASS[settings.width]} flex flex-col`}>
            {files.map((file, i) => (
              <img
                key={file}
                src={buildPageUrl(pages, file, settings.dataSaver)}
                alt={`Page ${i + 1}`}
                loading={i < 3 ? 'eager' : 'lazy'}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-auto block select-none"
                onMouseEnter={() => setPageIdx(i)}
              />
            ))}
          </div>
        ) : (
          <div className="relative flex min-h-[82vh] items-center justify-center px-2">
            <button
              onClick={(e) => { e.stopPropagation(); setPageIdx((p) => Math.max(0, p - 1)); }}
              className="absolute left-3 z-20 flex h-11 w-11 items-center justify-center rounded-full glass text-white hover:bg-white/20"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <img
              src={buildPageUrl(pages, files[pageIdx], settings.dataSaver)}
              alt={`Page ${pageIdx + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-[86vh] w-auto max-w-full object-contain select-none"
            />
            <button
              onClick={(e) => { e.stopPropagation(); setPageIdx((p) => Math.min(files.length - 1, p + 1)); }}
              className="absolute right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full glass text-white hover:bg-white/20"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* Chapter navigation footer */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="mx-auto mt-10 flex max-w-2xl items-center justify-between gap-3 px-4"
        >
          <button
            disabled={!prevChapter}
            onClick={() => prevChapter && goChapter(prevChapter)}
            className="inline-flex items-center gap-1.5 rounded-full glass px-5 py-2.5 text-[13px] font-medium text-white disabled:opacity-35 hover:bg-white/20"
          >
            <ChevronLeft className="h-4 w-4" /> Prev Chapter
          </button>
          <button
            disabled={!nextChapter}
            onClick={() => nextChapter && goChapter(nextChapter)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-6 py-2.5 text-[13px] font-semibold text-black disabled:opacity-35 hover:bg-white/90"
          >
            Next Chapter <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </main>
    </div>
  );
};

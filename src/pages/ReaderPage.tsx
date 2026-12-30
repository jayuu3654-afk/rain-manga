import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns,
  Download,
  HardDriveDownload,
  List,
  Loader2,
  Pause,
  Play,
  ScrollText,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  buildPageUrl,
  decodeChapterParam,
  encodeChapterParam,
  getChapterPages,
  getMangaChapters,
  getMangaDetail,
} from '../lib/mangadex';
import { downloadChapterCbz } from '../lib/downloader';
import {
  getOfflineChapterBlobs,
  removeOfflineChapter,
  saveChapterOffline,
} from '../lib/offlineDb';
import { ChapterItem, ChapterPages, MangaSummary, ReaderTheme, ReaderWidth } from '../types/manga';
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
  const { mangaId, chapterId } = useParams<{ mangaId: string; chapterId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { settings, updateSettings, recordProgress } = useManga();

  const locState = (location.state || {}) as { manga?: MangaSummary; chapters?: ChapterItem[] };
  const [manga, setManga] = useState<MangaSummary | null>(locState.manga || null);
  const [chapters, setChapters] = useState<ChapterItem[]>(locState.chapters || []);
  const [pages, setPages] = useState<ChapterPages | null>(null);
  const [offlineUrls, setOfflineUrls] = useState<string[] | null>(null);
  const [isSavedOffline, setIsSavedOffline] = useState(false);
  const [savingOffline, setSavingOffline] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [pageIdx, setPageIdx] = useState(0);
  const [showHud, setShowHud] = useState(true);
  const [showOptions, setShowOptions] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [dlLabel, setDlLabel] = useState<string | null>(null);

  // Hands-free auto-scroll state (for vertical webtoon mode)
  const [autoScrolling, setAutoScrolling] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(2); // 1..5

  const pageElsRef = useRef<Map<number, HTMLImageElement>>(new Map());

  const realChapterId = useMemo(
    () => (chapterId ? decodeChapterParam(chapterId) : ''),
    [chapterId]
  );

  const currentChapter = useMemo(
    () => chapters.find((c) => c.id === realChapterId || c.id === chapterId),
    [chapters, realChapterId, chapterId]
  );

  const ordered = useMemo(
    () =>
      [...chapters].sort(
        (a, b) => (parseFloat(a.chapter || '0') || 0) - (parseFloat(b.chapter || '0') || 0)
      ),
    [chapters]
  );
  const chPos = ordered.findIndex((c) => c.id === realChapterId || c.id === chapterId);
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

  // Load chapter — checks IndexedDB Offline Store FIRST (works with zero internet!)
  useEffect(() => {
    if (!chapterId) return;
    let active = true;
    const createdUrls: string[] = [];

    setLoading(true);
    setPageIdx(0);
    setAutoScrolling(false);
    pageElsRef.current.clear();
    window.scrollTo({ top: 0 });

    getOfflineChapterBlobs(chapterId).then(async (blobs) => {
      if (!active) return;
      if (blobs && blobs.length > 0) {
        blobs.forEach((b) => createdUrls.push(URL.createObjectURL(b)));
        setOfflineUrls(createdUrls);
        setIsSavedOffline(true);
        setPages(null);
        setLoading(false);
        return;
      }

      setOfflineUrls(null);
      setIsSavedOffline(false);
      try {
        const res = await getChapterPages(chapterId);
        if (active) setPages(res);
      } catch {
        if (active) setPages(null);
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [chapterId]);

  const pageUrls = useMemo(() => {
    if (offlineUrls && offlineUrls.length > 0) return offlineUrls;
    if (!pages) return [];
    const files = settings.dataSaver ? pages.dataSaver : pages.data;
    return files.map((file) => buildPageUrl(pages, file, settings.dataSaver));
  }, [offlineUrls, pages, settings.dataSaver]);

  // Real-time vertical reading progress via IntersectionObserver
  useEffect(() => {
    if (settings.mode !== 'vertical' || pageUrls.length === 0) return;
    const obs = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idx = Number((entry.target as HTMLElement).dataset.pageIdx);
            if (!Number.isNaN(idx)) {
              bestRatio = entry.intersectionRatio;
              bestIdx = idx;
            }
          }
        });
        if (bestIdx >= 0) setPageIdx(bestIdx);
      },
      { threshold: [0.15, 0.4, 0.65] }
    );

    pageElsRef.current.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [settings.mode, pageUrls]);

  // Save reading progress automatically
  useEffect(() => {
    if (!manga || !chapterId || pageUrls.length === 0) return;
    const t = window.setTimeout(() => {
      recordProgress({
        manga_id: manga.id,
        manga_title: manga.title,
        cover_url: manga.coverUrl,
        chapter_id: chapterId,
        chapter_number: currentChapter?.chapter,
        chapter_title: currentChapter?.title,
        page_index: pageIdx,
        total_pages: pageUrls.length,
      });
    }, 500);
    return () => window.clearTimeout(t);
  }, [manga, chapterId, currentChapter, pageIdx, pageUrls.length, recordProgress]);

  // Hands-free Auto-Scroll loop
  useEffect(() => {
    if (!autoScrolling || settings.mode !== 'vertical') return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      window.scrollBy(0, (scrollSpeed * 0.14) * dt);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoScrolling, scrollSpeed, settings.mode]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowDrawer(false);
        setShowOptions(false);
      } else if (settings.mode === 'page') {
        if (e.key === 'ArrowRight') setPageIdx((p) => Math.min(pageUrls.length - 1, p + 1));
        if (e.key === 'ArrowLeft') setPageIdx((p) => Math.max(0, p - 1));
      } else if (e.key === ' ' && !showDrawer && !showOptions) {
        e.preventDefault();
        setAutoScrolling((s) => !s);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settings.mode, pageUrls.length, showDrawer, showOptions]);

  const goChapter = (ch: ChapterItem) => {
    setShowDrawer(false);
    navigate(`/read/${mangaId}/${encodeChapterParam(ch.id)}`, { state: { manga, chapters }, replace: true });
  };

  const toggleOfflineSave = async () => {
    if (!chapterId || !manga || savingOffline) return;
    if (isSavedOffline) {
      await removeOfflineChapter(chapterId);
      setIsSavedOffline(false);
      return;
    }
    setSavingOffline('0%');
    try {
      await saveChapterOffline(
        { id: manga.id, title: manga.title, coverUrl: manga.coverUrl },
        currentChapter || { id: chapterId, chapter: '?' },
        settings.dataSaver,
        (done, total) => setSavingOffline(`${done}/${total}`)
      );
      setIsSavedOffline(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not save offline');
    } finally {
      setSavingOffline(null);
    }
  };

  const progressPct = pageUrls.length > 0 ? ((pageIdx + 1) / pageUrls.length) * 100 : 0;

  return (
    <div className={`min-h-screen transition-colors duration-300 ${THEME_CLASS[settings.theme]}`}>
      {/* Thin Apple Reading Progress Bar */}
      <div className="fixed inset-x-0 top-0 z-50 h-[2.5px] bg-white/10 pointer-events-none">
        <div
          className="h-full bg-[#2997FF] transition-all duration-150"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Top Floating HUD */}
      <header
        className={`fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 bg-black/85 px-3 sm:px-4 py-3 text-white backdrop-blur-xl border-b border-white/10 transition-opacity duration-200 ${
          showHud ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => navigate(`/manga/${mangaId}`)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full glass text-white hover:bg-white/20"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[14px] sm:text-[14.5px] font-semibold">
              {manga?.title || 'Reader'}
            </h1>
            <p className="truncate text-[11px] text-white/60">
              Ch. {currentChapter?.chapter || '?'}
              {pageUrls.length > 0 ? ` · Page ${pageIdx + 1} / ${pageUrls.length}` : ''}
              {isSavedOffline ? ' · Offline' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Quick-Jump Chapter Drawer */}
          <button
            onClick={() => { setShowDrawer(true); setShowOptions(false); }}
            title="Chapters list"
            className="flex h-9 w-9 items-center justify-center rounded-full glass text-white hover:bg-white/20"
          >
            <List className="h-4 w-4" />
          </button>

          {/* Auto-scroll toggle (vertical mode) */}
          {settings.mode === 'vertical' && (
            <button
              onClick={() => setAutoScrolling((s) => !s)}
              title="Toggle Auto-Scroll (Space)"
              className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                autoScrolling
                  ? 'bg-[#2997FF] text-white'
                  : 'glass text-white hover:bg-white/20'
              }`}
            >
              {autoScrolling ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
            </button>
          )}

          {/* Save Offline (IndexedDB) */}
          <button
            disabled={Boolean(savingOffline) || !manga}
            onClick={toggleOfflineSave}
            title={isSavedOffline ? 'Saved Offline (click to remove)' : 'Save chapter for Offline reading'}
            className={`inline-flex h-9 items-center gap-1 rounded-full px-2.5 sm:px-3 text-[11.5px] font-medium transition ${
              isSavedOffline
                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/35'
                : 'glass text-white hover:bg-white/20'
            }`}
          >
            {savingOffline ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <HardDriveDownload className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {savingOffline || (isSavedOffline ? 'Saved' : 'Offline')}
            </span>
          </button>

          {/* Download CBZ */}
          <button
            disabled={downloading || !chapterId || !manga}
            onClick={async () => {
              if (!chapterId || !manga || downloading) return;
              setDownloading(true);
              setDlLabel('...');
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
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-full glass px-3 text-[12px] font-medium hover:bg-white/20 disabled:opacity-60"
          >
            {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>{dlLabel || 'CBZ'}</span>
          </button>

          <button
            onClick={() => updateSettings({ ...settings, mode: settings.mode === 'vertical' ? 'page' : 'vertical' })}
            title="Switch Vertical / Page mode"
            className="flex h-9 w-9 items-center justify-center rounded-full glass hover:bg-white/20"
          >
            {settings.mode === 'vertical' ? <ScrollText className="h-4 w-4" /> : <Columns className="h-4 w-4" />}
          </button>

          <button
            onClick={() => { setShowOptions((p) => !p); setShowDrawer(false); }}
            className="flex h-9 w-9 items-center justify-center rounded-full glass text-white hover:bg-white/20"
            aria-label="Reader settings"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Quick-Jump Chapter Drawer */}
      {showDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm" onClick={() => setShowDrawer(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-80 max-w-[85vw] flex-col glass-strong border-l border-white/15 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
              <div>
                <h2 className="text-[15px] font-semibold">Chapters</h2>
                <p className="text-[11.5px] text-white/50">{ordered.length} available</p>
              </div>
              <button
                onClick={() => setShowDrawer(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {ordered.map((ch) => {
                const active = ch.id === realChapterId || ch.id === chapterId;
                return (
                  <button
                    key={ch.id}
                    onClick={() => goChapter(ch)}
                    className={`w-full rounded-xl px-3.5 py-2.5 text-left transition ${
                      active
                        ? 'bg-[#2997FF]/25 border border-[#2997FF]/45 text-white'
                        : 'hover:bg-white/[0.08] border border-transparent text-white/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold">Chapter {ch.chapter || '?'}</span>
                      <span className="text-[10px] uppercase text-white/45">{ch.translatedLanguage}</span>
                    </div>
                    {ch.title && <p className="truncate text-[11.5px] text-white/55">{ch.title}</p>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Options Popover */}
      {showOptions && (
        <div className="fixed right-3 top-16 z-50 w-72 rounded-3xl glass-strong p-4 text-white shadow-2xl space-y-4">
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

          <div>
            <div className="flex items-center justify-between text-[11.5px] text-white/55 mb-1.5">
              <span>Auto-Scroll Speed</span>
              <span className="text-white font-medium">{scrollSpeed}x</span>
            </div>
            <input
              type="range"
              min={1}
              max={5}
              step={0.5}
              value={scrollSpeed}
              onChange={(e) => setScrollSpeed(parseFloat(e.target.value))}
              className="w-full accent-[#2997FF]"
            />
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
        ) : pageUrls.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-[15px] opacity-70">Could not load chapter pages.</p>
          </div>
        ) : settings.mode === 'vertical' ? (
          <div className={`mx-auto ${WIDTH_CLASS[settings.width]} flex flex-col`}>
            {pageUrls.map((src, i) => (
              <img
                key={`${chapterId}-${i}`}
                ref={(el) => {
                  if (el) pageElsRef.current.set(i, el);
                  else pageElsRef.current.delete(i);
                }}
                data-page-idx={i}
                src={src}
                alt={`Page ${i + 1}`}
                loading={i < 3 ? 'eager' : 'lazy'}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-auto block select-none"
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
              src={pageUrls[pageIdx]}
              alt={`Page ${pageIdx + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-[86vh] w-auto max-w-full object-contain select-none"
            />
            <button
              onClick={(e) => { e.stopPropagation(); setPageIdx((p) => Math.min(pageUrls.length - 1, p + 1)); }}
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

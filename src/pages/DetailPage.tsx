import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDownUp, ArrowLeft, BookOpen, Globe2, Layers, Loader2 } from 'lucide-react';
import {
  encodeChapterParam,
  FALLBACK_SOURCES,
  getExternalChapters,
  getMangaChapters,
  getMangaDetail,
  MANGA_LANGUAGES,
  MANGA_SOURCES,
} from '../lib/mangadex';
import { ChapterItem, LibraryStatus, MangaSource, MangaSummary } from '../types/manga';
import { useManga } from '../context/MangaContext';

export const DetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { settings, getLibraryStatus, updateLibrary, progress } = useManga();

  const [manga, setManga] = useState<MangaSummary | null>(null);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingCh, setLoadingCh] = useState(true);
  const [lang, setLang] = useState(settings.preferredLang || 'en');
  const [order, setOrder] = useState<'desc' | 'asc'>('desc');
  const [source, setSource] = useState<MangaSource>('mangadex');
  const [matchedTitle, setMatchedTitle] = useState<string | null>(null);
  const [autoFallbackMsg, setAutoFallbackMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setSource('mangadex');
    setAutoFallbackMsg(null);
    setMatchedTitle(null);
    getMangaDetail(id).then(setManga).catch(() => setManga(null)).finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!id || !manga) return;
    let active = true;
    setLoadingCh(true);
    setAutoFallbackMsg(null);
    setMatchedTitle(null);

    const load = async () => {
      if (source === 'mangadex') {
        const list = await getMangaChapters(id, lang, order, 200);
        if (!active) return;
        if (list.length > 0) {
          setChapters(list.map((c) => ({ ...c, source: 'mangadex' })));
          return;
        }
        // Try all languages on MangaDex first
        if (lang !== 'all') {
          const allList = await getMangaChapters(id, 'all', order, 200);
          if (!active) return;
          if (allList.length > 0) {
            setChapters(allList.map((c) => ({ ...c, source: 'mangadex' })));
            setAutoFallbackMsg(`No "${lang.toUpperCase()}" chapters on MangaDex — showing all available languages.`);
            return;
          }
        }
        // Auto-fallback across working reverse-engineered sources (handles DMCA gaps!)
        for (const fb of FALLBACK_SOURCES) {
          if (fb === 'mangadex') continue;
          try {
            const res = await getExternalChapters(fb, manga.title, order);
            if (!active) return;
            if (res.chapters.length > 0) {
              setChapters(res.chapters);
              setMatchedTitle(res.matchedTitle || null);
              setAutoFallbackMsg(`MangaDex has no chapters (likely DMCA) — auto-loaded from ${MANGA_SOURCES.find((s) => s.id === fb)?.label}.`);
              return;
            }
          } catch {
            // Try next source
          }
        }
        setChapters([]);
        return;
      }

      const res = await getExternalChapters(source, manga.title, order);
      if (!active) return;
      setChapters(res.chapters);
      setMatchedTitle(res.matchedTitle || null);
    };

    load()
      .catch(() => { if (active) setChapters([]); })
      .finally(() => { if (active) setLoadingCh(false); });

    return () => { active = false; };
  }, [id, manga, lang, order, source]);

  if (loading) {
    return (
      <div className="min-h-screen bg-black pt-24 px-6">
        <div className="mx-auto max-w-6xl h-72 rounded-3xl skeleton" />
      </div>
    );
  }

  if (!manga) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black">
        <p className="text-white text-lg font-semibold mb-4">Title not found</p>
        <button onClick={() => navigate(-1)} className="rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-black">
          Go Back
        </button>
      </div>
    );
  }

  const libStatus = getLibraryStatus(manga.id);
  const savedProgress = progress.find((p) => p.manga_id === manga.id);
  const firstChapter = order === 'asc' ? chapters[0] : chapters[chapters.length - 1];
  const activeSource: MangaSource = chapters[0]?.source || source;
  const resumeChapter = savedProgress
    ? chapters.find((c) => c.id === savedProgress.chapter_id) || firstChapter
    : firstChapter;
  const chapterLink = (ch: ChapterItem) => {
    const src = ch.source || activeSource;
    const encoded = encodeChapterParam(ch.id);
    return src === 'mangadex' ? `/read/${manga.id}/${encoded}` : `/read/${manga.id}/${encoded}?source=${src}`;
  };

  return (
    <div className="min-h-screen bg-black pb-28 md:pb-24">
      <div className="relative h-[46vh] min-h-[340px] w-full overflow-hidden">
        {manga.coverUrl && (
          <img src={manga.coverUrl} alt="" className="h-full w-full object-cover blur-3xl scale-110 opacity-40" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/30" />
        <button
          onClick={() => navigate(-1)}
          className="absolute left-5 sm:left-10 top-24 z-20 inline-flex items-center gap-2 rounded-full glass px-4 py-2 text-[13px] font-medium text-white hover:bg-white/20"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
      </div>

      <div className="relative z-10 mx-auto -mt-44 max-w-6xl px-5 sm:px-8">
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 md:gap-8">
          <div className="w-[155px] sm:w-[210px] md:w-[220px] shrink-0">
            <div className="aspect-[2/3] overflow-hidden rounded-3xl border border-white/15 shadow-2xl bg-[#111]">
              {manga.coverUrl && (
                <img
                  src={manga.coverUrl}
                  alt={manga.title}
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
                    }
                  }}
                />
              )}
            </div>
          </div>

          <div className="flex-1 pt-2">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-white/75 mb-3">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 uppercase text-[10px] font-semibold">
                {manga.originalLanguage === 'ko' ? 'Manhwa' : manga.originalLanguage === 'zh' ? 'Manhua' : 'Manga'}
              </span>
              {manga.year && <span>{manga.year}</span>}
              <span className="capitalize">· {manga.status}</span>
              {manga.demographic && <span className="capitalize">· {manga.demographic}</span>}
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">{manga.title}</h1>
            {manga.authors.length > 0 && (
              <p className="mt-2 text-[13.5px] text-white/60">By {manga.authors.join(', ')}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-1.5">
              {manga.tags.slice(0, 10).map((t) => (
                <span key={t} className="rounded-full bg-white/[0.07] px-3 py-1 text-[11.5px] text-white/75 border border-white/[0.08]">
                  {t}
                </span>
              ))}
            </div>

            <p className="mt-5 max-w-3xl text-[14.5px] leading-relaxed text-white/75 whitespace-pre-line line-clamp-6">
              {manga.description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {resumeChapter && (
                <Link
                  to={chapterLink(resumeChapter)}
                  state={{ manga, chapters, source: resumeChapter.source || activeSource }}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3 text-[14px] font-semibold text-black hover:bg-white/90 transition"
                >
                  <BookOpen className="h-4 w-4" />
                  {savedProgress ? `Continue Ch. ${savedProgress.chapter_number || ''}` : 'Start Reading'}
                </Link>
              )}

              <select
                value={libStatus || ''}
                onChange={(e) => updateLibrary(manga, (e.target.value || null) as LibraryStatus | null)}
                className="rounded-full glass-pill px-5 py-3 text-[13.5px] font-medium text-white outline-none cursor-pointer"
              >
                <option value="" className="bg-[#111]">+ Add to Library</option>
                <option value="reading" className="bg-[#111]">📖 Reading</option>
                <option value="plan" className="bg-[#111]">🔖 Plan to Read</option>
                <option value="completed" className="bg-[#111]">✅ Completed</option>
              </select>
            </div>
          </div>
        </div>

        {/* Chapters */}
        <section className="mt-12 rounded-3xl glass p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-[19px] font-semibold text-white">
              Chapters <span className="text-white/45 font-normal text-[15px]">({chapters.length})</span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {source === 'mangadex' && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] border border-white/10 px-3 py-1.5">
                  <Globe2 className="h-3.5 w-3.5 text-white/50" />
                  <select
                    value={lang}
                    onChange={(e) => setLang(e.target.value)}
                    className="bg-transparent text-[12px] text-white outline-none cursor-pointer"
                  >
                    <option value="all" className="bg-[#111]">All Languages</option>
                    {MANGA_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code} className="bg-[#111]">
                        {l.flag} {l.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                onClick={() => setOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] border border-white/10 px-3.5 py-1.5 text-[12px] text-white/85 hover:bg-white/[0.14]"
              >
                <ArrowDownUp className="h-3.5 w-3.5" />
                {order === 'desc' ? 'Newest' : 'Oldest'}
              </button>
            </div>
          </div>

          {/* Multi-Source Switcher */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-white/50 mr-1">
              <Layers className="h-3.5 w-3.5" /> Source:
            </span>
            {MANGA_SOURCES.map((s) => {
              const selected = source === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSource(s.id)}
                  title={s.hint}
                  className={`rounded-full px-3.5 py-1.5 text-[12px] font-medium border transition ${
                    selected
                      ? 'bg-[#2997FF] border-[#2997FF] text-white'
                      : 'bg-white/[0.05] border-white/10 text-white/75 hover:bg-white/[0.12]'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
            {matchedTitle && (
              <span className="text-[11.5px] text-white/45 ml-1 truncate max-w-xs">
                Matched: {matchedTitle}
              </span>
            )}
          </div>

          {autoFallbackMsg && (
            <p className="mb-4 rounded-xl bg-amber-500/10 border border-amber-400/25 px-3.5 py-2 text-[12px] text-amber-200">
              {autoFallbackMsg}
            </p>
          )}

          {loadingCh ? (
            <div className="py-12 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-white/60" /></div>
          ) : chapters.length === 0 ? (
            <p className="py-10 text-center text-[14px] text-white/50">
              No chapters found on this source. Try switching to WeebCentral, MangaPill, or MangaKatana above.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[520px] overflow-y-auto pr-1">
              {chapters.map((ch) => {
                const isLastRead = savedProgress?.chapter_id === ch.id;
                const chSource = ch.source || activeSource;
                return (
                  <Link
                    key={`${chSource}-${ch.id}`}
                    to={chapterLink(ch)}
                    state={{ manga, chapters, source: chSource }}
                    className={`rounded-2xl p-3.5 border transition ${
                      isLastRead
                        ? 'bg-[#2997FF]/20 border-[#2997FF]/45'
                        : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-white">
                        Chapter {ch.chapter || '?'}
                      </span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase text-white/70">
                        {ch.translatedLanguage}
                      </span>
                    </div>
                    {ch.title && <p className="mt-0.5 truncate text-[12px] text-white/60">{ch.title}</p>}
                    <p className="mt-1 text-[11px] text-white/40">
                      {ch.pages > 0 ? `${ch.pages} pages · ` : ''}
                      {ch.scanlationGroup || chSource}
                    </p>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

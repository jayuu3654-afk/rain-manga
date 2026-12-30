import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_READER_SETTINGS,
  loadLibrary,
  loadProgress,
  loadReaderSettings,
  saveProgress,
  saveReaderSettings,
  setLibraryStatus,
} from '../lib/storage';
import {
  LibraryEntry,
  LibraryStatus,
  MangaSummary,
  ReaderSettings,
  ReadingProgressEntry,
} from '../types/manga';

interface MangaContextValue {
  settings: ReaderSettings;
  library: LibraryEntry[];
  progress: ReadingProgressEntry[];
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  updateSettings: (next: ReaderSettings) => Promise<void>;
  getLibraryStatus: (mangaId: string) => LibraryStatus | null;
  updateLibrary: (manga: MangaSummary, status: LibraryStatus | null) => Promise<void>;
  recordProgress: (entry: Omit<ReadingProgressEntry, 'last_read_at'>) => Promise<void>;
}

const MangaContext = createContext<MangaContextValue | null>(null);

export const MangaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [progress, setProgress] = useState<ReadingProgressEntry[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    Promise.all([loadReaderSettings(), loadLibrary(), loadProgress()]).then(([s, l, p]) => {
      setSettings(s);
      setLibrary(l);
      setProgress(p);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const updateSettings = useCallback(async (next: ReaderSettings) => {
    setSettings(next);
    await saveReaderSettings(next);
  }, []);

  const getLibraryStatus = useCallback(
    (mangaId: string) => library.find((x) => x.manga_id === mangaId)?.status ?? null,
    [library]
  );

  const updateLibrary = useCallback(async (manga: MangaSummary, status: LibraryStatus | null) => {
    const updated = await setLibraryStatus(
      {
        manga_id: manga.id,
        title: manga.title,
        cover_url: manga.coverUrl,
        original_lang: manga.originalLanguage,
        year: manga.year,
      },
      status
    );
    setLibrary(updated);
  }, []);

  const recordProgress = useCallback(async (entry: Omit<ReadingProgressEntry, 'last_read_at'>) => {
    await saveProgress(entry);
    const updated = await loadProgress();
    setProgress(updated);
  }, []);

  return (
    <MangaContext.Provider
      value={{
        settings,
        library,
        progress,
        searchOpen,
        setSearchOpen,
        updateSettings,
        getLibraryStatus,
        updateLibrary,
        recordProgress,
      }}
    >
      {children}
    </MangaContext.Provider>
  );
};

export function useManga() {
  const ctx = useContext(MangaContext);
  if (!ctx) throw new Error('useManga must be used inside MangaProvider');
  return ctx;
}

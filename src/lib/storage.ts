import { LibraryEntry, LibraryStatus, ReaderSettings, ReadingProgressEntry } from '../types/manga';
import { supabase } from './supabase';

const KEYS = {
  library: 'rain_manga_library_v1',
  progress: 'rain_manga_progress_v1',
  settings: 'rain_manga_settings_v1',
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  mode: 'vertical',
  theme: 'oled',
  width: 'comfortable',
  dataSaver: false,
  preferredLang: 'en',
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write<T>(key: string, val: T) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore
  }
}

async function uid(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function loadReaderSettings(): Promise<ReaderSettings> {
  const local = { ...DEFAULT_READER_SETTINGS, ...read<Partial<ReaderSettings>>(KEYS.settings, {}) };
  const userId = await uid();
  if (!supabase || !userId) return local;
  const { data } = await supabase.from('reader_settings').select('*').eq('user_id', userId).maybeSingle();
  if (!data) return local;
  const merged: ReaderSettings = {
    mode: data.mode || local.mode,
    theme: data.theme || local.theme,
    width: data.width || local.width,
    dataSaver: typeof data.data_saver === 'boolean' ? data.data_saver : local.dataSaver,
    preferredLang: data.preferred_lang || local.preferredLang,
  };
  write(KEYS.settings, merged);
  return merged;
}

export async function saveReaderSettings(next: ReaderSettings): Promise<void> {
  write(KEYS.settings, next);
  const userId = await uid();
  if (!supabase || !userId) return;
  await supabase.from('reader_settings').upsert({
    user_id: userId,
    mode: next.mode,
    theme: next.theme,
    width: next.width,
    data_saver: next.dataSaver,
    preferred_lang: next.preferredLang,
    updated_at: new Date().toISOString(),
  });
}

export async function loadLibrary(): Promise<LibraryEntry[]> {
  const local = read<LibraryEntry[]>(KEYS.library, []);
  const userId = await uid();
  if (!supabase || !userId) return local;
  const { data } = await supabase.from('library').select('*').eq('user_id', userId).order('updated_at', { ascending: false });
  if (!data) return local;
  write(KEYS.library, data);
  return data as LibraryEntry[];
}

export async function setLibraryStatus(
  entry: Omit<LibraryEntry, 'updated_at' | 'status'>,
  status: LibraryStatus | null
): Promise<LibraryEntry[]> {
  const current = read<LibraryEntry[]>(KEYS.library, []);
  const userId = await uid();
  let updated: LibraryEntry[];
  if (!status) {
    updated = current.filter((x) => x.manga_id !== entry.manga_id);
    if (supabase && userId) {
      await supabase.from('library').delete().eq('user_id', userId).eq('manga_id', entry.manga_id);
    }
  } else {
    const full: LibraryEntry = { ...entry, status, updated_at: new Date().toISOString() };
    updated = [full, ...current.filter((x) => x.manga_id !== entry.manga_id)];
    if (supabase && userId) {
      await supabase.from('library').upsert({ user_id: userId, ...full });
    }
  }
  write(KEYS.library, updated);
  return updated;
}

export async function loadProgress(): Promise<ReadingProgressEntry[]> {
  const local = read<ReadingProgressEntry[]>(KEYS.progress, []);
  const userId = await uid();
  if (!supabase || !userId) return local;
  const { data } = await supabase.from('reading_progress').select('*').eq('user_id', userId).order('last_read_at', { ascending: false }).limit(30);
  if (!data) return local;
  write(KEYS.progress, data);
  return data as ReadingProgressEntry[];
}

export async function saveProgress(entry: Omit<ReadingProgressEntry, 'last_read_at'>): Promise<void> {
  const full: ReadingProgressEntry = { ...entry, last_read_at: new Date().toISOString() };
  const current = read<ReadingProgressEntry[]>(KEYS.progress, []);
  const updated = [full, ...current.filter((x) => x.manga_id !== entry.manga_id)].slice(0, 30);
  write(KEYS.progress, updated);

  const userId = await uid();
  if (!supabase || !userId) return;
  await supabase.from('reading_progress').upsert({ user_id: userId, ...full });
}

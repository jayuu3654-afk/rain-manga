export type MangaSource = 'mangadex' | 'weebcentral' | 'mangapill' | 'mangakatana';
export type LibraryStatus = 'reading' | 'plan' | 'completed';
export type ReaderMode = 'vertical' | 'page';
export type ReaderTheme = 'oled' | 'dark' | 'sepia' | 'light';
export type ReaderWidth = 'compact' | 'comfortable' | 'full';

export interface MangaSummary {
  id: string;
  title: string;
  altTitle?: string;
  description: string;
  coverUrl?: string;
  status: string;
  year?: number;
  originalLanguage: string; // ja, ko, zh, en, etc.
  demographic?: string;
  tags: string[];
  authors: string[];
  contentRating: string;
}

export interface ChapterItem {
  id: string;
  volume?: string;
  chapter?: string;
  title?: string;
  translatedLanguage: string;
  pages: number;
  publishAt: string;
  scanlationGroup?: string;
  source?: MangaSource;
}

export interface ChapterPages {
  baseUrl: string;
  hash: string;
  data: string[];
  dataSaver: string[];
  directPages?: string[];
  source?: MangaSource;
}

export interface LibraryEntry {
  manga_id: string;
  title: string;
  cover_url?: string;
  status: LibraryStatus;
  original_lang?: string;
  year?: number;
  updated_at: string;
}

export interface ReadingProgressEntry {
  manga_id: string;
  manga_title: string;
  cover_url?: string;
  chapter_id: string;
  chapter_number?: string;
  chapter_title?: string;
  page_index: number;
  total_pages: number;
  last_read_at: string;
}

export interface ReaderSettings {
  mode: ReaderMode;
  theme: ReaderTheme;
  width: ReaderWidth;
  dataSaver: boolean;
  preferredLang: string; // 'en', 'hi', 'es', etc.
}

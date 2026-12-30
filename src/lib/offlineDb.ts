import { buildPageUrl, getChapterPages } from './mangadex';
import { ChapterItem } from '../types/manga';

const DB_NAME = 'rain_manga_offline_v1';
const DB_VERSION = 1;
const STORE_META = 'chapters_meta';
const STORE_PAGES = 'chapters_pages';

export interface OfflineChapterMeta {
  chapter_id: string;
  manga_id: string;
  manga_title: string;
  cover_url?: string;
  chapter_number?: string;
  chapter_title?: string;
  page_count: number;
  size_bytes: number;
  saved_at: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'chapter_id' });
      }
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        db.createObjectStore(STORE_PAGES, { keyPath: 'chapter_id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function fetchBlob(url: string): Promise<Blob> {
  const target =
    import.meta.env.DEV && (url.includes('mangadex.org') || url.includes('mangadex.network'))
      ? `/api/md-proxy?url=${encodeURIComponent(url)}`
      : url;
  const res = await fetch(target);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.blob();
}

export async function saveChapterOffline(
  manga: { id: string; title: string; coverUrl?: string },
  chapter: ChapterItem | { id: string; chapter?: string; title?: string },
  dataSaver: boolean,
  onProgress?: (done: number, total: number) => void
): Promise<OfflineChapterMeta> {
  const pages = await getChapterPages(chapter.id);
  const files = dataSaver ? pages.dataSaver : pages.data;
  if (!files.length) throw new Error('No pages available to save offline');

  const blobs: Blob[] = [];
  let totalBytes = 0;
  for (let i = 0; i < files.length; i++) {
    onProgress?.(i, files.length);
    const url = buildPageUrl(pages, files[i], dataSaver);
    const blob = await fetchBlob(url);
    totalBytes += blob.size;
    blobs.push(blob);
  }
  onProgress?.(files.length, files.length);

  const meta: OfflineChapterMeta = {
    chapter_id: chapter.id,
    manga_id: manga.id,
    manga_title: manga.title,
    cover_url: manga.coverUrl,
    chapter_number: chapter.chapter,
    chapter_title: 'title' in chapter ? chapter.title : undefined,
    page_count: blobs.length,
    size_bytes: totalBytes,
    saved_at: new Date().toISOString(),
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_PAGES], 'readwrite');
    tx.objectStore(STORE_META).put(meta);
    tx.objectStore(STORE_PAGES).put({ chapter_id: chapter.id, blobs });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return meta;
}

export async function listOfflineChapters(): Promise<OfflineChapterMeta[]> {
  try {
    const db = await openDb();
    const list = await new Promise<OfflineChapterMeta[]>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => resolve((req.result || []) as OfflineChapterMeta[]);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list.sort((a, b) => b.saved_at.localeCompare(a.saved_at));
  } catch {
    return [];
  }
}

export async function getOfflineChapterBlobs(chapterId: string): Promise<Blob[] | null> {
  try {
    const db = await openDb();
    const rec = await new Promise<{ blobs?: Blob[] } | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_PAGES, 'readonly');
      const req = tx.objectStore(STORE_PAGES).get(chapterId);
      req.onsuccess = () => resolve(req.result as { blobs?: Blob[] } | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rec?.blobs?.length ? rec.blobs : null;
  } catch {
    return null;
  }
}

export async function removeOfflineChapter(chapterId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_PAGES], 'readwrite');
    tx.objectStore(STORE_META).delete(chapterId);
    tx.objectStore(STORE_PAGES).delete(chapterId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function isChapterOffline(chapterId: string): Promise<boolean> {
  const blobs = await getOfflineChapterBlobs(chapterId);
  return Boolean(blobs && blobs.length > 0);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

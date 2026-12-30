import JSZip from 'jszip';
import { buildPageUrl, getChapterPages } from './mangadex';
import { ChapterItem } from '../types/manga';

function safeName(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'manga';
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function fetchImageBlob(url: string): Promise<Blob> {
  // Use local dev proxy for MangaDex CDN hosts to avoid Chrome Sec-Fetch 403 & CORS on fetch()
  const candidates: string[] = [];
  if (import.meta.env.DEV && (url.includes('mangadex.org') || url.includes('mangadex.network'))) {
    candidates.push(`/api/md-proxy?url=${encodeURIComponent(url)}`);
  }
  candidates.push(url);

  let lastErr: unknown = null;
  for (const target of candidates) {
    try {
      const res = await fetch(target);
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      return await res.blob();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to fetch page image');
}

export interface DownloadProgress {
  label: string;
  done: number;
  total: number;
}

export async function downloadChapterCbz(
  mangaTitle: string,
  chapter: ChapterItem | { id: string; chapter?: string },
  dataSaver: boolean,
  onProgress?: (p: DownloadProgress) => void
): Promise<void> {
  const pages = await getChapterPages(chapter.id);
  const files = dataSaver ? pages.dataSaver : pages.data;
  if (!files.length) throw new Error('No pages found for this chapter');

  const zip = new JSZip();
  for (let i = 0; i < files.length; i++) {
    onProgress?.({
      label: `Ch. ${chapter.chapter || '?'} · Page ${i + 1}/${files.length}`,
      done: i,
      total: files.length,
    });
    const imgUrl = buildPageUrl(pages, files[i], dataSaver);
    const blob = await fetchImageBlob(imgUrl);
    const ext = files[i].split('.').pop() || 'jpg';
    zip.file(`${String(i + 1).padStart(3, '0')}.${ext}`, blob);
  }

  onProgress?.({ label: 'Creating CBZ file...', done: files.length, total: files.length });
  const out = await zip.generateAsync({ type: 'blob' });
  triggerDownload(out, `${safeName(mangaTitle)}_Ch_${chapter.chapter || '1'}.cbz`);
}

export async function downloadChaptersBundleZip(
  mangaTitle: string,
  chapters: ChapterItem[],
  dataSaver: boolean,
  onProgress?: (p: DownloadProgress) => void
): Promise<void> {
  if (!chapters.length) throw new Error('No chapters to download');
  const sorted = [...chapters].sort(
    (a, b) => (parseFloat(a.chapter || '0') || 0) - (parseFloat(b.chapter || '0') || 0)
  );

  const zip = new JSZip();
  for (let c = 0; c < sorted.length; c++) {
    const ch = sorted[c];
    const folderName = `Ch_${String(ch.chapter || c + 1).padStart(4, '0')}`;
    const folder = zip.folder(folderName);
    if (!folder) continue;

    try {
      const pages = await getChapterPages(ch.id);
      const files = dataSaver ? pages.dataSaver : pages.data;
      for (let i = 0; i < files.length; i++) {
        onProgress?.({
          label: `Ch. ${c + 1}/${sorted.length} (#${ch.chapter || '?'}) · p.${i + 1}/${files.length}`,
          done: c,
          total: sorted.length,
        });
        const imgUrl = buildPageUrl(pages, files[i], dataSaver);
        const blob = await fetchImageBlob(imgUrl);
        const ext = files[i].split('.').pop() || 'jpg';
        folder.file(`${String(i + 1).padStart(3, '0')}.${ext}`, blob);
      }
    } catch {
      // Skip a broken chapter so the rest of the bundle completes cleanly
    }
  }

  onProgress?.({ label: 'Bundling ZIP...', done: sorted.length, total: sorted.length });
  const out = await zip.generateAsync({ type: 'blob' });
  triggerDownload(out, `${safeName(mangaTitle)}_${sorted.length}_chapters.zip`);
}

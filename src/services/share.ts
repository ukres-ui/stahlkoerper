/** Saving and sharing files. On iPhone the share sheet is the reliable way to save a file. */

export type ShareResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

export function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function shareFiles(files: File[], title?: string): Promise<ShareResult> {
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // For example when preparing the file took longer than the tap counts for.
      return 'failed';
    }
  }
  files.forEach(download);
  return 'downloaded';
}

export const textFile = (name: string, content: string, type: string) => new File([content], name, { type });

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

/** Asks the browser not to evict the data. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function storageInfo(): Promise<{ usedMb: number; persisted: boolean }> {
  try {
    const estimate = await navigator.storage.estimate();
    return { usedMb: (estimate.usage ?? 0) / 1_048_576, persisted: (await navigator.storage.persisted?.()) ?? false };
  } catch {
    return { usedMb: 0, persisted: false };
  }
}

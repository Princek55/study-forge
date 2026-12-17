import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Exports a CSV file on Android (via Cache/Documents + native Share sheet)
 * or triggers a browser download fallback when running in a standard WebView/browser.
 */
export async function exportCsvMobile(
  fileName: string,
  csvContent: string
): Promise<{ saved: boolean; filePath?: string }> {
  if (Capacitor.isNativePlatform()) {
    // Write to Cache for safe FileProvider sharing across all Android API levels
    const written = await Filesystem.writeFile({
      path: fileName,
      data: csvContent,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });

    // Also attempt writing to app-scoped Documents folder on Android 11+
    let docUri = written.uri;
    try {
      const docWrite = await Filesystem.writeFile({
        path: `STUDYFORGE/${fileName}`,
        data: csvContent,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      docUri = docWrite.uri;
    } catch {
      // Cache URI remains valid for Share sheet
    }

    try {
      await Share.share({
        title: fileName,
        text: 'STUDYFORGE CSV Export',
        url: written.uri,
        dialogTitle: 'Save or Share CSV Export',
      });
    } catch {
      // User dismissed share sheet; file is still saved
    }

    return { saved: true, filePath: docUri };
  }

  // Web browser fallback
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { saved: true, filePath: fileName };
}

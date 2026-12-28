import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { getAllDataForExport, importData } from '../db/Database';
import { readBackup } from './backupFile';

const isWeb = Platform.OS === 'web';

/** Hands the library over as one JSON file: the share sheet on a phone, a download on web and desktop. Returns the number of songs. */
export async function exportLibrary(): Promise<number> {
  const data = await getAllDataForExport();
  const json = JSON.stringify(data, null, 2);
  if (isWeb) {
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `songbook-${day}.json`;
    link.click();
    // The desktop app asks where to save first, so the data has to stay available for a while.
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    return data.songs.length;
  }
  const path = FileSystem.documentDirectory + 'lyrics-library-export.json';
  await FileSystem.writeAsStringAsync(path, json, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(path, { mimeType: 'application/json' });
  }
  return data.songs.length;
}

/** Adds the songs of a chosen export file. Returns null when no file was chosen. */
export async function importLibrary(): Promise<{ imported: number; skipped: number } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // A phone may not know a .json file sent from a computer as JSON, so it offers plain files too.
    type: isWeb ? ['application/json', '.json'] : ['application/json', 'text/plain', 'application/octet-stream'],
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled || !result.assets || result.assets.length === 0) return null;
  const { uri, file } = result.assets[0];
  const raw = isWeb && file ? await file.text() : await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
  return importData(readBackup(raw));
}

import AsyncStorage from '@react-native-async-storage/async-storage';

// How each song was last read: its text size and whether chords were on, by its id on this device. Like the opened
// times it stays off the song itself, so it does not sync: a size that suits the phone need not suit the desktop.
const KEY = 'songbook.songView';

export type SongView = { fontSize?: number; chordsOn?: boolean };

let cache: Record<string, SongView> | null = null;

async function load(): Promise<Record<string, SongView>> {
  if (!cache) {
    let saved: Record<string, SongView> = {};
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) saved = JSON.parse(raw);
    } catch {
      // Unreadable: songs open with the defaults from Settings.
    }
    cache = cache ?? saved;
  }
  return cache;
}

/** What was chosen for this song. Anything never changed is missing, and follows Settings. */
export async function getSongView(songId: number): Promise<SongView> {
  return (await load())[String(songId)] ?? {};
}

/** Remembers a choice for this song. */
export async function saveSongView(songId: number, change: SongView): Promise<void> {
  try {
    const map = await load();
    map[String(songId)] = { ...map[String(songId)], ...change };
    await AsyncStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // Not worth bothering anyone: the song just opens with the defaults next time.
  }
}

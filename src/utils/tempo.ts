import AsyncStorage from '@react-native-async-storage/async-storage';

export const MIN_TEMPO = 30;
export const MAX_TEMPO = 300;

/** A song's tempo as a number, or null when it has none that can be played. */
export function tempoOf(tempo?: string | null): number | null {
  const n = Number(tempo);
  return tempo && n >= MIN_TEMPO && n <= MAX_TEMPO ? n : null;
}

export const TEMPO_ERROR = `Tempo is in beats per minute, from ${MIN_TEMPO} to ${MAX_TEMPO}.`;

/** Whether what was typed can be saved: empty, or a tempo in range. */
export function tempoIsValid(typed: string): boolean {
  return !typed.trim() || tempoOf(typed.trim()) != null;
}

// The metronome opens with the tempo and bar length it was left at.
const KEY = 'songbook.metronome';

export async function getMetronome(): Promise<{ bpm?: number; beats?: number }> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveMetronome(bpm: number, beats: number): void {
  AsyncStorage.setItem(KEY, JSON.stringify({ bpm, beats })).catch(() => {});
}

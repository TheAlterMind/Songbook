import type { Collection, Song } from '../db/Database';
import { readOwnShapes } from './ownShapes';
import { MAX_CAPO, MAX_TRANSPOSE, stepsOf } from './transpose';

export type Backup = { songs: Song[]; collections: Collection[]; links: { collection_id: number; song_id: number }[] };

const text = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/**
 * Reads the text of an export file. Everything is checked before anything is saved, so a wrong or damaged file
 * changes nothing in the library. Throws with a message meant for the user.
 */
export function readBackup(raw: string): Backup {
  let data: any;
  try {
    data = JSON.parse(raw.replace(/^\ufeff/, ''));
  } catch {
    throw new Error('This file is not a Songbook export, or it is damaged. Nothing was changed.');
  }
  if (!data || !Array.isArray(data.songs)) throw new Error('This file is not a Songbook export. Nothing was changed.');

  const songs: Song[] = list(data.songs)
    .filter((s) => s.deletedAt == null && Array.isArray(s.lines))
    .map((s) => ({
      id: typeof s.id === 'number' ? s.id : undefined,
      title: text(s.title).trim() || 'Untitled',
      artist: text(s.artist).trim() || 'Unknown Artist',
      album: text(s.album),
      genre: text(s.genre),
      mood: text(s.mood),
      language: text(s.language),
      year: text(s.year),
      key: text(s.key),
      tempo: text(s.tempo),
      transpose: s.transpose == null ? undefined : stepsOf(s.transpose, -MAX_TRANSPOSE, MAX_TRANSPOSE),
      capo: s.capo == null ? undefined : stepsOf(s.capo, 0, MAX_CAPO),
      shapes: readOwnShapes(s.shapes),
      favorite: !!s.favorite,
      cover: typeof s.cover === 'string' ? s.cover : null,
      lines: list(s.lines).map((l) => ({ text: text(l.text), chord: text(l.chord) })),
    }));
  if (data.songs.length > 0 && songs.length === 0) throw new Error('No songs could be read from this file. Nothing was changed.');

  return {
    songs,
    collections: list(data.collections).filter((c) => c.deletedAt == null && text(c.name).trim()),
    links: list(data.links),
  };
}

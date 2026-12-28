import type { SongLine } from '../db/Database';
import type { OwnShapes } from '../utils/ownShapes';

/** One song as stored in a sync snapshot. Identified by uid, never by the local numeric id. */
export interface SyncSong {
  uid: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  mood: string;
  language: string;
  year: string;
  key: string;
  /** Missing when the song was last written by a version from before tempos. */
  tempo?: string | null;
  /** Missing when never set, or when last written by a version from before these. */
  transpose?: number | null;
  capo?: number | null;
  shapes?: OwnShapes | null;
  favorite: boolean;
  cover: string | null;
  lines: SongLine[];
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface SyncCollection {
  uid: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

/** Whether a song is in a collection. A removed link is kept (deleted: true) so the removal syncs. */
export interface SyncLink {
  collectionUid: string;
  songUid: string;
  updatedAt: number;
  deleted: boolean;
  /** Place in the collection, counting from 0. Absent in snapshots made before collections were ordered. */
  position?: number | null;
}

export interface Snapshot {
  version: 2;
  exportedAt: number;
  songs: SyncSong[];
  collections: SyncCollection[];
  links: SyncLink[];
}

/** Deleted records are kept this long so other devices can learn of the deletion, then dropped. */
export const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The record with the newer edit wins. On a tie a deletion wins over an edit, and otherwise the
 * first one (the local copy) stays, so the result does not depend on which device syncs first.
 */
function newest<T extends { updatedAt: number }>(a: T, b: T, isDeleted: (x: T) => boolean): T {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  if (isDeleted(a) !== isDeleted(b)) return isDeleted(a) ? a : b;
  return a;
}

function mergeById<T extends { updatedAt: number }>(
  local: T[],
  remote: T[],
  keyOf: (x: T) => string,
  isDeleted: (x: T) => boolean,
  pick: (a: T, b: T) => T = (a, b) => newest(a, b, isDeleted)
): T[] {
  const byKey = new Map<string, T>();
  for (const item of local) byKey.set(keyOf(item), item);
  for (const item of remote) {
    const have = byKey.get(keyOf(item));
    byKey.set(keyOf(item), have ? pick(have, item) : item);
  }
  return [...byKey.values()];
}

const songDeleted = (s: SyncSong) => s.deletedAt != null;

/** The newer song. An older version drops the fields it does not know, so what it does not mention is kept from the other copy. */
function newestSong(a: SyncSong, b: SyncSong): SyncSong {
  const won = newest(a, b, songDeleted);
  const other = won === a ? b : a;
  const kept: Partial<SyncSong> = {};
  if (won.tempo == null && other.tempo != null) kept.tempo = other.tempo;
  if (won.transpose == null && other.transpose != null) kept.transpose = other.transpose;
  if (won.capo == null && other.capo != null) kept.capo = other.capo;
  if (won.shapes == null && other.shapes != null) kept.shapes = other.shapes;
  return Object.keys(kept).length ? { ...won, ...kept } : won;
}

/** Merges two snapshots song by song. Pure: it reads nothing and writes nothing. */
export function mergeSnapshots(local: Snapshot, remote: Snapshot | null, now: number): Snapshot {
  const empty: Snapshot = { version: 2, exportedAt: 0, songs: [], collections: [], links: [] };
  const other = remote ?? empty;
  const expired = (deletedAt: number | null) => deletedAt != null && now - deletedAt > TOMBSTONE_TTL_MS;

  const songs = mergeById(local.songs, other.songs, (s) => s.uid, songDeleted, newestSong).filter(
    (s) => !expired(s.deletedAt)
  );
  const collections = mergeById(local.collections, other.collections, (c) => c.uid, (c) => c.deletedAt != null).filter(
    (c) => !expired(c.deletedAt)
  );

  const songUids = new Set(songs.map((s) => s.uid));
  const collectionUids = new Set(collections.map((c) => c.uid));
  const links = mergeById(
    local.links,
    other.links,
    (l) => `${l.collectionUid}|${l.songUid}`,
    (l) => l.deleted
  ).filter((l) => songUids.has(l.songUid) && collectionUids.has(l.collectionUid) && !(l.deleted && now - l.updatedAt > TOMBSTONE_TTL_MS));

  return { version: 2, exportedAt: now, songs, collections, links };
}

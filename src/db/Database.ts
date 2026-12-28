import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { markLocalEdit } from '../utils/localEdits';
import { OwnShapes, readOwnShapes } from '../utils/ownShapes';

export interface SongLine {
  text: string;
  chord?: string;
}

export interface Song {
  id?: number;
  title: string;
  artist: string;
  album?: string;
  genre?: string;
  mood?: string;
  language?: string;
  year?: string;
  key?: string;
  /** Beats per minute, as typed. '' when there is none; missing when a version from before tempos saved the song. */
  tempo?: string;
  /** Semitones the chords are moved by on screen; the lyrics keep them as written. Missing when never set. */
  transpose?: number;
  /** The fret the capo is on. Missing when never set. */
  capo?: number;
  /** Chord shapes the player added to this song. Missing when never set; empty once the last one is deleted. */
  shapes?: OwnShapes;
  favorite?: boolean;
  /** Album cover URL. null: not looked up yet. '': looked up, none found. */
  cover?: string | null;
  lines: SongLine[];
  createdAt?: number;
  /** When it was last opened on this device (ms). Filled in by the Library for sorting; never saved with the song. */
  openedAt?: number;
  /** Stable id shared across devices (the numeric id is local to one database). */
  uid?: string;
  /** Last edit time (ms). Sync keeps the newest edit of each song. */
  updatedAt?: number;
  /** Set when deleted; the row is kept so the deletion can sync. */
  deletedAt?: number | null;
}

export interface Collection {
  id?: number;
  name: string;
  createdAt?: number;
  uid?: string;
  updatedAt?: number;
  deletedAt?: number | null;
}

/** A random id that is unique enough to tell records apart across devices. */
export function newUid(): string {
  const hex = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return `${Date.now().toString(16)}-${hex()}-${hex()}`;
}

let db: SQLite.SQLiteDatabase | null = null;
let opening: Promise<SQLite.SQLiteDatabase> | null = null;

const DB_NAME = 'lyrics_library_v2.db';

/** Thrown when this tab can't have the library because another tab or window is holding it. */
export class DatabaseBusyError extends Error {
  constructor(reload = false) {
    super(
      reload
        ? 'Songbook is open in another tab or window. Close it there, then reload this page.'
        : 'Songbook is open in another tab or window, which is holding your library. Close it there, then try again.'
    );
    this.name = 'DatabaseBusyError';
  }
}

// On web the database is one browser file (OPFS) that only one tab may hold open. expo-sqlite only lets go
// of it when the tab closes or reloads (closeAsync does not), and a tab whose open attempt is refused is left
// unable to open it until it reloads. So a Web Lock guards the file: a tab holds the lock for as long as it
// has the database, and another tab only tries to open once the lock is free, i.e. the first tab is gone.
const LOCK = 'songbook-database';
const WAIT_FOR_LOCK_MS = 5000;
const isWeb = Platform.OS === 'web' && typeof navigator !== 'undefined';
const isLockError = (e: any) =>
  isWeb && /NoModificationAllowedError|Access Handles cannot be created|Invalid VFS state/i.test(String(e?.name) + String(e?.message));

let releaseLock: (() => void) | null = null;

/** Waits (up to a few seconds) until no other tab holds the database. */
async function acquireLock(): Promise<void> {
  const locks = isWeb ? (navigator as any).locks : null;
  if (!locks || releaseLock) return;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), WAIT_FOR_LOCK_MS);
  try {
    await new Promise<void>((granted, failed) => {
      locks
        .request(LOCK, { signal: timeout.signal }, () => new Promise<void>((release) => {
          releaseLock = release;
          granted();
        }))
        .catch(failed);
    });
  } catch {
    throw new DatabaseBusyError();
  } finally {
    clearTimeout(timer);
  }
}

function freeLock() {
  releaseLock?.();
  releaseLock = null;
}

export async function getDb() {
  if (db) return db;
  // One open at a time: two parallel opens would fight over the same file.
  if (!opening) {
    opening = (async () => {
      await acquireLock();
      try {
        const opened = await SQLite.openDatabaseAsync(DB_NAME);
        await initSchema(opened);
        db = opened;
        return opened;
      } catch (e) {
        freeLock();
        // Held by a tab outside the lock (an older version of the app): only a reload recovers.
        if (isLockError(e)) throw new DatabaseBusyError(true);
        throw e;
      }
    })().finally(() => {
      opening = null;
    });
  }
  return opening;
}

async function initSchema(db: SQLite.SQLiteDatabase) {
  {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS songs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT,
        genre TEXT,
        mood TEXT,
        language TEXT,
        year TEXT,
        key TEXT,
        favorite INTEGER NOT NULL DEFAULT 0,
        linesJson TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        cover TEXT,
        uid TEXT,
        updatedAt INTEGER,
        deletedAt INTEGER,
        tempo TEXT,
        transpose INTEGER,
        capo INTEGER,
        shapes TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_songs_title ON songs(title);
      CREATE INDEX IF NOT EXISTS idx_songs_artist ON songs(artist);

      CREATE TABLE IF NOT EXISTS collections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        createdAt INTEGER NOT NULL,
        uid TEXT,
        updatedAt INTEGER,
        deletedAt INTEGER
      );

      CREATE TABLE IF NOT EXISTS collection_songs (
        collection_id INTEGER NOT NULL,
        song_id INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL DEFAULT 0,
        deleted INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (collection_id, song_id)
      );
    `);
    const columnsOf = async (table: string) =>
      (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name);

    // Libraries made before covers existed get the column added.
    const songCols = await columnsOf('songs');
    if (!songCols.includes('cover')) await db.execAsync('ALTER TABLE songs ADD COLUMN cover TEXT');

    // Tempo came later. Songs from before stay NULL, which sync reads as "not known here".
    if (!songCols.includes('tempo')) await db.execAsync('ALTER TABLE songs ADD COLUMN tempo TEXT');
    for (const col of ['transpose', 'capo']) {
      if (!songCols.includes(col)) await db.execAsync(`ALTER TABLE songs ADD COLUMN ${col} INTEGER`);
    }

    if (!songCols.includes('shapes')) await db.execAsync('ALTER TABLE songs ADD COLUMN shapes TEXT');

    // Libraries made before sync get stable ids, edit times and delete markers.
    const collectionCols = await columnsOf('collections');
    const linkCols = await columnsOf('collection_songs');
    if (!songCols.includes('uid') || !collectionCols.includes('uid') || !linkCols.includes('deleted')) {
      // Keep a copy of the old data inside the database in case the migration goes wrong.
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS premigration_songs AS SELECT * FROM songs;
        CREATE TABLE IF NOT EXISTS premigration_collections AS SELECT * FROM collections;
        CREATE TABLE IF NOT EXISTS premigration_collection_songs AS SELECT * FROM collection_songs;
      `);
      for (const col of ['uid TEXT', 'updatedAt INTEGER', 'deletedAt INTEGER']) {
        if (!songCols.includes(col.split(' ')[0])) await db.execAsync(`ALTER TABLE songs ADD COLUMN ${col}`);
        if (!collectionCols.includes(col.split(' ')[0])) await db.execAsync(`ALTER TABLE collections ADD COLUMN ${col}`);
      }
      if (!linkCols.includes('updatedAt')) await db.execAsync('ALTER TABLE collection_songs ADD COLUMN updatedAt INTEGER NOT NULL DEFAULT 0');
      if (!linkCols.includes('deleted')) await db.execAsync('ALTER TABLE collection_songs ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0');
    }
    // Collections are ordered: every link has a place in its collection. Older libraries get the column, and
    // their existing links are numbered in the order they were added.
    if (!(await columnsOf('collection_songs')).includes('position')) {
      await db.execAsync('ALTER TABLE collection_songs ADD COLUMN position INTEGER');
    }
    const unnumbered = await db.getAllAsync<{ collection_id: number }>(
      'SELECT DISTINCT collection_id FROM collection_songs WHERE position IS NULL'
    );
    for (const { collection_id } of unnumbered) {
      const links = await db.getAllAsync<{ song_id: number }>(
        'SELECT song_id FROM collection_songs WHERE collection_id=? ORDER BY position IS NULL, position, updatedAt, song_id',
        collection_id
      );
      for (let i = 0; i < links.length; i++) {
        await db.runAsync('UPDATE collection_songs SET position=? WHERE collection_id=? AND song_id=?', i, collection_id, links[i].song_id);
      }
    }
    for (const table of ['songs', 'collections']) {
      const missing = await db.getAllAsync<{ id: number }>(`SELECT id FROM ${table} WHERE uid IS NULL`);
      for (const row of missing) await db.runAsync(`UPDATE ${table} SET uid=? WHERE id=?`, newUid(), row.id);
      await db.execAsync(`UPDATE ${table} SET updatedAt=createdAt WHERE updatedAt IS NULL`);
      await db.execAsync(`CREATE UNIQUE INDEX IF NOT EXISTS idx_${table}_uid ON ${table}(uid)`);
    }
  }
}

function rowToSong(row: any): Song {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album ?? '',
    genre: row.genre ?? '',
    mood: row.mood ?? '',
    language: row.language ?? '',
    year: row.year ?? '',
    key: row.key ?? '',
    tempo: row.tempo ?? undefined,
    transpose: row.transpose ?? undefined,
    capo: row.capo ?? undefined,
    shapes: readOwnShapes(row.shapes),
    favorite: !!row.favorite,
    cover: row.cover ?? null,
    lines: JSON.parse(row.linesJson || '[]'),
    createdAt: row.createdAt,
    uid: row.uid,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt ?? null,
  };
}

export async function addSong(song: Song): Promise<number> {
  const database = await getDb();
  const now = Date.now();
  const result = await database.runAsync(
    `INSERT INTO songs (title, artist, album, genre, mood, language, year, key, favorite, linesJson, createdAt, cover, uid, updatedAt, tempo, transpose, capo, shapes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    song.title,
    song.artist,
    song.album ?? '',
    song.genre ?? '',
    song.mood ?? '',
    song.language ?? '',
    song.year ?? '',
    song.key ?? '',
    song.favorite ? 1 : 0,
    JSON.stringify(song.lines || []),
    now,
    song.cover ?? null,
    newUid(),
    now,
    song.tempo ?? '',
    song.transpose ?? null,
    song.capo ?? null,
    song.shapes ? JSON.stringify(song.shapes) : null
  );
  markLocalEdit();
  return result.lastInsertRowId as number;
}

export async function updateSong(song: Song): Promise<void> {
  const database = await getDb();
  // A different title or artist may be a different recording: look its cover up again.
  const before = await database.getFirstAsync<any>('SELECT title, artist, album FROM songs WHERE id=?', song.id as number);
  const changed = !!before && (before.title !== song.title || before.artist !== song.artist || (before.album ?? '') !== (song.album ?? ''));
  if (changed) await database.runAsync('UPDATE songs SET cover=NULL WHERE id=?', song.id as number);
  await database.runAsync(
    `UPDATE songs SET title=?, artist=?, album=?, genre=?, mood=?, language=?, year=?, key=?, favorite=?, linesJson=?, tempo=COALESCE(?, tempo), updatedAt=? WHERE id=?`,
    song.title,
    song.artist,
    song.album ?? '',
    song.genre ?? '',
    song.mood ?? '',
    song.language ?? '',
    song.year ?? '',
    song.key ?? '',
    song.favorite ? 1 : 0,
    JSON.stringify(song.lines || []),
    song.tempo ?? null,
    Date.now(),
    song.id as number
  );
  markLocalEdit();
}

/** Sets the cover: a URL, '' for none, or null to have it looked up again. */
export async function setSongCover(id: number, cover: string | null): Promise<void> {
  const database = await getDb();
  await database.runAsync('UPDATE songs SET cover=?, updatedAt=? WHERE id=?', cover, Date.now(), id);
  markLocalEdit();
}

export async function setFavorite(id: number, favorite: boolean): Promise<void> {
  const database = await getDb();
  await database.runAsync('UPDATE songs SET favorite=?, updatedAt=? WHERE id=?', favorite ? 1 : 0, Date.now(), id);
  markLocalEdit();
}

/** Saves how far the song's chords are moved and where its capo is. */
export async function setTransposeAndCapo(id: number, transpose: number, capo: number): Promise<void> {
  const database = await getDb();
  await database.runAsync('UPDATE songs SET transpose=?, capo=?, updatedAt=? WHERE id=?', transpose, capo, Date.now(), id);
  markLocalEdit();
}

/** Saves the chord shapes the player added to a song. */
export async function setShapes(id: number, shapes: OwnShapes): Promise<void> {
  const database = await getDb();
  await database.runAsync('UPDATE songs SET shapes=?, updatedAt=? WHERE id=?', JSON.stringify(shapes), Date.now(), id);
  markLocalEdit();
}

/** Marks the song deleted. The row stays so the deletion can sync; its collection links stay too, hidden. */
export async function deleteSong(id: number): Promise<void> {
  const database = await getDb();
  const now = Date.now();
  await database.runAsync('UPDATE songs SET deletedAt=?, updatedAt=? WHERE id=?', now, now, id);
  markLocalEdit();
}

/** Brings a deleted song back (used by Undo). Its collections come back with it. */
export async function restoreSong(song: Song, collectionIds: number[]): Promise<void> {
  const database = await getDb();
  const now = Date.now();
  const done = await database.runAsync('UPDATE songs SET deletedAt=NULL, updatedAt=? WHERE id=?', now, song.id as number);
  if (done.changes > 0) {
    for (const cid of collectionIds) await setSongInCollection(cid, song.id as number, true);
    markLocalEdit();
    return;
  }
  // The row is gone (should not happen): put it back under its old id.
  await database.runAsync(
    `INSERT OR REPLACE INTO songs (id, title, artist, album, genre, mood, language, year, key, favorite, linesJson, createdAt, cover, uid, updatedAt, tempo, transpose, capo, shapes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    song.id as number,
    song.title,
    song.artist,
    song.album ?? '',
    song.genre ?? '',
    song.mood ?? '',
    song.language ?? '',
    song.year ?? '',
    song.key ?? '',
    song.favorite ? 1 : 0,
    JSON.stringify(song.lines || []),
    song.createdAt ?? now,
    song.cover ?? null,
    song.uid ?? newUid(),
    now,
    song.tempo ?? null,
    song.transpose ?? null,
    song.capo ?? null,
    song.shapes ? JSON.stringify(song.shapes) : null
  );
  for (const cid of collectionIds) await setSongInCollection(cid, song.id as number, true);
  markLocalEdit();
}

export async function getAllSongs(): Promise<Song[]> {
  const database = await getDb();
  const rows = await database.getAllAsync<any>('SELECT * FROM songs WHERE deletedAt IS NULL');
  return rows.map(rowToSong);
}

export async function getSong(id: number): Promise<Song | null> {
  const database = await getDb();
  const row = await database.getFirstAsync<any>('SELECT * FROM songs WHERE id=? AND deletedAt IS NULL', id);
  return row ? rowToSong(row) : null;
}

export async function duplicateSong(id: number): Promise<number | null> {
  const song = await getSong(id);
  if (!song) return null;
  return addSong({
    title: `${song.title} (Copy)`,
    artist: song.artist,
    album: song.album,
    genre: song.genre,
    mood: song.mood,
    language: song.language,
    year: song.year,
    key: song.key,
    tempo: song.tempo,
    transpose: song.transpose,
    capo: song.capo,
    shapes: song.shapes,
    favorite: false,
    cover: song.cover,
    lines: song.lines,
  });
}


// ---- Collections ----

export async function addCollection(name: string): Promise<number> {
  const database = await getDb();
  const now = Date.now();
  const result = await database.runAsync(
    'INSERT INTO collections (name, createdAt, uid, updatedAt) VALUES (?, ?, ?, ?)',
    name,
    now,
    newUid(),
    now
  );
  markLocalEdit();
  return result.lastInsertRowId as number;
}

/** Marks the collection deleted. Its links stay, hidden, so the deletion can sync. */
export async function deleteCollection(id: number): Promise<void> {
  const database = await getDb();
  const now = Date.now();
  await database.runAsync('UPDATE collections SET deletedAt=?, updatedAt=? WHERE id=?', now, now, id);
  markLocalEdit();
}

/** Brings a deleted collection back (used by Undo). Its links were kept, so its songs come back with it. */
export async function restoreCollection(id: number): Promise<void> {
  const database = await getDb();
  await database.runAsync('UPDATE collections SET deletedAt=NULL, updatedAt=? WHERE id=?', Date.now(), id);
  markLocalEdit();
}

export async function renameCollection(id: number, name: string): Promise<void> {
  const database = await getDb();
  await database.runAsync('UPDATE collections SET name=?, updatedAt=? WHERE id=?', name, Date.now(), id);
  markLocalEdit();
}

export async function getAllCollections(): Promise<Collection[]> {
  const database = await getDb();
  return database.getAllAsync<Collection>('SELECT * FROM collections WHERE deletedAt IS NULL ORDER BY createdAt DESC');
}

export async function getCollectionSongIds(collectionId: number): Promise<number[]> {
  const database = await getDb();
  const rows = await database.getAllAsync<{ song_id: number }>(
    `SELECT l.song_id FROM collection_songs l JOIN songs s ON s.id = l.song_id
     WHERE l.collection_id=? AND l.deleted=0 AND s.deletedAt IS NULL
     ORDER BY l.position IS NULL, l.position, l.updatedAt, l.song_id`,
    collectionId
  );
  return rows.map((r) => r.song_id);
}

/** Saves a new order for a collection: songIds lists its songs from first to last. Only links that moved are touched. */
export async function setCollectionOrder(collectionId: number, songIds: number[]): Promise<void> {
  const database = await getDb();
  const now = Date.now();
  await database.withTransactionAsync(async () => {
    for (let i = 0; i < songIds.length; i++) {
      await database.runAsync(
        'UPDATE collection_songs SET position=?, updatedAt=? WHERE collection_id=? AND song_id=? AND position IS NOT ?',
        i,
        now,
        collectionId,
        songIds[i],
        i
      );
    }
  });
  markLocalEdit();
}

export async function getSongCollectionIds(songId: number): Promise<number[]> {
  const database = await getDb();
  const rows = await database.getAllAsync<{ collection_id: number }>(
    `SELECT l.collection_id FROM collection_songs l JOIN collections c ON c.id = l.collection_id
     WHERE l.song_id=? AND l.deleted=0 AND c.deletedAt IS NULL`,
    songId
  );
  return rows.map((r) => r.collection_id);
}

export async function setSongInCollection(collectionId: number, songId: number, inCollection: boolean): Promise<void> {
  const database = await getDb();
  await database.runAsync(
    // A song added (or added back) goes to the end of the collection.
    `INSERT INTO collection_songs (collection_id, song_id, updatedAt, deleted, position)
     VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM collection_songs WHERE collection_id=?))
     ON CONFLICT(collection_id, song_id) DO UPDATE SET
       deleted=excluded.deleted,
       updatedAt=excluded.updatedAt,
       position=CASE WHEN collection_songs.deleted=1 AND excluded.deleted=0 THEN excluded.position ELSE collection_songs.position END`,
    collectionId,
    songId,
    Date.now(),
    inCollection ? 0 : 1,
    collectionId
  );
  markLocalEdit();
}

export async function getSongsByIds(ids: number[]): Promise<Song[]> {
  if (ids.length === 0) return [];
  const database = await getDb();
  const placeholders = ids.map(() => '?').join(',');
  const rows = await database.getAllAsync<any>(`SELECT * FROM songs WHERE deletedAt IS NULL AND id IN (${placeholders})`, ...ids);
  return rows.map(rowToSong);
}

// ---- Export / Import ----

export async function getAllDataForExport() {
  const songs = await getAllSongs();
  const collections = await getAllCollections();
  const database = await getDb();
  const links = await database.getAllAsync<{ collection_id: number; song_id: number }>(
    // In set order: an import adds them one by one.
    'SELECT collection_id, song_id FROM collection_songs WHERE deleted=0 ORDER BY collection_id, position'
  );
  return { songs, collections, links, exportedAt: Date.now(), version: 1 };
}

export async function importData(data: {
  songs: Song[];
  collections: Collection[];
  links: { collection_id: number; song_id: number }[];
}) {
  const existing = await getAllSongs();
  const keyOf = (s: Song) => `${s.title.trim().toLowerCase()}|${s.artist.trim().toLowerCase()}`;
  const existingIds = new Map(existing.map((s) => [keyOf(s), s.id as number]));

  const oldIdToNewId = new Map<number, number>();
  // Songs in the file that are already here, by their id in the file.
  const oldIdToExistingId = new Map<number, number>();
  let imported = 0;
  let skipped = 0;

  for (const song of data.songs || []) {
    const have = existingIds.get(keyOf(song));
    if (have != null) {
      if (song.id != null) oldIdToExistingId.set(song.id, have);
      skipped++;
      continue;
    }
    const newId = await addSong(song);
    if (song.id != null) oldIdToNewId.set(song.id, newId);
    imported++;
  }

  const existingCollections = await getAllCollections();
  const collectionNameToId = new Map<string, number>();
  existingCollections.forEach((c) => collectionNameToId.set(c.name, c.id as number));

  const newCollections = new Set<string>();
  for (const col of data.collections || []) {
    if (!collectionNameToId.has(col.name)) {
      const newId = await addCollection(col.name);
      collectionNameToId.set(col.name, newId);
      newCollections.add(col.name);
    }
  }

  for (const link of data.links || []) {
    const col = (data.collections || []).find((c) => c.id === link.collection_id);
    if (!col) continue;
    // A collection that comes back gets all its songs. One that is already here only gets the songs just added, so
    // a song taken out of it since the export stays out.
    const newSongId = oldIdToNewId.get(link.song_id) ?? (newCollections.has(col.name) ? oldIdToExistingId.get(link.song_id) : undefined);
    if (newSongId == null) continue;
    const newCollectionId = collectionNameToId.get(col.name);
    if (newCollectionId == null) continue;
    await setSongInCollection(newCollectionId, newSongId, true);
  }

  return { imported, skipped };
}

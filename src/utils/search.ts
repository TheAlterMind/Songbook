import type { Song } from '../db/Database';
import { inlineLine, parseInlineChords } from './chords';

// Letters that do not split into a base letter and an accent.
const SPECIAL: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i' };

/** Lower case, without accents, with plain apostrophes and single spaces: what two texts are compared by. */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øłđßæœı]/g, (c) => SPECIAL[c])
    .replace(/[\u2018\u2019\u02bc`]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ');
}

type Lyrics = { plain: string; raw: string };

// Folding every lyric on each key press would be slow, so each song's lyrics are folded once.
const cache = new WeakMap<object, Lyrics>();

function lyricsOf(song: Song): Lyrics {
  let found = cache.get(song.lines);
  if (!found) {
    const lines = song.lines.map(inlineLine);
    // Lines are joined, so a phrase that runs over a line break is found too.
    found = { plain: foldText(lines.map((l) => parseInlineChords(l).plain).join(' ')), raw: foldText(lines.join(' ')) };
    cache.set(song.lines, found);
  }
  return found;
}

/**
 * The songs whose title, artist, album or lyrics contain the query. [Chords] inside the lyrics are skipped, unless
 * the query has a bracket itself.
 */
export function searchSongs(songs: Song[], query: string): Song[] {
  const q = foldText(query.trim());
  if (!q) return songs;
  return songs.filter((s) => {
    if ([s.title, s.artist, s.album || ''].some((t) => foldText(t).includes(q))) return true;
    const lyrics = lyricsOf(s);
    return lyrics.plain.includes(q) || (q.includes('[') && lyrics.raw.includes(q));
  });
}

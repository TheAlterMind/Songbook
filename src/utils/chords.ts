import type { SongLine } from '../db/Database';

// ---------- chord sheets (Ultimate Guitar style: a chord line above each lyric line) ----------

const CHORD =
  /^\(?[A-H](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|\+|°|ø)?\d*(?:(?:maj|sus|add|b|#|\+|-)\d+)*(?:\/[A-H](?:#|b)?)?\)?$/;
// Tokens that may sit on a chord line without being chords.
const FILLER = /^(?:\||\|\||-+|x\d+|\d+x|\(x?\d+x?\)|N\.?C\.?|%|\/|\.\.\.?)$/i;

function isChordToken(t: string): boolean {
  return CHORD.test(t);
}

/** True when a line holds only chords (and bar symbols): at least one chord, nothing that reads as words. */
export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  let chords = 0;
  for (const t of tokens) {
    if (isChordToken(t)) chords++;
    else if (!FILLER.test(t)) return false;
  }
  return chords > 0;
}

/** Strips Ultimate Guitar markup: [ch]G[/ch] becomes G (keeping its column), [tab] blocks are unwrapped. */
export function stripUgMarkup(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\[\/?tab\]/g, '')
    .replace(/\[ch\]([^[]*?)\[\/ch\]/g, '$1');
}

/** Whether pasted or imported text looks like a chord sheet worth splitting. */
export function looksLikeChordSheet(text: string): boolean {
  const lines = stripUgMarkup(text).split('\n').filter((l) => l.trim());
  if (lines.length < 2) return false;
  const chordLines = lines.filter(isChordLine).length;
  return chordLines >= 2 && chordLines / lines.length >= 0.15;
}

/**
 * Splits a chord sheet into Songbook lines. A chord line followed by a lyric line becomes one line
 * with that chord row; a chord line with no lyric under it (intro, instrumental) becomes a line with
 * chords and no text. Leading spaces of chord rows are kept, so each chord stays over its word.
 */
export function parseChordSheet(text: string): SongLine[] {
  const src = stripUgMarkup(text).split('\n').map((l) => l.replace(/\s+$/, ''));
  // Drop leading and trailing blank lines.
  while (src.length && !src[0].trim()) src.shift();
  while (src.length && !src[src.length - 1].trim()) src.pop();

  const out: SongLine[] = [];
  for (let i = 0; i < src.length; i++) {
    const line = src[i];
    if (isChordLine(line)) {
      const next = src[i + 1];
      if (next !== undefined && next.trim() && !isChordLine(next) && !/^\s*\[.*\]\s*$/.test(next)) {
        out.push({ text: mergeChordRow(next, line), chord: '' });
        i++;
      } else {
        out.push({ text: mergeChordRow('', line), chord: '' });
      }
    } else {
      out.push({ text: line, chord: '' });
    }
  }
  return out;
}

// ---------- inline chords: "Rem[Am7]ember me" ----------

export type ChordPart = { chord: string; text: string };

export interface InlineChords {
  /** The line with every [chord] removed; other brackets stay. */
  plain: string;
  hasChords: boolean;
  /** Parts grouped into words (a word keeps its trailing space), so wrapping never splits a word. */
  words: ChordPart[][];
}

const INLINE_CHORD = /\[([^\[\]\s][^\[\]]*)\]/g;

// Looser than CHORD, since the brackets already say "chord": also am7, G6/9, F#m7/11, C7(b9), B♭, CΔ7.
const BRACKET_CHORD =
  /^\(?[A-Ha-h][#b♯♭]?(?:(?:maj|min|mi|ma|m|M|dim|aug|sus|add|no|omit|\+|-|°|ø|Δ|#|b|♯|♭|\/)?\d+|maj|min|m|M|dim|aug|sus|alt|\+|-|°|ø|Δ|[(),])*(?:\/[A-Ha-h][#b♯♭]?)?\)?\*?$/;
const REPEAT = /^\(?(?:x\d+|\d+x)\)?$/i;

/** Whether the text inside a [bracket] is a chord. Notes such as x2, spoken or Chorus are not. */
export function isBracketChord(inside: string): boolean {
  const tokens = inside.trim().split(/\s+|-(?=[A-H])/).filter(Boolean);
  // Bar lines and N.C. come from converted chord sheets and belong with the chords.
  return tokens.every((t) => BRACKET_CHORD.test(t) || FILLER.test(t)) && tokens.some((t) => !REPEAT.test(t));
}

/**
 * Splits a line at every [chord]. The chord belongs to the text that follows it, so it is drawn above the
 * first letter after the bracket. Other brackets, such as [Chorus] or [x2], stay in the text as they are.
 */
export function parseInlineChords(text: string): InlineChords {
  const parts: ChordPart[] = [];
  let last = 0;
  let pending = '';
  let m: RegExpExecArray | null;
  INLINE_CHORD.lastIndex = 0;
  while ((m = INLINE_CHORD.exec(text))) {
    if (!isBracketChord(m[1])) continue;
    const before = text.slice(last, m.index);
    if (before || pending) parts.push({ chord: pending, text: before });
    pending = m[1].trim();
    last = m.index + m[0].length;
  }
  const rest = text.slice(last);
  if (rest || pending) parts.push({ chord: pending, text: rest });

  const hasChords = parts.some((p) => !!p.chord);
  const plain = parts.map((p) => p.text).join('');
  if (!hasChords) return { plain, hasChords: false, words: [] };

  const words: ChordPart[][] = [];
  let current: ChordPart[] = [];
  const flush = () => {
    if (current.length) words.push(current);
    current = [];
  };
  for (const part of parts) {
    const pieces = part.text.match(/\S+\s*|\s+/g) || [];
    if (!pieces.length) {
      current.push({ chord: part.chord, text: '' });
      continue;
    }
    pieces.forEach((piece, i) => {
      current.push({ chord: i === 0 ? part.chord : '', text: piece });
      if (/\s$/.test(piece)) flush();
    });
  }
  flush();
  return { plain, hasChords, words };
}

/** True when any line of a song has an inline [chord]. */
export function hasInlineChords(lines: { text: string }[]): boolean {
  return lines.some((l) => parseInlineChords(l.text).hasChords);
}

/** Writes a chord row into its lyric line as [chords], each at the column it sat in. A repeat (x2) goes to the end. */
export function mergeChordRow(text: string, chordRow: string): string {
  const row = chordRow.replace(/\s+$/, '');
  if (!row.trim()) return text;
  let out = text;
  const found: { at: number; chord: string }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  let repeats = '';
  while ((m = re.exec(row))) {
    if (REPEAT.test(m[0])) repeats += ` [${m[0]}]`;
    else found.push({ at: m.index, chord: m[0] });
  }
  for (let i = found.length - 1; i >= 0; i--) {
    const { at, chord } = found[i];
    if (out.length < at) out = out.padEnd(at, ' ');
    out = out.slice(0, at) + '[' + chord + ']' + out.slice(at);
  }
  return out + repeats;
}

/** A stored line as one string with inline [chords]; songs saved with the old chord rows are converted. */
export function inlineLine(line: { text: string; chord?: string }): string {
  return line.chord ? mergeChordRow(line.text, line.chord) : line.text;
}

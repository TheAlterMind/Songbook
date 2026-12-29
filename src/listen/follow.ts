import { parseInlineChords } from '../utils/chords';
import { foldText } from '../utils/search';

// Japanese and Chinese are written without spaces, so there every character counts as a word.
const WORD = /[\u3040-\u30ff\u3400-\u9fff]|(?:(?![\u3040-\u30ff\u3400-\u9fff])[\p{L}\p{N}'])+/gu;

// Cyrillic letters that look like Latin ones. Pasted English lyrics sometimes hide them inside words.
const LOOKALIKE: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ѕ: 's', ј: 'j', к: 'k', м: 'm', т: 't' };

function plainLetters(word: string): string {
  return /[a-z]/.test(word) ? word.replace(/[\u0400-\u04ff]/g, (c) => LOOKALIKE[c] ?? c) : word;
}

export function wordsOf(text: string): string[] {
  return (foldText(text).match(WORD) ?? []).map((w) => plainLetters(w.replace(/'/g, ''))).filter(Boolean);
}

/** The lyrics alone: no [chords], and no labels such as [Chorus], which nobody sings. */
export function sungText(line: string): string {
  return parseInlineChords(line).plain.replace(/\[[^\[\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Only the last words heard are looked for. More would tie the place to what was sung a while ago.
const TAIL = 12;
// Lines this close to the current place are believed on less evidence than a jump elsewhere in the song.
const BACK = 8;
const AHEAD = 32;
const NEAR_SCORE = 2.4;
const FAR_SCORE = 6;
const FAR_LEAD = 2.5;
// After the player has scrolled, the lines on screen are believed on this much, and the old place needs as much.
const SEEN_SCORE = 3.5;
// Each further guess at what was heard counts a little less than the one before it.
const GUESS_COST = 0.4;

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** How alike two words are, 0 to 1. Singing is often misheard by a letter or two. */
function likeness(a: string, b: string): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (longest < 4 || Math.abs(a.length - b.length) > 2) return 0;
  const same = 1 - editDistance(a, b) / longest;
  return same >= 0.7 ? same * 0.8 : 0;
}

/**
 * Keeps the place in a song from the words heard. Each time words come in, the last few are lined up against the
 * lyrics, allowing for missed, extra and misheard words. The place moves along near where it was, and jumps (a
 * repeated chorus, a skipped verse) only when the words fit somewhere else clearly better.
 */
export class LyricFollower {
  private words: { word: string; id: number; line: number; weight: number }[] = [];
  /** Each different word of the song once; a word's id is its place here. */
  private vocabulary: string[] = [];
  /** How alike a heard word is to every word of the song. The same words are heard again with every update. */
  private alike = new Map<string, Float64Array>();
  /** Index of the last word matched; -1 before the first. */
  private at = -1;
  private done: string[] = [];
  /** The words on screen when the player last scrolled, first and last, until the place is found again. */
  private seen: [number, number] | null = null;
  /** How many words the phrase being recognised has, and how many of them were heard before that scroll. */
  private phrase = 0;
  private stale = 0;

  constructor(lines: string[]) {
    const count = new Map<string, number>();
    const ids = new Map<string, number>();
    lines.forEach((line, i) =>
      wordsOf(sungText(line)).forEach((word) => {
        count.set(word, (count.get(word) ?? 0) + 1);
        if (!ids.has(word)) ids.set(word, this.vocabulary.push(word) - 1);
        this.words.push({ word, id: ids.get(word)!, line: i, weight: 1 });
      })
    );
    // Short and often repeated words say little about the place.
    for (const w of this.words) {
      w.weight = (w.word.length <= 2 ? 0.5 : w.word.length === 3 ? 0.8 : 1) * ((count.get(w.word) ?? 0) > 8 ? 0.7 : 1);
    }
  }

  get hasWords(): boolean {
    return this.words.length > 0;
  }

  /** The line being sung, or -1 when it is not known yet. */
  get line(): number {
    return this.at < 0 ? -1 : this.words[this.at].line;
  }

  /**
   * The player put these lines on screen, so the singing is probably there. What was heard before belongs to the old
   * place and is forgotten. The old place still counts too: maybe the player only looked ahead.
   */
  lookAt(firstLine: number, lastLine: number): void {
    const first = this.words.findIndex((w) => w.line >= firstLine);
    let last = this.words.length - 1;
    while (last >= 0 && this.words[last].line > lastLine) last--;
    if (first < 0 || last < first) return;
    this.seen = [first, last];
    this.done = [];
    this.stale = this.phrase;
  }

  /**
   * Takes in what was heard: the best guess first, then any others. While a phrase is still being recognised its text
   * grows and changes; final ends it.
   */
  hear(texts: string | string[], final: boolean): number {
    const all = (Array.isArray(texts) ? texts : [texts]).map(wordsOf).filter((g) => g.length);
    if (!all.length) return this.line;
    // Much shorter than before: a new phrase began without the last one being ended.
    if (all[0].length <= this.stale / 2) this.stale = 0;
    const guesses = all.map((g) => [...this.done, ...g.slice(this.stale)].slice(-TAIL));
    const best = guesses[0].length && this.words.length ? this.locate(guesses.filter((g) => g.length)) : 0;
    if (final) this.done = guesses[best] ?? [];
    this.phrase = final ? 0 : all[0].length;
    if (final) this.stale = 0;
    return this.line;
  }

  private likenessTo(heard: string): Float64Array {
    let all = this.alike.get(heard);
    if (!all) {
      all = Float64Array.from(this.vocabulary, (word) => likeness(heard, word));
      this.alike.set(heard, all);
    }
    return all;
  }

  /** How well what was heard fits when it ends at each word of the song. */
  private fit(heard: string[]): Float64Array {
    const n = this.words.length;
    let row = new Float64Array(n + 1);
    for (const h of heard) {
      const next = new Float64Array(n + 1);
      const alike = this.likenessTo(h);
      for (let j = 1; j <= n; j++) {
        const { id, weight } = this.words[j - 1];
        const like = alike[id];
        next[j] = Math.max(0, row[j - 1] + (like ? 2 * like * weight : -0.7), row[j] - 0.5, next[j - 1] - 0.45);
      }
      row = next;
    }
    return row;
  }

  /** Moves the place, and returns which of the guesses fits it best. */
  private locate(guesses: string[][]): number {
    const n = this.words.length;
    const fits = guesses.map((g) => this.fit(g));
    const row = fits[0].map((_, j) => Math.max(...fits.map((f, i) => f[j] - GUESS_COST * i)));

    let near = -1;
    let nearScore = 0;
    let far = -1;
    let farScore = 0;
    let seen = -1;
    let seenScore = 0;
    for (let j = 0; j < n; j++) {
      const step = j - this.at;
      // Of places that fit equally well, the closest one wins, and one ahead rather than behind.
      const score = row[j + 1] - (step >= 0 ? 0.03 * step : 0.06 * -step);
      if (step >= -BACK && step <= AHEAD) {
        if (score > nearScore) [near, nearScore] = [j, score];
      }
      if (this.seen && j >= this.seen[0] && j <= this.seen[1]) {
        // Of equal lines on screen the upper one is likelier: it is what comes first.
        const there = row[j + 1] - 0.01 * (j - this.seen[0]);
        if (there > seenScore) [seen, seenScore] = [j, there];
      }
      const farther = row[j + 1] - Math.min(1, 0.004 * Math.abs(step)) - (step < 0 ? 0.1 : 0);
      if (farther > farScore) [far, farScore] = [j, farther];
    }

    const before = this.at;
    if (farScore >= FAR_SCORE && farScore > Math.max(nearScore, seenScore) + FAR_LEAD) this.at = far;
    else if (this.seen && seenScore >= SEEN_SCORE && seenScore >= nearScore) this.at = seen;
    else if (nearScore >= (this.seen ? SEEN_SCORE : NEAR_SCORE)) this.at = near;
    else return 0;
    if (this.at !== before) this.seen = null;
    let best = 0;
    fits.forEach((f, i) => {
      if (f[this.at + 1] - GUESS_COST * i > fits[best][this.at + 1] - GUESS_COST * best) best = i;
    });
    return best;
  }
}

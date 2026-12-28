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

  /** Takes in what was heard. While a phrase is still being recognised its text grows and changes; final ends it. */
  hear(text: string, final: boolean): number {
    const now = wordsOf(text);
    const heard = [...this.done, ...now].slice(-TAIL);
    if (final) this.done = heard;
    if (now.length && this.words.length) this.locate(heard);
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

  private locate(heard: string[]): void {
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

    let near = -1;
    let nearScore = 0;
    let far = -1;
    let farScore = 0;
    for (let j = 0; j < n; j++) {
      const step = j - this.at;
      // Of places that fit equally well, the closest one wins, and one ahead rather than behind.
      const score = row[j + 1] - (step >= 0 ? 0.03 * step : 0.06 * -step);
      if (step >= -BACK && step <= AHEAD) {
        if (score > nearScore) [near, nearScore] = [j, score];
      }
      const farther = row[j + 1] - Math.min(1, 0.004 * Math.abs(step)) - (step < 0 ? 0.1 : 0);
      if (farther > farScore) [far, farScore] = [j, farther];
    }

    if (farScore >= FAR_SCORE && farScore > nearScore + FAR_LEAD) this.at = far;
    else if (nearScore >= NEAR_SCORE) this.at = near;
  }
}

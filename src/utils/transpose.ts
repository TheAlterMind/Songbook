import { isBracketChord } from './chords';

export const MAX_TRANSPOSE = 11;
export const MAX_CAPO = 11;

const INLINE_CHORD = /\[([^\[\]\s][^\[\]]*)\]/g;
// A chord name: its root, the rest, and the bass note after a slash if there is one.
const NAME = /^(\(?)([A-Ha-h])([#b♯♭]?)(.*?)(?:\/([A-Ha-h])([#b♯♭]?)(\)?\*?))?$/;

// Notes are counted in fifths (F -1, C 0, G 1 ... B 5, a sharp adds 7, a flat takes 7 away), not in semitones,
// because that keeps C# and Db apart. Moving every chord by the same number of fifths keeps the spelling right.
const LETTERS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

const semitones = (fifths: number) => (((fifths * 7) % 12) + 12) % 12;

/** Whether the song uses the German names: H is B, and B is B flat. */
type Naming = { german: boolean; flatSign: string; sharpSign: string };

function toFifths(letter: string, sign: string, german: boolean): number {
  const upper = letter.toUpperCase();
  if (upper === 'H') return 5 + (sign === '' ? 0 : /[#♯]/.test(sign) ? 7 : -7);
  const base = LETTERS.indexOf(upper) - 1;
  if (german && upper === 'B' && sign === '') return -2;
  return base + (sign === '' ? 0 : /[#♯]/.test(sign) ? 7 : -7);
}

function toName(fifths: number, lower: boolean, naming: Naming): string {
  // E#, B#, Cb and double signs are read more easily by their plain names.
  let f = fifths;
  while (f > 10) f -= 12;
  while (f < -6) f += 12;
  const sign = f < -1 ? naming.flatSign : f > 5 ? naming.sharpSign : '';
  let name = LETTERS[(f + 1 + 7) % 7] + sign;
  if (naming.german && f === 5) name = 'H';
  if (naming.german && f === -2) name = 'B';
  return lower ? name[0].toLowerCase() + name.slice(1) : name;
}

/** Calls fn for every chord name in the text and puts its answer in the name's place. */
function mapChords(text: string, fn: (name: RegExpMatchArray, whole: string) => string): string {
  return text.replace(INLINE_CHORD, (all, inside: string) => {
    if (!isBracketChord(inside)) return all;
    return (
      '[' +
      inside
        .split(/(\s+|-(?=[A-H]))/)
        .map((token) => {
          const m = token.match(NAME);
          return m ? fn(m, token) : token;
        })
        .join('') +
      ']'
    );
  });
}

/** The major key (in fifths) whose own chords fit the song best. A minor song gives its relative major. */
function guessKey(chords: { root: number; minor: boolean }[]): number {
  let best = 0;
  let bestScore = -1;
  for (let key = -7; key <= 7; key++) {
    let score = 0;
    chords.forEach((c, i) => {
      const step = c.root - key;
      if (c.minor ? step >= 2 && step <= 4 : step >= -1 && step <= 1) score += 1;
      // A song most often starts and ends on its home chord.
      if ((i === 0 || i === chords.length - 1) && step === (c.minor ? 3 : 0)) score += 1;
    });
    if (score > bestScore) {
      best = key;
      bestScore = score;
    }
  }
  return best;
}

/**
 * The lines with every [chord] moved by a number of semitones. The new names suit the new key: G up one is Ab with
 * Db and Eb, not G# with C# and D#. Moved by 0, or by a whole octave, the lines come back exactly as written.
 */
export function transposeLines(lines: string[], steps: number): string[] {
  const by = ((steps % 12) + 12) % 12;
  if (by === 0) return lines;

  const naming: Naming = { german: false, flatSign: 'b', sharpSign: '#' };
  const seen: RegExpMatchArray[] = [];
  lines.forEach((line) =>
    mapChords(line, (m, whole) => {
      seen.push(m);
      if (/^h$/i.test(m[2]) || /^h$/i.test(m[5] ?? '')) naming.german = true;
      if (/[♯♭]/.test(whole)) Object.assign(naming, { flatSign: '♭', sharpSign: '♯' });
      return whole;
    })
  );
  if (!seen.length) return lines;
  // Some write H together with Bb. There a B alone would not be B flat, so B flat keeps its sign.
  const writesBb = seen.some((m) => (/^b$/i.test(m[2]) && /[b♭]/.test(m[3])) || (/^b$/i.test(m[5] ?? '') && /[b♭]/.test(m[6] ?? '')));

  const key = guessKey(
    seen.map((m) => ({
      root: toFifths(m[2], m[3], naming.german),
      minor: /^(?:m(?!a(?:j|\d|$))|-|dim|°|ø)/.test(m[4]) || (m[2] === m[2].toLowerCase() && !/^maj/i.test(m[4])),
    }))
  );
  // The new key, written with as few sharps or flats as it can be.
  let newKey = -5;
  while (semitones(newKey) !== (semitones(key) + by) % 12) newKey++;
  const move = newKey - key;

  const rename = (letter: string, sign: string) => {
    const f = toFifths(letter, sign, naming.german) + move;
    const name = toName(f, letter === letter.toLowerCase(), naming);
    return naming.german && writesBb && /^b$/i.test(name) ? name + naming.flatSign : name;
  };
  return lines.map((line) =>
    mapChords(line, (m) => m[1] + rename(m[2], m[3]) + m[4] + (m[5] ? '/' + rename(m[5], m[6]) + m[7] : ''))
  );
}

/** A stored value as a whole number from min to max; anything else counts as 0. */
export function stepsOf(value: unknown, min: number, max: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : 0;
}

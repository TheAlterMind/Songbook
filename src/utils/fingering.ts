import { isBracketChord, parseInlineChords } from './chords';

/** The six strings from the lowest: the fret to press, 0 for open, -1 for not played. */
export type Shape = number[];

/** A chord as notes, counted in semitones from C (root, bass) or from the root (the tones). */
export type ChordNotes = {
  root: number;
  /** Tones that must be heard, and tones a guitarist may leave out. */
  needed: number[];
  optional: number[];
  bass: number;
};

const OPEN = [40, 45, 50, 55, 59, 64]; // E A D G B E
const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };
const NAME = /^\(?([A-Ha-h])([#b♯♭]?)(.*?)(?:\/([A-Ha-h])([#b♯♭]?))?\)?\*?$/;

const mod12 = (n: number) => ((n % 12) + 12) % 12;

function pitch(letter: string, sign: string, german: boolean): number {
  const upper = letter.toUpperCase();
  if (german && upper === 'B' && !sign) return 10;
  return mod12(LETTER[upper] + (sign === '' ? 0 : /[#♯]/.test(sign) ? 1 : -1));
}

/** The notes of a chord name, or null when it is not one that can be worked out. german: B means B flat. */
export function notesOf(name: string, german = false): ChordNotes | null {
  const m = NAME.exec(name.trim());
  if (!m) return null;
  const root = pitch(m[1], m[2], german);
  let rest = m[3].replace(/[()\s,]/g, '').replace(/♯/g, '#').replace(/♭/g, 'b');
  /** Takes a piece off the name and says whether it was there. */
  const take = (piece: RegExp) => {
    if (!piece.test(rest)) return false;
    rest = rest.replace(piece, '');
    return true;
  };

  let third: number | null = 4;
  let fifth: number | null = 7;
  let seventh: number | null = null;
  const added = new Set<number>();
  const spare = new Set<number>();

  // Altered tones first, so that the b5 of m7b5 is not taken for a 5.
  if (take(/b5|-5/)) fifth = 6;
  if (take(/#5|\+5/)) fifth = 8;
  if (take(/b9|-9/)) added.add(1);
  if (take(/#9|\+9/)) added.add(3);
  if (take(/#11|\+11/)) added.add(6);
  if (take(/b13|-13/)) added.add(8);
  const altered = added.size > 0;

  if (take(/^(?:maj|ma|M|Δ)(?=7|9|11|13|$)/)) seventh = /^(?:7|9|11|13)/.test(rest) || /Δ/.test(m[3]) ? 11 : null;
  else if (take(/^(?:dim|°)/)) {
    third = 3;
    fifth = 6;
    if (take(/^7/)) seventh = 9;
  } else if (take(/^ø7?/)) {
    third = 3;
    fifth = 6;
    seventh = 10;
  } else if (take(/^(?:min|mi|m|-)/)) {
    third = 3;
    if (take(/^(?:maj|ma|M|Δ)(?=7|9)/)) seventh = 11;
  }
  if (take(/aug|\+/)) fifth = 8;
  if (take(/maj7|M7/)) seventh = 11;
  if (take(/alt/)) {
    seventh = 10;
    fifth = 8;
    added.add(3);
  }

  if (take(/sus2sus4|sus24/)) {
    third = null;
    added.add(2);
    added.add(5);
  } else if (take(/sus2/)) third = 2;
  else if (take(/sus4?/)) third = 5;
  if (take(/add9|add2/)) added.add(2);
  if (take(/add11|add4/)) added.add(5);
  if (take(/add6|add13/)) added.add(9);
  if (take(/(?:no|omit)3/)) third = null;
  if (take(/(?:no|omit)5/)) fifth = null;

  const minorSeventh = () => {
    if (seventh === null) seventh = 10;
  };
  if (take(/6\/?9|69/)) {
    added.add(9);
    added.add(2);
  } else if (take(/13/)) {
    minorSeventh();
    added.add(9);
    spare.add(2);
  } else if (take(/11/)) {
    minorSeventh();
    added.add(5);
    spare.add(2);
    // The third rubs against the eleventh in a major chord and is left out.
    if (third === 4) third = null;
  } else if (take(/9/)) {
    minorSeventh();
    added.add(2);
  } else if (take(/7/)) minorSeventh();
  else if (take(/6/)) added.add(9);
  else if (take(/^5$/)) third = null;
  else if (take(/^2$/)) added.add(2);
  else if (take(/^4$/)) added.add(5);
  if (altered && seventh === null) seventh = 10;
  if (rest.replace(/\//g, '')) return null;

  const tones = [0, third, seventh, ...added].filter((t): t is number => t !== null);
  // A plain fifth is the first thing to go when there are more than three notes.
  if (fifth !== null) {
    if (fifth === 7 && new Set(tones).size >= 3) spare.add(7);
    else tones.push(fifth);
  }
  const needed = [...new Set(tones)].sort((a, b) => a - b);
  return {
    root,
    needed,
    optional: [...spare].filter((t) => !needed.includes(t)),
    bass: m[4] ? pitch(m[4], m[5], german) : root,
  };
}

const keyOf = (c: ChordNotes) => `${c.root}|${c.needed.join()}|${c.bass}`;

// The shapes most players know, one string of six frets each. Anything else is worked out below.
const KNOWN = `
C x32010 x35553|D xx0232 x57775|E 022100 x79997|F 133211 xx3211|G 320003 355433 320033|A x02220 577655|B x24442 799877
Cm x35543 8aa888|Dm xx0231 x57765|Em 022000 x79987|Fm 133111|Gm 355333|Am x02210 577555|Bm x24432 799777
C# x46664|C#m x46654|Eb x68886 xx1343|Ebm x68876 xx1342|F# 244322|F#m 244222|Ab 466544|G#m 466444|Bb x13331 688766|Bbm x13321 688666
C7 x32310 x35353|D7 xx0212 x57575|E7 020100 022130|F7 131211|G7 320001 353433|A7 x02020 575655|B7 x21202 x24242
F#7 242322|Bb7 x13131|Eb7 xx1323 x68686|Ab7 464544|C#7 x46464
Cmaj7 x32000 x35453|Dmaj7 xx0222 x57675|Emaj7 021100|Fmaj7 xx3210 1x221x|Gmaj7 320002|Amaj7 x02120|Bmaj7 x24342|Bbmaj7 x13231|Ebmaj7 xx1333 x68786
Cm7 x35343|Dm7 xx0211 x57565|Em7 022030 020000|Fm7 131111|Gm7 353333|Am7 x02010 575555|Bm7 x24232 x20202|F#m7 242222|C#m7 x46454|G#m7 464444|Bbm7 x13121|Ebm7 x68676
Csus4 x33011|Dsus4 xx0233|Esus4 022200|Fsus4 133311|Gsus4 330013|Asus4 x02230|Bsus4 x24452
Csus2 x30013|Dsus2 xx0230|Esus2 024400|Asus2 x02200|Bsus2 x24422|Bbsus2 x13311|Fsus2 xx3011
A7sus4 x02030|D7sus4 xx0213|E7sus4 020200|G7sus4 330011|B7sus4 x24252
Cadd9 x32030|Gadd9 320203|Dadd9 x54230|Aadd9 x02420|Eadd9 024100|Fadd9 xx3213
C6 x32210|D6 xx0202|E6 022120|G6 320000|A6 x02222|F6 1x0211|Am6 x02212|Dm6 xx0201|Em6 022020
C9 x32333|D9 x54555|E9 020102|A9 x02423|G9 3x320x 3x0201|B9 x21222|F9 131213|E7#9 x7678x 020103
Bdim x2343x|Bm7b5 x2323x|Em7b5 0x0333|Am7b5 x0101x|Dm7b5 xx0111|C#dim7 x4535x|Bdim7 x2313x|Ddim7 xx0101
Caug x32110|Eaug 032110|Gaug 321003|Aaug x03221|Daug xx0332
E5 022xxx 0799xx|A5 x022xx 577xxx|D5 xx023x x577xx|G5 355xxx|C5 x355xx|F5 133xxx|B5 x244xx|F#5 244xxx
G/B x20003 x2003x|G/D xx0003|G/F# 2x0003|D/F# 200232 2x0232|D/A x00232|C/G 332010 3x2010|C/E 032010|C/B x22010|F/C x33211|F/A x03211|F/G 3x3211
A/C# x42220 x4222x|A/E 002220|E/G# 4x2400 422100|E/B x22100|Am/G 302210 3x2210|Am/E 002210|Am/F# 2x2210|Am/C x32210|Em/D xx0000|Em/B x22000|Dm/A x00231|Dm/F 1x0231
`;

const readShape = (s: string): Shape => [...s].map((c) => (c === 'x' ? -1 : parseInt(c, 16)));

/** Each known name with its shapes, for looking up and for checking. */
export const KNOWN_SHAPES: { name: string; shapes: Shape[] }[] = KNOWN.trim()
  .split(/[|\n]/)
  .map((entry) => {
    const [name, ...shapes] = entry.trim().split(/\s+/);
    return { name, shapes: shapes.map(readShape) };
  });

const known = new Map<string, Shape[]>();
for (const { name, shapes } of KNOWN_SHAPES) known.set(keyOf(notesOf(name)!), shapes);

const heard = (shape: Shape) => shape.map((f, i) => (f < 0 ? -1 : mod12(OPEN[i] + f)));

/** Whether a shape sounds the chord: all needed notes, no foreign ones, the right note lowest. */
export function soundsLike(shape: Shape, chord: ChordNotes): boolean {
  const notes = heard(shape);
  const lowest = notes.findIndex((n) => n >= 0);
  if (lowest < 0 || notes[lowest] !== chord.bass) return false;
  const allowed = new Set([...chord.needed, ...chord.optional].map((t) => mod12(chord.root + t)));
  const extraBass = !allowed.has(chord.bass);
  if (notes.some((n, i) => n >= 0 && !allowed.has(n) && !(extraBass && i === lowest))) return false;
  return chord.needed.every((t) => notes.includes(mod12(chord.root + t)));
}

export type Barre = { fret: number; from: number; to: number };

/**
 * The barre a shape needs, as its fret and first and last string, or null when four fingers do without one. Usually
 * the first finger lies across the lowest fret; in shapes such as C9 (x32333) another one covers the top strings.
 */
export function barreOf(shape: Shape): Barre | null {
  const pressed = shape.filter((f) => f > 0);
  if (pressed.length <= 4) return null;
  const low = Math.min(...pressed);
  const first = { fret: low, from: shape.indexOf(low), to: shape.lastIndexOf(low) };
  if (first.from < first.to && !shape.slice(first.from, first.to + 1).includes(0)) return first;
  const high = Math.max(...pressed);
  const to = shape.lastIndexOf(high);
  let from = to;
  while (from > 0 && shape[from - 1] === high) from--;
  return to - from >= 2 ? { fret: high, from, to } : null;
}

/** Whether a hand can hold the shape: four frets wide at most, four fingers, no open string under a barre. */
export function playable(shape: Shape): boolean {
  const pressed = shape.filter((f) => f > 0);
  if (!pressed.length) return true;
  if (Math.max(...pressed) - Math.min(...pressed) > 3) return false;
  if (pressed.length <= 4) return true;
  const barre = barreOf(shape);
  if (!barre) return false;
  return 1 + shape.filter((f, i) => f > 0 && !(f === barre.fret && i >= barre.from && i <= barre.to)).length <= 4;
}

function search(chord: ChordNotes): Shape[] {
  const allowed = new Set([...chord.needed, ...chord.optional].map((t) => mod12(chord.root + t)));
  const found = new Map<string, { shape: Shape; cost: number }>();
  const fewest = chord.needed.length <= 2 ? 3 : 4;

  for (let base = 1; base <= 9; base++) {
    const shape: Shape = [];
    const fill = (string: number, sounding: number) => {
      if (string === 6) {
        if (sounding < fewest || !playable(shape) || !soundsLike(shape, chord)) return;
        const key = shape.join();
        if (!found.has(key)) found.set(key, {
            shape: [...shape],
            // With its fifth it sounds fuller.
            cost: costOf(shape) + (chord.optional.includes(7) && !heard(shape).includes(mod12(chord.root + 7)) ? 1 : 0),
          });
        return;
      }
      const options = [-1];
      for (const fret of [0, base, base + 1, base + 2, base + 3]) {
        const note = mod12(OPEN[string] + fret);
        if (sounding === 0 ? note === chord.bass : allowed.has(note)) options.push(fret);
      }
      for (const fret of options) {
        shape[string] = fret;
        fill(string + 1, sounding + (fret < 0 ? 0 : 1));
      }
      shape.length = string;
    };
    fill(0, 0);
  }
  return [...found.values()].sort((a, b) => a.cost - b.cost).map((f) => f.shape);
}

/** How awkward a shape is. Low on the neck, few fingers, close together and no dumb strings in the middle is best. */
function costOf(shape: Shape): number {
  const pressed = shape.filter((f) => f > 0);
  const low = pressed.length ? Math.min(...pressed) : 0;
  const high = pressed.length ? Math.max(...pressed) : 0;
  const first = shape.findIndex((f) => f >= 0);
  const last = 5 - [...shape].reverse().findIndex((f) => f >= 0);
  const inner = shape.slice(first, last + 1).filter((f) => f < 0).length;
  const silent = first + (5 - last);
  const opens = shape.filter((f) => f === 0).length;
  // Open strings between notes far up the neck are hard to finger and sound out of place.
  const mixed = low > 2 ? opens * 2.5 : 0;
  return high * 0.6 + (high - low) * 1.1 + pressed.length * 0.5 + (barreOf(shape) ? 1 : 0) + inner * 3 + silent * 0.9 + (5 - last) * 0.6 + mixed;
}

const cache = new Map<string, Shape[]>();

/** Up to three ways to finger a chord, the most usual first; none when the name cannot be worked out. */
export function shapesOf(name: string, german = false): Shape[] {
  const chord = notesOf(name, german);
  if (!chord) return [];
  const key = keyOf(chord) + '|' + chord.optional.join();
  let shapes = cache.get(key);
  if (!shapes) {
    shapes = [...(known.get(keyOf(chord)) ?? [])].slice(0, 3);
    if (shapes.length < 3) {
      const place = (s: Shape) => Math.min(...s.filter((f) => f > 0), 99);
      for (const s of search(chord)) {
        if (shapes.length === 3) break;
        // Another place on the neck, not the same grip with one string more or less.
        if (shapes.every((have) => Math.abs(place(have) - place(s)) >= 2)) shapes.push(s);
      }
    }
    cache.set(key, shapes);
  }
  return shapes;
}

/** The single chords inside one [bracket]: "C x2" is C, "A-D-E" is three. */
export function chordsIn(bracket: string): string[] {
  return bracket
    .split(/\s+|-(?=[A-H])/)
    .map((t) => t.replace(/^\(|\)?\*$/g, '').replace(/^([^(]*)\)$/, '$1'))
    .filter((t) => /^[A-Ha-h]/.test(t) && isBracketChord(t));
}

/** Every chord of a song once, in the order they come. */
export function chordsOfSong(lines: string[]): string[] {
  const all = lines.flatMap((l) => parseInlineChords(l).words.flat()).flatMap((p) => (p.chord ? chordsIn(p.chord) : []));
  return [...new Set(all)];
}

/** Whether the names are German ones, where H is B and B is B flat. */
export const usesGermanNames = (chords: string[]) => chords.some((c) => /^h|\/h/i.test(c));

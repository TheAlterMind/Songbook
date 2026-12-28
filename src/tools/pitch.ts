// Pitch detection and note maths for the tuner. Pure functions: no audio APIs, easy to test.

export type PitchResult = { frequency: number; clarity: number };

/**
 * Finds the fundamental frequency of a short mono signal with the YIN method: it looks for the lag at which the
 * signal best matches a shifted copy of itself, which is far less prone to octave mistakes than a plain
 * autocorrelation. `clarity` is 0..1 (how clean the match is). Returns null for silence or noise.
 * The buffer should hold at least two periods of the lowest note wanted, so 2048+ samples for a guitar.
 */
export function detectPitch(input: Float32Array, sampleRate: number, minFreq = 60, maxFreq = 1200): PitchResult | null {
  const size = input.length;
  const half = Math.floor(size / 2);
  const tauMax = Math.min(half - 1, Math.floor(sampleRate / minFreq));
  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
  if (tauMax <= tauMin + 2) return null;

  // Too quiet to be a played note.
  let mean = 0;
  for (let i = 0; i < size; i++) mean += input[i];
  mean /= size;
  let energy = 0;
  for (let i = 0; i < size; i++) {
    const v = input[i] - mean;
    energy += v * v;
  }
  // YIN does not depend on loudness, so this only has to rule out true silence (a phone mic can be quiet).
  if (Math.sqrt(energy / size) < 0.0012) return null;

  // Difference function, then its cumulative mean normalised version.
  const diff = new Float32Array(tauMax + 1);
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let j = 0; j < half; j++) {
      const d = input[j] - input[j + tau];
      sum += d * d;
    }
    diff[tau] = sum;
  }
  const cm = new Float32Array(tauMax + 1);
  cm[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += diff[tau];
    cm[tau] = running > 0 ? (diff[tau] * tau) / running : 1;
  }

  // The first dip below the threshold, followed down to its bottom.
  let best = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cm[t] < 0.15) {
      while (t + 1 <= tauMax && cm[t + 1] < cm[t]) t++;
      best = t;
      break;
    }
  }
  if (best < 0) {
    // No clear dip: take the deepest one if it is still reasonably clean.
    let deepest = tauMin;
    for (let t = tauMin; t <= tauMax; t++) if (cm[t] < cm[deepest]) deepest = t;
    if (cm[deepest] > 0.35) return null;
    best = deepest;
  }

  // Parabolic interpolation around the dip for a sub-sample lag.
  let lag = best;
  if (best > 1 && best < tauMax) {
    const a = cm[best - 1];
    const b = cm[best];
    const c = cm[best + 1];
    const denom = a - 2 * b + c;
    if (denom !== 0) lag = best + (a - c) / (2 * denom);
  }
  return { frequency: sampleRate / lag, clarity: Math.max(0, Math.min(1, 1 - cm[best])) };
}

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export type NoteInfo = {
  name: string; // "A", "C♯"
  octave: number;
  /** How far the pitch is from the note, -50..+50 cents (100 cents = one semitone). Negative is flat. */
  cents: number;
  /** The exact frequency of the note itself. */
  target: number;
};

/** The nearest note to a frequency (equal temperament, A4 = 440 Hz by default). */
export function noteFromFrequency(frequency: number, a4 = 440): NoteInfo {
  const midi = 69 + 12 * Math.log2(frequency / a4);
  const nearest = Math.round(midi);
  return {
    name: NAMES[((nearest % 12) + 12) % 12],
    octave: Math.floor(nearest / 12) - 1,
    cents: (midi - nearest) * 100,
    target: a4 * Math.pow(2, (nearest - 69) / 12),
  };
}

export type GuitarString = { label: string; name: string; octave: number; frequency: number };

/** One string from its name, octave and MIDI note number (E2 is 40). Strings are numbered 6 (lowest) to 1. */
function str(label: string, name: string, octave: number, midi: number): GuitarString {
  return { label, name, octave, frequency: 440 * Math.pow(2, (midi - 69) / 12) };
}

export type Tuning = { id: string; group: 'Guitar' | 'Bass' | 'Ukulele' | 'Violin'; label: string; strings: GuitarString[] };

const GUITAR: Omit<Tuning, 'group'>[] = [
  {
    id: 'standard',
    label: 'Standard (E A D G B E)',
    strings: [str('6', 'E', 2, 40), str('5', 'A', 2, 45), str('4', 'D', 3, 50), str('3', 'G', 3, 55), str('2', 'B', 3, 59), str('1', 'E', 4, 64)],
  },
  {
    id: 'half-down',
    label: 'E♭ (half step down)',
    strings: [str('6', 'E♭', 2, 39), str('5', 'A♭', 2, 44), str('4', 'D♭', 3, 49), str('3', 'G♭', 3, 54), str('2', 'B♭', 3, 58), str('1', 'E♭', 4, 63)],
  },
  {
    id: 'full-down',
    label: 'D (full step down)',
    strings: [str('6', 'D', 2, 38), str('5', 'G', 2, 43), str('4', 'C', 3, 48), str('3', 'F', 3, 53), str('2', 'A', 3, 57), str('1', 'D', 4, 62)],
  },
  {
    id: 'drop-d',
    label: 'Drop D',
    strings: [str('6', 'D', 2, 38), str('5', 'A', 2, 45), str('4', 'D', 3, 50), str('3', 'G', 3, 55), str('2', 'B', 3, 59), str('1', 'E', 4, 64)],
  },
  {
    id: 'drop-c',
    label: 'Drop C (C G C F A D)',
    strings: [str('6', 'C', 2, 36), str('5', 'G', 2, 43), str('4', 'C', 3, 48), str('3', 'F', 3, 53), str('2', 'A', 3, 57), str('1', 'D', 4, 62)],
  },
  {
    id: 'dadgad',
    label: 'DADGAD',
    strings: [str('6', 'D', 2, 38), str('5', 'A', 2, 45), str('4', 'D', 3, 50), str('3', 'G', 3, 55), str('2', 'A', 3, 57), str('1', 'D', 4, 62)],
  },
  {
    id: 'open-g',
    label: 'Open G (D G D G B D)',
    strings: [str('6', 'D', 2, 38), str('5', 'G', 2, 43), str('4', 'D', 3, 50), str('3', 'G', 3, 55), str('2', 'B', 3, 59), str('1', 'D', 4, 62)],
  },
  {
    id: 'open-d',
    label: 'Open D (D A D F♯ A D)',
    strings: [str('6', 'D', 2, 38), str('5', 'A', 2, 45), str('4', 'D', 3, 50), str('3', 'F♯', 3, 54), str('2', 'A', 3, 57), str('1', 'D', 4, 62)],
  },
  {
    id: 'open-e',
    label: 'Open E (E B E G♯ B E)',
    strings: [str('6', 'E', 2, 40), str('5', 'B', 2, 47), str('4', 'E', 3, 52), str('3', 'G♯', 3, 56), str('2', 'B', 3, 59), str('1', 'E', 4, 64)],
  },
];

/** Every tuning, by instrument. Strings are in the order they lie on the instrument. */
export const TUNINGS: Tuning[] = [
  ...GUITAR.map((t) => ({ ...t, group: 'Guitar' as const })),
  {
    id: 'bass',
    group: 'Bass',
    label: 'Bass (E A D G)',
    strings: [str('4', 'E', 1, 28), str('3', 'A', 1, 33), str('2', 'D', 2, 38), str('1', 'G', 2, 43)],
  },
  {
    id: 'bass-5',
    group: 'Bass',
    label: 'Bass, 5 strings (B E A D G)',
    strings: [str('5', 'B', 0, 23), str('4', 'E', 1, 28), str('3', 'A', 1, 33), str('2', 'D', 2, 38), str('1', 'G', 2, 43)],
  },
  {
    id: 'bass-drop-d',
    group: 'Bass',
    label: 'Bass, drop D (D A D G)',
    strings: [str('4', 'D', 1, 26), str('3', 'A', 1, 33), str('2', 'D', 2, 38), str('1', 'G', 2, 43)],
  },
  {
    id: 'ukulele',
    group: 'Ukulele',
    label: 'Ukulele (G C E A)',
    strings: [str('4', 'G', 4, 67), str('3', 'C', 4, 60), str('2', 'E', 4, 64), str('1', 'A', 4, 69)],
  },
  {
    id: 'ukulele-low-g',
    group: 'Ukulele',
    label: 'Ukulele, low G (G C E A)',
    strings: [str('4', 'G', 3, 55), str('3', 'C', 4, 60), str('2', 'E', 4, 64), str('1', 'A', 4, 69)],
  },
  {
    id: 'ukulele-baritone',
    group: 'Ukulele',
    label: 'Baritone ukulele (D G B E)',
    strings: [str('4', 'D', 3, 50), str('3', 'G', 3, 55), str('2', 'B', 3, 59), str('1', 'E', 4, 64)],
  },
  {
    id: 'violin',
    group: 'Violin',
    label: 'Violin or mandolin (G D A E)',
    strings: [str('4', 'G', 3, 55), str('3', 'D', 4, 62), str('2', 'A', 4, 69), str('1', 'E', 5, 76)],
  },
];

/** How many samples findNote needs: enough periods of the lowest bass string. */
export const NOTE_WINDOW = 8192;
const LOOKED_AT = 2048;

/** The note in the newest of the samples, listened for in the range of these strings. */
export function findNote(samples: Float32Array, sampleRate: number, strings: GuitarString[]): PitchResult | null {
  const lowest = Math.min(...strings.map((s) => s.frequency));
  // Fewer samples a second is plenty for these notes and keeps the search quick. A bass gets a quarter of them, which
  // makes the same number of samples cover twice the time: its notes are that much slower.
  const step = lowest < 60 ? 4 : 2;
  const from = samples.length - LOOKED_AT * step;
  const fewer = new Float32Array(LOOKED_AT);
  for (let i = 0; i < LOOKED_AT; i++) {
    let sum = 0;
    for (let j = 0; j < step; j++) sum += samples[from + i * step + j];
    fewer[i] = sum / step;
  }
  // A slack string is well below its note, and still has to be heard.
  return detectPitch(fewer, sampleRate / step, Math.min(60, lowest * 0.75), step === 4 ? 600 : 1200);
}

/** Standard tuning, low to high. */
export const GUITAR_STRINGS: GuitarString[] = TUNINGS[0].strings;

/** The string of a tuning nearest to a frequency, and how many cents the frequency is from it. */
export function nearestGuitarString(frequency: number, strings: GuitarString[] = GUITAR_STRINGS): { string: GuitarString; cents: number } {
  let best = strings[0];
  let bestAbs = Infinity;
  for (const s of strings) {
    const cents = 1200 * Math.log2(frequency / s.frequency);
    if (Math.abs(cents) < bestAbs) {
      bestAbs = Math.abs(cents);
      best = s;
    }
  }
  return { string: best, cents: 1200 * Math.log2(frequency / best.frequency) };
}

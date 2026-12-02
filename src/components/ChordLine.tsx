import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from './Typography';
import { parseInlineChords } from '../utils/chords';

type Props = {
  text: string;
  fontSize: number;
  textColor: string;
  chordColor: string;
  showChords: boolean;
};

type Box = { x: number; y: number };

/**
 * One lyric line with inline [chords]. With chords on, each chord is drawn directly above the letter that
 * follows it. Words are kept whole when the line wraps, so "Rem[Am7]ember" never splits at the chord.
 *
 * The lyrics are never spread apart for the chords: they read exactly as with chords off. When two chords
 * on the same row would touch, the later chord is nudged right just enough to leave a gap, measured from
 * the real rendered positions. With chords off (or none in the line) it is plain text without brackets.
 */
export default function ChordLine({ text, fontSize, textColor, chordColor, showChords }: Props) {
  const parsed = useMemo(() => parseInlineChords(text), [text]);
  // Measured layout: each word's position in the line, each part's x inside its word, each chord's width.
  const [wordPos, setWordPos] = useState<Record<number, Box>>({});
  const [partX, setPartX] = useState<Record<number, number>>({});
  const [chordW, setChordW] = useState<Record<number, number>>({});

  // Same text in both modes; runs of spaces read as one.
  const lyricStyle = { fontSize, color: textColor, lineHeight: fontSize * 1.55, letterSpacing: 0.15 } as const;

  if (!parsed.hasChords || !showChords) {
    return <Text style={lyricStyle}>{parsed.plain}</Text>;
  }

  const round = (v: number) => Math.round(v * 2) / 2;
  const put = <T,>(setter: React.Dispatch<React.SetStateAction<Record<number, T>>>, i: number, v: T, same: (a: T, b: T) => boolean) =>
    setter((prev) => (prev[i] !== undefined && same(prev[i], v) ? prev : { ...prev, [i]: v }));

  const chordHeight = fontSize * 1.25;
  const gap = fontSize * 0.4; // the least space between two chords

  // Where each part sits, flattened, so neighbouring chords can be compared.
  const flat: { chord: string; text: string; word: number }[] = [];
  parsed.words.forEach((w, wi) => w.forEach((p) => flat.push({ ...p, word: wi })));

  // How far each chord moves right to stay clear of the chord before it on the same row.
  const shift: number[] = flat.map(() => 0);
  let prev = -1;
  flat.forEach((part, i) => {
    if (!part.chord) return;
    const wp = wordPos[part.word];
    const px = partX[i];
    if (prev >= 0 && wp && px !== undefined) {
      const pw = wordPos[flat[prev].word];
      const ppx = partX[prev];
      const pcw = chordW[prev];
      if (pw && ppx !== undefined && pcw !== undefined && pw.y === wp.y) {
        const prevEnd = pw.x + ppx + shift[prev] + pcw;
        shift[i] = Math.max(0, prevEnd + gap - (wp.x + px));
      }
    }
    prev = i;
  });

  // Rows (by measured y) that carry at least one chord. A wrapped row without chords gets no chord strip, so
  // it sits as close to the row above as it would with chords off.
  const chordRows = new Set<number>();
  parsed.words.forEach((w, wi) => {
    const wp = wordPos[wi];
    if (wp && w.some((p) => !!p.chord)) chordRows.add(wp.y);
  });
  const slotFor = (wi: number) => {
    const wp = wordPos[wi];
    return wp && !chordRows.has(wp.y) ? 0 : chordHeight;
  };

  let k = 0;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 8 }}>
      {parsed.words.map((word, wi) => (
        <View
          key={wi}
          style={{ flexDirection: 'row', alignItems: 'flex-end' }}
          onLayout={(e) => {
            const { x, y } = e.nativeEvent.layout;
            put(setWordPos, wi, { x: round(x), y: round(y) }, (a, b) => a.x === b.x && a.y === b.y);
          }}
        >
          {word.map((part, pi) => {
            const idx = k++;
            return (
              <View
                key={pi}
                onLayout={part.chord ? (e) => put(setPartX, idx, round(e.nativeEvent.layout.x), (a, b) => a === b) : undefined}
              >
                <View style={{ height: slotFor(wi) }}>
                  {!!part.chord && (
                    // A wide absolute box (Text alone is capped at its one-letter-wide parent on the web), with
                    // the chord shrunk to its own width inside so it can be measured.
                    <View style={{ position: 'absolute', left: shift[idx], bottom: 0, width: 400, alignItems: 'flex-start' }}>
                    <Text
                      onLayout={(e) => put(setChordW, idx, round(e.nativeEvent.layout.width), (a, b) => a === b)}
                      numberOfLines={1}
                      style={{
                        fontSize,
                        color: chordColor,
                        fontFamily: 'monospace',
                        fontWeight: '700',
                        lineHeight: chordHeight,
                        letterSpacing: 0.3,
                      }}
                    >
                      {part.chord}
                    </Text>
                    </View>
                  )}
                </View>
                {/* An empty string would collapse; a chord at the very end of a word still needs its slot. */}
                <Text style={lyricStyle}>{part.text === '' ? '​' : part.text.replace(/\s{2,}/g, ' ')}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

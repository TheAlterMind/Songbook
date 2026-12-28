import React, { useState } from 'react';
import { Pressable, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { PlusIcon } from './Icons';
import { Text } from './Typography';
import { useTheme } from '../theme/ThemeContext';
import { ICON, TYPE } from '../theme/tokens';
import { barreOf, chordsIn, Shape, shapesOf } from '../utils/fingering';
import type { OwnShapes } from '../utils/ownShapes';

const STRINGS = 6;
const GAP_X = 14;
const GAP_Y = 17;
const LEFT = 20; // room for the fret number
const TOP = 16; // room for the open and silent marks

/** What a screen reader says: the fret of each string from the lowest. */
const spoken = (shape: Shape) => shape.map((f) => (f < 0 ? 'not played' : f === 0 ? 'open' : f)).join(', ');

/** One way to finger a chord, drawn as in a songbook: strings from low to high, the nut on top. */
export function ChordDiagram({ shape, width = 98 }: { shape: Shape; width?: number }) {
  const { colors } = useTheme();
  const pressed = shape.filter((f) => f > 0);
  const high = Math.max(...pressed, 0);
  // Shapes near the nut are drawn from it; others start at their lowest fret.
  const start = high <= 4 ? 1 : Math.min(...pressed);
  const rows = Math.max(4, high - start + 1);
  const x = (string: number) => LEFT + string * GAP_X;
  const y = (row: number) => TOP + row * GAP_Y;
  const boardW = GAP_X * (STRINGS - 1);
  const w = LEFT + boardW + 8;
  const h = TOP + rows * GAP_Y + 4;
  const barre = barreOf(shape);
  const dotY = (fret: number) => y(fret - start) + GAP_Y / 2;
  const underBarre = (f: number, i: number) => barre !== null && f === barre.fret && i >= barre.from && i <= barre.to;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Strings from the lowest: ${spoken(shape)}`}>
      <Svg width={width} height={(width * h) / w} viewBox={`0 0 ${w} ${h}`}>
        {Array.from({ length: rows + 1 }, (_, r) => (
          <Line
            key={`r${r}`}
            x1={x(0)}
            x2={x(STRINGS - 1)}
            y1={y(r)}
            y2={y(r)}
            stroke={r === 0 && start === 1 ? colors.text : colors.neutral500}
            strokeWidth={r === 0 && start === 1 ? 3 : 1}
          />
        ))}
        {shape.map((_, i) => (
          <Line key={`s${i}`} x1={x(i)} x2={x(i)} y1={y(0)} y2={y(rows)} stroke={colors.neutral500} strokeWidth={1} />
        ))}
        {start > 1 && (
          <SvgText x={LEFT - 8} y={dotY(start) + 4.5} fontSize={13} fontFamily="sans-serif" fill={colors.text} textAnchor="end">
            {String(start)}
          </SvgText>
        )}
        {barre && (
          <Rect
            x={x(barre.from) - 5}
            y={dotY(barre.fret) - 5}
            width={(barre.to - barre.from) * GAP_X + 10}
            height={10}
            rx={5}
            fill={colors.accent}
          />
        )}
        {shape.map((f, i) => {
          if (f > 0) return underBarre(f, i) ? null : <Circle key={i} cx={x(i)} cy={dotY(f)} r={5.4} fill={colors.accent} />;
          if (f === 0) return <Circle key={i} cx={x(i)} cy={TOP - 8} r={3.2} fill="none" stroke={colors.text} strokeWidth={1.3} />;
          return <Path key={i} d={`M${x(i) - 3} ${TOP - 11}l6 6m0 -6l-6 6`} stroke={colors.neutral500} strokeWidth={1.3} />;
        })}
      </Svg>
    </View>
  );
}

type Props = {
  /** The text of the bracket tapped: usually one chord, sometimes several ("A-D-E"). */
  tapped: string;
  german: boolean;
  capo: number;
  /** The shapes the player added to this song. */
  own: OwnShapes;
  /** Opens the editor on one of the player's shapes, or on an empty fretboard. */
  onEdit: (chord: string, shape: Shape | null) => void;
  onClose: () => void;
  bottom: number;
};

/**
 * How to finger the chord tapped in the lyrics: the player's own shapes first, then the usual ones. A bracket with
 * several chords shows one shape for each.
 */
export default function ChordPanel({ tapped, german, capo, own, onEdit, onClose, bottom }: Props) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(360);
  const names = chordsIn(tapped);
  const several = names.length > 1;
  const shapesFor = (name: string) => {
    const mine = Object.prototype.hasOwnProperty.call(own, name) ? own[name] : [];
    const usual = shapesOf(name, german).filter((s) => !mine.some((m) => m.join() === s.join()));
    // Every shape of the player's, filled up to three with the usual ones.
    return [...mine.map((shape) => ({ name, shape, mine: true })), ...usual.slice(0, Math.max(0, 3 - mine.length)).map((shape) => ({ name, shape, mine: false }))];
  };
  const shown = several ? names.map((name) => shapesFor(name)[0] ?? { name, shape: null, mine: false }) : shapesFor(names[0] ?? tapped);
  const size = Math.min(110, (width - 24 - 20 - (several ? 0 : 54)) / 3);
  const word = { fontSize: TYPE.small, color: colors.accent } as const;

  return (
    <Pressable
      accessible={false}
      onPress={onClose}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ borderTopWidth: 1, borderTopColor: colors.divider, backgroundColor: colors.surface, paddingTop: 12, paddingBottom: bottom }}
    >
      <View style={{ minHeight: 90, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-start', gap: 10, paddingHorizontal: 12 }}>
        {shown.map(({ name, shape, mine }, i) => {
          const drawing = shape && <ChordDiagram shape={shape} width={size} />;
          if (!mine && !several) return <View key={i}>{drawing}</View>;
          return (
            <TouchableOpacity
              key={i}
              onPress={() => onEdit(name, mine ? shape : null)}
              accessibilityRole="button"
              accessibilityLabel={mine ? `Edit your shape for ${name}` : `Add a shape for ${name}`}
              style={{ alignItems: 'center', minWidth: 44, minHeight: 44, justifyContent: 'flex-end' }}
            >
              {drawing}
              <Text style={word}>{several ? `${name} ${mine ? '\u00b7 Edit' : '+'}` : 'Edit'}</Text>
            </TouchableOpacity>
          );
        })}
        {!several && (
          <TouchableOpacity
            onPress={() => onEdit(names[0] ?? tapped, null)}
            accessibilityRole="button"
            accessibilityLabel={`Add a shape for ${names[0] ?? tapped}`}
            style={{ width: 44, height: 90, alignItems: 'center', justifyContent: 'center' }}
          >
            <PlusIcon color={colors.accent} size={ICON.button} />
          </TouchableOpacity>
        )}
      </View>
      {capo > 0 && (
        <Text style={{ fontSize: TYPE.small, color: colors.neutral500, textAlign: 'center', paddingTop: 4 }}>Frets are counted from the capo.</Text>
      )}
    </Pressable>
  );
}

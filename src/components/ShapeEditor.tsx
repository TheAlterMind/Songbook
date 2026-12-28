import React, { useState } from 'react';
import { Modal, ScrollView, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Typography';
import ValueStepper from './ValueStepper';
import { useTheme } from '../theme/ThemeContext';
import { TYPE } from '../theme/tokens';
import { Shape } from '../utils/fingering';
import { MAX_FRET } from '../utils/ownShapes';

const ROWS = 5;
const CELL = 44;
const NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E'];

type Props = {
  chord: string;
  /** The shape to change, or null to make a new one. */
  shape: Shape | null;
  capo: number;
  onSave: (shape: Shape) => void;
  onDelete: () => void;
  onClose: () => void;
};

/** A fretboard to tap a chord shape on. It takes any shape: the player knows what they play. */
export default function ShapeEditor({ chord, shape, capo, onSave, onDelete, onClose }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [frets, setFrets] = useState<Shape>(shape ?? [0, 0, 0, 0, 0, 0]);
  const pressed = frets.filter((f) => f > 0);
  const [start, setStart] = useState(() => (Math.max(0, ...pressed) <= ROWS ? 1 : Math.min(...pressed, MAX_FRET - ROWS + 1)));

  const put = (string: number, fret: number) => setFrets((all) => all.map((f, i) => (i === string ? fret : f)));
  const ready = frets.some((f) => f >= 0) && frets.join() !== (shape ?? [0, 0, 0, 0, 0, 0]).join();

  return (
    // Only its buttons close it: a tap that misses the fretboard must not lose the shape.
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
        <View
          style={{ backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, width: '100%', maxWidth: 560, maxHeight: '100%', alignSelf: 'center' }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 8, paddingHorizontal: 8 }}>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" style={{ height: 44, width: 84, justifyContent: 'center', paddingHorizontal: 12 }}>
              <Text style={{ fontSize: TYPE.body, color: colors.neutral500 }}>Cancel</Text>
            </TouchableOpacity>
            <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontSize: TYPE.title, fontWeight: '500', color: colors.text }}>{chord}</Text>
            <TouchableOpacity
              onPress={() => onSave(frets)}
              disabled={!ready}
              accessibilityRole="button"
              style={{ height: 44, width: 84, justifyContent: 'center', alignItems: 'flex-end', paddingHorizontal: 12, opacity: ready ? 1 : 0.3 }}
            >
              <Text style={{ fontSize: TYPE.body, fontWeight: '600', color: colors.accent }}>Save</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ alignItems: 'center', paddingBottom: Math.max(insets.bottom, 12) }}>
            {/* Above each string: open or not played, or the fret of a finger that is out of sight. */}
            <View style={{ flexDirection: 'row' }}>
              {frets.map((f, i) => {
                const away = f > 0 && (f < start || f >= start + ROWS);
                return (
                  <TouchableOpacity
                    key={i}
                    onPress={() => put(i, f === 0 ? -1 : 0)}
                    accessibilityRole="button"
                    accessibilityLabel={`${NAMES[i]} string, ${f < 0 ? 'not played' : f === 0 ? 'open' : `fret ${f}`}`}
                    style={{ width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' }}
                  >
                    {f === 0 ? (
                      <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.text }} />
                    ) : (
                      <Text style={{ fontSize: TYPE.title, color: away ? colors.accent : colors.neutral500 }}>{f < 0 ? '\u00d7' : away ? f : ''}</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={{ borderTopWidth: start === 1 ? 4 : 1, borderTopColor: start === 1 ? colors.text : colors.neutral500 }}>
              {Array.from({ length: ROWS }, (_, r) => start + r).map((fret) => (
                <View key={fret} style={{ flexDirection: 'row' }}>
                  <Text style={{ position: 'absolute', left: -14, width: 24, top: 12, textAlign: 'center', fontSize: TYPE.small, color: colors.neutral500 }}>{fret}</Text>
                  {/* The fret wire runs from the first string to the last. */}
                  <View pointerEvents="none" style={{ position: 'absolute', left: CELL / 2, right: CELL / 2, bottom: 0, height: 1, backgroundColor: colors.neutral500 }} />
                  {frets.map((f, i) => (
                    <TouchableOpacity
                      key={i}
                      onPress={() => put(i, f === fret ? 0 : fret)}
                      accessibilityRole="button"
                      accessibilityLabel={`${NAMES[i]} string, fret ${fret}`}
                      aria-selected={f === fret}
                      style={{ width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <View style={{ position: 'absolute', top: 0, bottom: 0, left: CELL / 2 - 0.5, width: 1, backgroundColor: colors.neutral500 }} />
                      {f === fret && <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent }} />}
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', width: CELL * 6, marginTop: 14 }}>
              <ValueStepper
                label="Frets"
                shown={`${start}\u2013${start + ROWS - 1}`}
                value={start}
                min={1}
                max={MAX_FRET - ROWS + 1}
                onChange={setStart}
                lessLabel="Towards the head"
                moreLabel="Towards the body"
              />
            </View>
            <Text style={{ fontSize: TYPE.small, color: colors.neutral500, textAlign: 'center', paddingHorizontal: 20, paddingTop: 10 }}>
              Tap above a string for open or not played.{capo > 0 ? ' Frets are counted from the capo.' : ''}
            </Text>
            {shape && (
              <TouchableOpacity onPress={onDelete} accessibilityRole="button" style={{ height: 44, paddingHorizontal: 20, justifyContent: 'center' }}>
                <Text style={{ fontSize: TYPE.body, color: colors.danger }}>Delete shape</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

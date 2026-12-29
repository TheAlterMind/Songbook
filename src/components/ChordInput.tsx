import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import { Text, TextInput } from './Typography';
import { useTheme } from '../theme/ThemeContext';
import { TYPE } from '../theme/tokens';
import { isBracketChord } from '../utils/chords';

type Props = {
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  minHeight?: number;
};

const BRACKET = /(\[[^\[\]\s][^\[\]]*\])/g;
const PAD = 10;

/**
 * The lyrics field, with every [chord] drawn in the accent colour as you type.
 * Phone: the input's own styled children. Web and desktop do not support that, so the same text is drawn
 * behind a transparent input that sits exactly over it (the input grows with the text, so they never scroll apart).
 */
export default function ChordInput({ value, onChangeText, placeholder, minHeight = 160 }: Props) {
  const { colors, radius } = useTheme();
  const [textH, setTextH] = useState(0);

  const lineHeight = Math.round(TYPE.body * 1.4);
  const base = { fontSize: TYPE.body, lineHeight, color: colors.text };
  const frame = {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.md,
  };

  const parts = value.split(BRACKET).map((s, i) =>
    i % 2 === 1 && isBracketChord(s.slice(1, -1)) ? (
      <Text key={i} style={{ color: colors.accent, fontWeight: '600' }}>
        {s}
      </Text>
    ) : (
      s
    )
  );

  if (Platform.OS !== 'web') {
    return (
      <TextInput accessibilityLabel="Lyrics"
        onChangeText={onChangeText}
        multiline
        placeholder={placeholder}
        placeholderTextColor={colors.neutral500}
        cursorColor={colors.accent}
        style={[frame, base, { padding: PAD, minHeight, textAlignVertical: 'top' }]}
      >
        {parts}
      </TextInput>
    );
  }

  const height = Math.max(minHeight, textH + PAD * 2 + 2);
  return (
    <View style={[frame, { height }]}>
      <Text
        pointerEvents="none"
        onLayout={(e) => setTextH(e.nativeEvent.layout.height)}
        style={[base, { position: 'absolute', top: 0, left: 0, right: 0, padding: PAD }]}
      >
        {parts}
        {'​'}
      </Text>
      <TextInput accessibilityLabel="Lyrics"
        value={value}
        onChangeText={onChangeText}
        multiline
        scrollEnabled={false}
        placeholder={placeholder}
        placeholderTextColor={colors.neutral500}
        style={[
          base,
          { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, padding: PAD, color: 'transparent', caretColor: colors.text, textAlignVertical: 'top' } as any,
        ]}
      />
    </View>
  );
}

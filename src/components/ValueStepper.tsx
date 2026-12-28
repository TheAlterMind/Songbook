import React from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from './Typography';
import { useTheme } from '../theme/ThemeContext';
import { TYPE } from '../theme/tokens';

type Props = {
  label: string;
  /** What the value reads as, such as "+2". */
  shown: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  lessLabel: string;
  moreLabel: string;
};

/** A named number between a minus and a plus button. The number is in the accent colour when it is not 0. */
export default function ValueStepper({ label, shown, value, min, max, onChange, lessLabel, moreLabel }: Props) {
  const { colors } = useTheme();
  const button = (by: -1 | 1, sign: string, name: string) => {
    const off = by < 0 ? value <= min : value >= max;
    return (
      <TouchableOpacity
        onPress={() => onChange(value + by)}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={name}
        style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}
      >
        <Text style={{ color: colors.accent, fontSize: TYPE.title, fontWeight: '500' }}>{sign}</Text>
      </TouchableOpacity>
    );
  };
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, borderColor: colors.divider }}>
      {button(-1, '\u2212', lessLabel)}
      <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }} accessible accessibilityLabel={`${label} ${shown}`}>
        <Text numberOfLines={1} style={{ fontSize: TYPE.small, color: colors.neutral500 }}>{label}</Text>
        <Text numberOfLines={1} style={{ fontSize: TYPE.label, fontWeight: '600', color: value ? colors.accent : colors.text }}>{shown}</Text>
      </View>
      {button(1, '+', moreLabel)}
    </View>
  );
}

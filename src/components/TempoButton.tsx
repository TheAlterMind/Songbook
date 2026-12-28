import React, { useEffect, useState } from 'react';
import { TouchableOpacity } from 'react-native';
import { Text } from './Typography';
import { MetronomeIcon } from './Icons';
import { useTheme } from '../theme/ThemeContext';
import { TYPE, ICON } from '../theme/tokens';
import { useClickEngine } from '../tools/useClickEngine';

/** A song's tempo. Tapping it starts and stops an even click (no bar accent), without leaving the lyrics. */
export default function TempoButton({ bpm, onPress }: { bpm: number; onPress?: () => void }) {
  const { colors } = useTheme();
  const [running, setRunning] = useState(false);
  const engine = useClickEngine(() => {}, () => setRunning(false));

  // The tempo was edited while it was clicking.
  useEffect(() => {
    engine.update(bpm, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bpm]);

  const toggle = () => {
    onPress?.();
    if (running) engine.stop();
    else engine.start(bpm, 1);
    setRunning(!running);
  };

  const color = running ? colors.accent100 : colors.accent;
  return (
    <TouchableOpacity
      onPress={toggle}
      disabled={!engine.available}
      accessibilityRole="button"
      accessibilityLabel={`${running ? 'Stop' : 'Start'} the click, ${bpm} beats per minute`}
      style={{
        height: 46,
        paddingHorizontal: 10,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: running ? colors.accent : colors.divider,
        backgroundColor: running ? colors.accent : 'transparent',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
      }}
    >
      <MetronomeIcon color={color} size={ICON.inline} />
      <Text style={{ fontSize: TYPE.label, fontWeight: '600', color }}>{bpm}</Text>
    </TouchableOpacity>
  );
}

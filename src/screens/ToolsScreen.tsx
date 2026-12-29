import React, { useEffect, useState } from 'react';
import { View, ScrollView, TouchableOpacity } from 'react-native';
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { Text } from '../components/Typography';
import { BackChevronIcon } from '../components/Icons';
import { useTheme } from '../theme/ThemeContext';
import { TYPE, LAYOUT } from '../theme/tokens';
import { useTabBarSpace } from '../components/TabBar';
import Metronome from '../tools/Metronome';
import Tuner from '../tools/Tuner';

type Tool = 'metronome' | 'tuner';

/**
 * Tools for practice: a metronome and a tuner. The three dots in the bottom menu pick which one to show, and the
 * back arrow returns to the screen it was opened from. The metronome keeps ticking while
 * you move to another screen to read lyrics (see MetronomeContext); the tuner lets go of the microphone as soon as you leave it.
 * The metronome fills the space between the top row and the bottom menu; the tuner scrolls if a screen is too short.
 */
export default function ToolsScreen() {
  const { colors } = useTheme();
  const tabSpace = useTabBarSpace();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const [tool, setTool] = useState<Tool>('metronome');
  const focused = useIsFocused();

  // The bottom menu opens this screen with the tool to show.
  useEffect(() => {
    if (route.params?.tool === 'metronome' || route.params?.tool === 'tuner') setTool(route.params.tool);
  }, [route.params?.tool]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ marginTop: LAYOUT.top + 8, paddingHorizontal: 18, marginBottom: tool === 'metronome' ? 24 : 72 }}>
        <TouchableOpacity
          onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Library'))}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={{ flexDirection: 'row', alignItems: 'center', height: 48, gap: 6, alignSelf: 'flex-start' }}
        >
          <BackChevronIcon color={colors.accent} size={22} />
          <Text style={{ fontSize: TYPE.title, fontWeight: '500', color: colors.text }}>{tool === 'metronome' ? 'Metronome' : 'Tuner'}</Text>
        </TouchableOpacity>
      </View>
      {/* The bottom padding keeps the tool clear of the menu. */}
      <View style={{ flex: 1, paddingHorizontal: 18, paddingBottom: tabSpace + 16 }}>
        {tool === 'metronome' ? (
          <Metronome />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
            <Tuner active={focused} />
          </ScrollView>
        )}
      </View>
    </View>
  );
}

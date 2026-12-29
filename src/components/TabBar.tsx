import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, View, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StackActions } from '@react-navigation/native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useTheme } from '../theme/ThemeContext';
import { ICON, LAYOUT, TYPE } from '../theme/tokens';
import { CollectionsTabIcon, DiceIcon, LibraryTabIcon, MetronomeIcon, MoreIcon, PlusIcon, SettingsTabIcon, TunerIcon } from './Icons';
import EdgePress from './EdgePress';
import { Text } from './Typography';
import { getAllSongs } from '../db/Database';
import { notify, errorText } from '../utils/notify';

const ADD_SIZE = 60; // the button rises above the bar and ends 4px above its bottom edge
const ADD_TOP = 4; // no ring: the bar and the page behind it are different shades, so a ring in either would show as a notch

/**
 * The height the bottom menu takes, including the part where the + button rises. The menu floats over the screens
 * (so songs show beside the button); a screen with a list or scroll view adds this to its bottom padding.
 */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return LAYOUT.tabProtrude + LAYOUT.tabBar + insets.bottom;
}

type Main = 'Library' | 'Collections';
type More = 'tuner' | 'metronome' | 'Settings';

/** What the tab navigator is told to show for each item of the three-dot menu. */
const moreTarget = (id: More) => (id === 'Settings' ? { screen: 'Settings' } : { screen: 'Tools', params: { tool: id } });

/** Goes to List or Collections and closes whatever was opened on top of them. `root` is the app's stack. */
function openMain(root: any, name: Main) {
  root.dispatch(StackActions.popToTop());
  root.navigate('Tabs', { screen: name });
}

/** The bottom menu under List, Collections, the tools and Settings. */
export default function TabBar({ state, navigation }: BottomTabBarProps) {
  const nav = navigation as any;
  const root = nav.getParent();
  // Opened from a song, these screens lie on top of it (see SongTabBar).
  const onTop = () => root.getState().index > 0;
  const current = state.routes[state.index];
  return (
    <BottomMenu
      here={current?.name === 'Tools' ? ((current.params as any)?.tool ?? 'metronome') : current?.name}
      onMain={(name) => (onTop() ? openMain(root, name) : nav.navigate(name))}
      onMore={(id) => {
        const { screen, params } = moreTarget(id) as { screen: string; params?: object };
        nav.navigate(screen, params);
      }}
      onSong={(songId) => {
        if (onTop()) root.dispatch(StackActions.popToTop());
        root.navigate('Detail', { songId });
      }}
      onAdd={() => root.navigate('WebSearch', { query: '' })}
    />
  );
}

/**
 * The same menu on a song. The tools and Settings open on top of the song, so Back returns to it at the same place.
 * `navigation` is the song screen's own. `onUse` is called before anything opens.
 */
export function SongTabBar({ navigation, songId, onUse }: { navigation: any; songId: number; onUse: () => void }) {
  return (
    <BottomMenu
      onUse={onUse}
      notSong={songId}
      onMain={(name) => openMain(navigation, name)}
      onMore={(id) => navigation.push('Tabs', moreTarget(id))}
      onSong={(id) => navigation.replace('Detail', { songId: id })}
      onAdd={() => navigation.navigate('WebSearch', { query: '' })}
    />
  );
}

type BottomMenuProps = {
  here?: string; // the current item, drawn in the accent colour
  notSong?: number; // the dice does not pick this one
  onUse?: () => void;
  onMain: (name: Main) => void;
  onMore: (id: More) => void;
  onSong: (songId: number) => void;
  onAdd: () => void;
};

/**
 * The bottom menu: List, Collections, a + button that rises a little above the bar, a dice, and three dots.
 * List and Collections are screens; + opens Find lyrics and the dice opens a random song. The dots open a small menu
 * with what is needed less often: the tuner, the metronome and Settings. Google Drive syncs by itself (see sync/AutoSync) and signing in
 * lives in Settings.
 */
function BottomMenu({ here, notSong, onUse, onMain, onMore, onSong, onAdd }: BottomMenuProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  // The Back key closes the menu before it leaves the screen.
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [open]);

  const more: { id: More; label: string; Icon: typeof TunerIcon }[] = [
    { id: 'tuner', label: 'Tuner', Icon: TunerIcon },
    { id: 'metronome', label: 'Metronome', Icon: MetronomeIcon },
    { id: 'Settings', label: 'Settings', Icon: SettingsTabIcon },
  ];
  const inMore = more.some((m) => m.id === here);

  // The dice: opens a song picked at random from the whole library.
  const pickRandomSong = async () => {
    setOpen(false);
    onUse?.();
    try {
      const songs = await getAllSongs();
      if (songs.length === 0) {
        notify('No songs yet', 'Add a song first, then the dice can pick one for you.');
        return;
      }
      const others = songs.filter((s) => s.id !== notSong);
      if (others.length === 0) {
        notify('Only one song', 'Add another song and the dice can pick between them.');
        return;
      }
      onSong(others[Math.floor(Math.random() * others.length)].id!);
    } catch (e) {
      notify("Couldn't pick a song", errorText(e));
    }
  };

  const screenTab = (name: Main, label: string, Icon: typeof LibraryTabIcon) => {
    const focused = here === name;
    return (
      <TouchableOpacity
        style={styles.slot}
        onPress={() => {
          setOpen(false);
          onUse?.();
          if (!focused) onMain(name);
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
      >
        <Icon color={focused ? colors.accent : colors.neutral500} size={ICON.tab} />
      </TouchableOpacity>
    );
  };

  return (
    // The transparent top part leaves room for the + button, and keeps its whole area tappable.
    // Absolute, so the navigator reserves no room for it: the screens run to the bottom edge and the list shows
    // through the transparent part beside the + button. Screens add useTabBarSpace to their bottom padding.
    <>
    {open && (
      <>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <View
          style={[styles.menu, { bottom: LAYOUT.tabProtrude + LAYOUT.tabBar + insets.bottom + 4, backgroundColor: colors.surface, borderColor: colors.divider }]}
        >
          {more.map(({ id, label, Icon }) => {
            const color = id === here ? colors.accent : colors.text;
            return (
              <TouchableOpacity
                key={id}
                onPress={() => {
                  setOpen(false);
                  onMore(id);
                }}
                accessibilityRole="button"
                accessibilityLabel={label}
                aria-selected={id === here}
                style={styles.menuItem}
              >
                <Icon color={color} size={ICON.tab} />
                <Text style={{ fontSize: TYPE.body, color }}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </>
    )}
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: LAYOUT.tabProtrude + LAYOUT.tabBar + insets.bottom }}
    >
      <View style={[styles.bar, { height: LAYOUT.tabBar + insets.bottom, backgroundColor: colors.menuBg, borderTopWidth: 1, borderTopColor: colors.well }]} />
      <View style={[styles.row, { top: LAYOUT.tabProtrude, height: LAYOUT.tabBar }]}>
        <EdgePress />
        {screenTab('Library', 'List', LibraryTabIcon)}
        {screenTab('Collections', 'Collections', CollectionsTabIcon)}
        <View style={styles.slot} />
        <TouchableOpacity style={styles.slot} onPress={pickRandomSong} accessibilityRole="button" accessibilityLabel="Random song">
          <DiceIcon color={colors.neutral500} size={ICON.tab} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.slot}
          onPress={() => {
            onUse?.();
            setOpen((o) => !o);
          }}
          accessibilityRole="button"
          accessibilityLabel="Tools and settings"
          aria-expanded={open}
        >
          <View style={{ transform: [{ rotate: '90deg' }] }}>
            <MoreIcon color={open || inMore ? colors.accent : colors.neutral500} size={ICON.tab} />
          </View>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        onPress={() => {
          setOpen(false);
          onUse?.();
          onAdd();
        }}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Add song"
        style={[styles.add, { backgroundColor: colors.accent, marginLeft: -ADD_SIZE / 2 }]}
      >
        <PlusIcon color={colors.accent100} size={ICON.button + 10} />
      </TouchableOpacity>
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  row: { position: 'absolute', left: 0, right: 0, flexDirection: 'row' },
  menu: {
    position: 'absolute',
    right: 10,
    minWidth: 180,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 6,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  menuItem: { height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  add: {
    position: 'absolute',
    top: ADD_TOP,
    left: '50%',
    width: ADD_SIZE,
    height: ADD_SIZE,
    borderRadius: ADD_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

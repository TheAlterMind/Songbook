import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, TouchableOpacity, ScrollView, Pressable, StyleSheet, BackHandler, Animated, StatusBar, GestureResponderEvent } from 'react-native';
import { Text } from '../components/Typography';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useTheme } from '../theme/ThemeContext';
import { TYPE, ICON, LAYOUT } from '../theme/tokens';
import { getSong, setShapes, setTransposeAndCapo, Song } from '../db/Database';
import { deleteWithUndo } from '../utils/undoDelete';
import { markOpened } from '../utils/lastOpened';
import { getSongView, saveSongView } from '../utils/songView';
import { tempoOf } from '../utils/tempo';
import { hasSeenHint, markHintSeen } from '../utils/hints';
import { useToast } from '../components/Toast';
import { confirmThen, notify, errorText } from '../utils/notify';
import { Switch } from '../components/Controls';
import TempoButton from '../components/TempoButton';
import ChordLine from '../components/ChordLine';
import ChordPanel from '../components/ChordPanel';
import ShapeEditor from '../components/ShapeEditor';
import { SongTabBar } from '../components/TabBar';
import ValueStepper from '../components/ValueStepper';
import { hasInlineChords, inlineLine } from '../utils/chords';
import { chordsIn, chordsOfSong, Shape, usesGermanNames } from '../utils/fingering';
import { changeShape } from '../utils/ownShapes';
import { MAX_CAPO, MAX_TRANSPOSE, stepsOf, transposeLines } from '../utils/transpose';
import { shareChoices } from '../share/share';
import { sheetHtml, sheetOf, sheetText } from '../share/sheet';
import { LyricFollower, sungText } from '../listen/follow';
import { languageOf } from '../listen/language';
import { canListen, useListening } from '../listen/useListening';
import { BackChevronIcon, MicIcon, MoreIcon, FullscreenIcon, ExitFullscreenIcon } from '../components/Icons';

export default function DetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { songId, queue, startFull, startListening } = route.params as {
    songId: number;
    queue?: number[];
    startFull?: boolean;
    startListening?: boolean;
  };
  const insets = useSafeAreaInsets();
  const { colors, radius, settings } = useTheme();
  const menuHeight = LAYOUT.tabBar + insets.bottom; // the bottom menu, there except in full screen
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareMenu, setShareMenu] = useState(false); // the menu shows the ways to share
  const { showUndo, showMessage } = useToast();
  const [song, setSong] = useState<Song | null>(null);
  const [fontSize, setFontSize] = useState(settings.defaultFontSize);
  const [chordsOn, setChordsOn] = useState(settings.defaultChordsOn);

  useFocusEffect(
    useCallback(() => {
      // The song shows once its own text size and chord choice are known, so it does not jump.
      Promise.all([getSong(songId), getSongView(songId)]).then(([s, view]) => {
        if (view.fontSize) setFontSize(view.fontSize);
        if (view.chordsOn !== undefined) setChordsOn(view.chordsOn);
        setSong(s);
      });
      markOpened(songId);
    }, [songId])
  );

  const changeFontSize = (by: number) => {
    const next = Math.max(16, Math.min(36, fontSize + by));
    setFontSize(next);
    setChord(null);
    saveSongView(songId, { fontSize: next });
  };
  const changeChords = (on: boolean) => {
    setChordsOn(on);
    setChord(null);
    saveSongView(songId, { chordsOn: on });
  };

  // Keep the screen on while this song is on screen, if asked to.
  useFocusEffect(
    useCallback(() => {
      if (!settings.keepAwake) return;
      activateKeepAwakeAsync('song').catch(() => {});
      return () => {
        deactivateKeepAwake('song').catch(() => {});
      };
    }, [settings.keepAwake])
  );

  // Full screen: only the lyrics. The Back key leaves it before it leaves the song.
  const [full, setFull] = useState(!!startFull);

  // The chord whose fingering is shown, null when the panel is closed. Any tap that is not on a chord closes it.
  const [chord, setChord] = useState<string | null>(null);
  // The shape being made or changed, null when the editor is closed.
  const [editing, setEditing] = useState<{ chord: string; shape: Shape | null } | null>(null);

  // The Back key closes the menu, then the chord panel, then full screen, instead of leaving the song.
  useEffect(() => {
    if (!menuOpen && !full && !chord) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpen) setMenuOpen(false);
      else if (chord) setChord(null);
      else setFull(false);
      return true;
    });
    return () => sub.remove();
  }, [menuOpen, full, chord]);

  // Double tap on the lyrics moves by two thirds of the screen: the upper half goes back, the lower half goes forward.
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const viewH = useRef(0);
  const areaRef = useRef<View>(null);
  // The position bar: its height and travel come from how much of the song fits on screen.
  const contentH = useRef(0);
  const scrollAnim = useRef(new Animated.Value(0)).current;
  const ratio = useRef(new Animated.Value(1)).current;
  const [thumbH, setThumbH] = useState(0);
  const [scrollable, setScrollable] = useState(false);
  const syncThumb = () => {
    const v = viewH.current;
    const c = contentH.current;
    if (v <= 0 || c <= v + 1) {
      setScrollable(false);
      return;
    }
    ratio.setValue(v / c);
    setThumbH(Math.max(24, (v * v) / c));
    setScrollable(true);
  };
  const lastTap = useRef(0);
  // A one-time note about double-tap paging. It goes when it is used, dismissed, or after a few seconds.
  const [pagingHint, setPagingHint] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    hasSeenHint('song-paging').then((seen) => {
      if (seen) return;
      setPagingHint(true);
      timer = setTimeout(() => {
        setPagingHint(false);
        markHintSeen('song-paging');
      }, 9000);
    });
    return () => timer && clearTimeout(timer);
  }, []);
  const dismissPagingHint = () => {
    setPagingHint(false);
    markHintSeen('song-paging');
  };

  const onLyricsTap = (e: GestureResponderEvent) => {
    setChord(null);
    const now = Date.now();
    if (now - lastTap.current > 320) {
      lastTap.current = now;
      return;
    }
    lastTap.current = 0;
    if (pagingHint) dismissPagingHint();
    // locationY is relative to whichever line was touched, so compare the screen position instead.
    const pageY = e.nativeEvent.pageY;
    const scrollTo = (back: boolean) => {
      handUntil.current = Date.now() + 4000;
      const page = Math.max(100, (viewH.current * 2) / 3); // a third of what was on screen stays, so the place is easy to find
      const y = Math.max(0, Math.min(scrollY.current + (back ? -page : page), Math.max(0, contentH.current - viewH.current)));
      byHand.current = false;
      followScreen(y);
      scrollRef.current?.scrollTo({ y, animated: true });
    };
    if (!areaRef.current) return scrollTo(false);
    areaRef.current.measureInWindow((_x, top, _w, height) => scrollTo(pageY < top + height / 2));
  };

  // Moved to the key asked for, then down by the capo: the chords shown are the shapes to play.
  const transpose = stepsOf(song?.transpose, -MAX_TRANSPOSE, MAX_TRANSPOSE);
  const capo = stepsOf(song?.capo, 0, MAX_CAPO);
  const written = useMemo(() => (song?.lines ?? []).map(inlineLine), [song?.lines]);
  const shownLines = useMemo(() => transposeLines(written, transpose - capo), [written, transpose, capo]);

  const songChords = useMemo(() => chordsOfSong(shownLines), [shownLines]);

  // Following the singing: the line being sung is marked and kept in the upper part of the screen.
  const sung = useMemo(() => written.map(sungText), [written]);
  const follower = useMemo(() => new LyricFollower(written), [written]);
  const language = useMemo(() => languageOf(song?.language, sung.join(' ')), [song?.language, sung]);
  const phrases = useMemo(() => [...new Set(sung.filter(Boolean))].slice(0, 100), [sung]);
  const [sungLine, setSungLine] = useState(-1);
  const lyricsTop = useRef(0);
  const lineTops = useRef<number[]>([]);
  // After a scroll by hand the lyrics stay where they were put for a moment.
  const handUntil = useRef(0);
  const scrolledByHand = () => {
    handUntil.current = Date.now() + 4000;
    byHand.current = true;
  };
  // Where the player scrolls to is a clue to what is sung next.
  const byHand = useRef(false);
  const followScreen = (y = scrollY.current) => {
    const tops = lineTops.current.slice(0, written.length);
    const from = y - lyricsTop.current;
    const first = tops.findIndex((t) => t >= from - 4);
    let last = tops.length - 1;
    while (last > first && tops[last] > from + viewH.current - 20) last--;
    if (first >= 0) follower.lookAt(first, last);
  };
  const listening = useListening({
    language,
    phrases,
    onHeard: (guesses, final) => {
      const line = follower.hear(guesses, final);
      if (line >= 0) setSungLine(line);
    },
  });
  const listenOn = listening.status !== 'off';
  useEffect(() => {
    const top = lineTops.current[sungLine];
    if (!listenOn || top === undefined || Date.now() < handUntil.current) return;
    const y = lyricsTop.current + top - viewH.current * 0.3;
    byHand.current = false;
    scrollRef.current?.scrollTo({ y: Math.max(0, Math.min(y, contentH.current - viewH.current)), animated: true });
  }, [sungLine, listenOn]);
  useEffect(() => {
    if (!listenOn) setSungLine(-1);
  }, [listenOn]);
  // Listening goes on into the next song of a collection, and ends when another screen opens.
  const wantsListening = useRef(!!startListening);
  useEffect(() => {
    if (!song || !wantsListening.current) return;
    wantsListening.current = false;
    if (canListen && follower.hasWords) listening.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song]);
  useFocusEffect(useCallback(() => listening.stop, [listening.stop]));
  // Nobody touches the screen while playing, so it must not go dark.
  useEffect(() => {
    if (!listenOn) return;
    activateKeepAwakeAsync('listening').catch(() => {});
    return () => {
      deactivateKeepAwake('listening').catch(() => {});
    };
  }, [listenOn]);

  if (!song) return null;

  const hasChords = hasInlineChords(written.map((text) => ({ text })));
  const changeKey = (nextTranspose: number, nextCapo: number) => {
    setChord(null);
    setSong({ ...song, transpose: nextTranspose, capo: nextCapo });
    setTransposeAndCapo(songId, nextTranspose, nextCapo).catch((e) => notify('Could not save the key', errorText(e)));
  };

  const saveShape = (next: Shape | null) => {
    if (!editing) return;
    const shapes = changeShape(song.shapes ?? {}, editing.chord, editing.shape, next);
    setEditing(null);
    setSong({ ...song, shapes });
    setShapes(songId, shapes).catch((e) => notify('Could not save the shape', errorText(e)));
  };

  // Not in full screen: there a double tap turns the page, and must not open anything.
  const tapChord = (tapped: string) => setChord((open) => (open === tapped || !chordsIn(tapped).length ? null : tapped));
  // The empty space around the controls closes the chord's shapes too, as a tap on the lyrics does.
  const closesChord = { onStartShouldSetResponder: () => !!chord, onResponderRelease: () => setChord(null) };

  // Opened from a collection: Previous and Next walk through it in order. Replacing the screen keeps Back
  // returning to the collection instead of piling up one screen per song.
  const place = queue ? queue.indexOf(songId) : -1;
  const hasQueue = !!queue && queue.length > 1 && place >= 0;
  const tempo = tempoOf(song.tempo);
  // With a tempo beside them the size buttons are narrower, so all three controls fit on a small phone.
  const sizeBtn = [styles.sizeBtn, tempo != null && { width: 56 }];
  const go = (by: -1 | 1) => {
    if (!queue) return;
    const next = queue[place + by];
    if (next != null) navigation.replace('Detail', { songId: next, queue, startFull: full, startListening: listenOn });
  };

  const onDelete = () => {
    setMenuOpen(false);
    confirmThen(`Delete "${song.title}"?`, 'It is also removed from your collections.', 'Delete', () => {
      deleteWithUndo(song, showUndo)
        .then(() => navigation.goBack())
        .catch((e) => notify('Could not delete', errorText(e)));
    });
  };

  type Item = { label: string; run: () => void; danger?: boolean; stay?: boolean };
  // What is handed over is the song as it is on screen: its key, its capo, chords on or off.
  const sheet = () => sheetOf(song, chordsOn);
  const shareItems: Item[] = shareChoices({ name: song.title, text: () => sheetText(sheet()), html: () => sheetHtml(sheet()) }, showMessage);
  const items: Item[] = shareMenu ? shareItems : [
    { label: 'Edit', run: () => navigation.navigate('Edit', { songId }) },
    { label: 'Add to collection', run: () => navigation.navigate('AddToCollection', { songId }) },
    { label: 'Change cover', run: () => navigation.navigate('CoverPicker', { songId }) },
    { label: 'Share or print', stay: true, run: () => setShareMenu(true) },
    { label: 'Delete', danger: true, run: onDelete },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar hidden={full} />
      {!full && (
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button"
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityLabel="Back"
          style={styles.iconBtn}
        >
          <BackChevronIcon color={colors.text} size={ICON.button} />
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={() => navigation.goBack()} style={{ flex: 1, minWidth: 0, paddingVertical: 6 }}>
          <Text style={{ fontSize: TYPE.title, fontWeight: '500', color: colors.text }} numberOfLines={1}>
            {song.title}
          </Text>
        </TouchableOpacity>
        {canListen && follower.hasWords && (
          <TouchableOpacity
            onPress={() => {
              setChord(null);
              if (listenOn) listening.stop();
              else {
                followScreen();
                listening.start();
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={listenOn ? 'Stop following my singing' : 'Follow my singing'}
            style={[styles.iconBtn, listenOn && { backgroundColor: colors.accent }]}
          >
            <MicIcon color={listenOn ? colors.accent100 : colors.accent} size={ICON.button} />
          </TouchableOpacity>
        )}
        <TouchableOpacity accessibilityRole="button" onPress={() => {
            setChord(null);
            setFull(true);
          }} accessibilityLabel="Full screen" style={styles.iconBtn}>
          <FullscreenIcon color={colors.accent} size={ICON.button} />
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={() => {
            setChord(null);
            setShareMenu(false);
            setMenuOpen((o) => !o);
          }} accessibilityLabel="More" style={styles.iconBtn}>
          <MoreIcon color={colors.accent} size={ICON.button} />
        </TouchableOpacity>
      </View>
      )}

      <View
        ref={areaRef}
        style={{ flex: 1 }}
        onLayout={(e) => {
          viewH.current = e.nativeEvent.layout.height;
          syncThumb();
        }}
      >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: full ? LAYOUT.top + LAYOUT.iconButton + 4 : 0, paddingBottom: 80, flexGrow: 1 }}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
          scrollAnim.setValue(scrollY.current);
        }}
        onContentSizeChange={(_w, h) => {
          contentH.current = h;
          syncThumb();
        }}
        onScrollBeginDrag={scrolledByHand}
        onScrollEndDrag={() => followScreen()}
        onMomentumScrollEnd={() => {
          // Scrolling that follows the singing ends here too, and says nothing new.
          if (byHand.current) followScreen();
          byHand.current = false;
        }}
        scrollEventThrottle={16}
      >
        {/* The controls are the first thing in the scroll: they are there when you open the song, and they
            move out of the way while you read. */}
        {/* Hidden, not removed, in full screen, so a click that is running carries on. */}
        <View {...closesChord} style={[styles.toolbar, full && { display: 'none' }]}>
          <View style={[styles.sizeGroup, { borderColor: colors.divider }]}>
            <TouchableOpacity accessibilityRole="button"
              onPress={() => changeFontSize(-2)}
              accessibilityLabel="Smaller text"
              style={sizeBtn}
            >
              <Text style={{ color: colors.accent, fontSize: TYPE.small, fontWeight: '600' }}>A</Text>
            </TouchableOpacity>
            <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: colors.divider }} />
            <TouchableOpacity accessibilityRole="button"
              onPress={() => changeFontSize(2)}
              accessibilityLabel="Larger text"
              style={sizeBtn}
            >
              <Text style={{ color: colors.accent, fontSize: TYPE.title, fontWeight: '600' }}>A</Text>
            </TouchableOpacity>
          </View>
          {tempo != null && <TempoButton bpm={tempo} onPress={() => setChord(null)} />}
          {hasChords && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={{ fontSize: TYPE.label, color: colors.text }}>Chords</Text>
              <Switch label="Chords" value={chordsOn} onChange={changeChords} />
            </View>
          )}
        </View>
        {hasChords && chordsOn && (
          <View {...closesChord} style={[styles.keyRow, full && { display: 'none' }]}>
            <ValueStepper
              label="Key"
              shown={transpose > 0 ? `+${transpose}` : transpose < 0 ? `\u2212${-transpose}` : '0'}
              value={transpose}
              min={-MAX_TRANSPOSE}
              max={MAX_TRANSPOSE}
              onChange={(v) => changeKey(v, capo)}
              lessLabel="Key down a semitone"
              moreLabel="Key up a semitone"
            />
            <ValueStepper
              label="Capo"
              shown={capo ? String(capo) : 'None'}
              value={capo}
              min={0}
              max={MAX_CAPO}
              onChange={(v) => changeKey(transpose, v)}
              lessLabel="Capo down a fret"
              moreLabel="Capo up a fret"
            />
          </View>
        )}
        {/* The controls are hidden in full screen, but the capo still has to go on the right fret. */}
        {full && hasChords && chordsOn && capo > 0 && (
          <Text style={{ fontSize: TYPE.label, color: colors.neutral500, marginBottom: 8 }}>Capo {capo}</Text>
        )}

        <Pressable
          // Not one big button: a screen reader reads the lines one by one.
          accessible={false}
          onPress={onLyricsTap}
          onLayout={(e) => {
            lyricsTop.current = e.nativeEvent.layout.y;
          }}
          // Out to the screen's edges and the end of the page, so a tap in the margin counts as well.
          style={{ flexGrow: 1, marginHorizontal: -20, paddingHorizontal: 20, marginBottom: -80, paddingBottom: 80 }}
        >
          {shownLines.map((line, i) => (
            // A chord sits right on the line it belongs to; the space between lines separates the lines.
            <View
              key={i}
              onLayout={(e) => {
                lineTops.current[i] = e.nativeEvent.layout.y;
              }}
              style={{ marginBottom: 8 }}
            >
              {listenOn && i === sungLine && <View style={[styles.sungMark, { backgroundColor: colors.accent }]} />}
              {/* Light text on a dark page: a little more leading and tracking than the default. */}
              <ChordLine text={line} fontSize={fontSize} textColor={colors.text} chordColor={colors.accent} showChords={chordsOn} onChord={full ? undefined : tapChord} />
            </View>
          ))}
        </Pressable>
      </ScrollView>
      {/* Where you are in the song: a thin bar on the right edge, only when the song is longer than the screen. */}
      {scrollable && (
        <View pointerEvents="none" style={styles.thumbTrack}>
          <Animated.View
            style={{
              width: 3,
              borderRadius: 2,
              height: thumbH,
              backgroundColor: colors.neutral500,
              opacity: 0.6,
              transform: [{ translateY: Animated.multiply(scrollAnim, ratio) }],
            }}
          />
        </View>
      )}
      </View>

      {pagingHint && !listenOn && !chord && (
        <TouchableOpacity accessibilityRole="button"
          onPress={dismissPagingHint}
          activeOpacity={0.9}
          style={[styles.pagingHint, { backgroundColor: colors.surface, borderColor: colors.divider, bottom: (full ? Math.max(insets.bottom, 12) : menuHeight + LAYOUT.tabProtrude) + 12 + (hasQueue ? 62 : 0) }]}
        >
          <Text style={{ fontSize: TYPE.small, lineHeight: TYPE.small * 1.5, color: colors.text, textAlign: 'center' }}>
            Double-tap the lower half to scroll down, the upper half to go back up.
          </Text>
        </TouchableOpacity>
      )}

      {full && (
        <TouchableOpacity accessibilityRole="button"
          onPress={() => setFull(false)}
          accessibilityLabel="Leave full screen"
          style={[styles.exitFull, { backgroundColor: colors.surface, top: LAYOUT.top }]}
        >
          <ExitFullscreenIcon color={colors.accent} size={ICON.button} />
        </TouchableOpacity>
      )}

      {chord && (
        <ChordPanel
          tapped={chord}
          german={usesGermanNames(songChords)}
          capo={capo}
          own={song.shapes ?? {}}
          onEdit={(name, shape) => setEditing({ chord: name, shape })}
          onClose={() => setChord(null)}
          // Clear of the + button, which rises above the bottom menu.
          bottom={hasQueue ? 10 : full ? Math.max(insets.bottom, 10) : LAYOUT.tabProtrude}
        />
      )}

      {editing && (
        <ShapeEditor
          chord={editing.chord}
          shape={editing.shape}
          capo={capo}
          onSave={saveShape}
          onDelete={() => saveShape(null)}
          onClose={() => setEditing(null)}
        />
      )}

      {/* In full screen the header is gone, so the bar also says which song this is. */}
      {hasQueue && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 20,
            paddingTop: 10,
            // The + button rises between Previous and Next, up to just under the count.
            paddingBottom: full ? Math.max(insets.bottom, 10) : 18,
            borderTopWidth: 1,
            borderTopColor: colors.divider,
            backgroundColor: colors.bg,
          }}
        >
          <TouchableOpacity accessibilityRole="button"
            onPress={() => go(-1)}
            disabled={place === 0}
            style={[styles.queueBtn, { borderColor: colors.divider, opacity: place === 0 ? 0.3 : 1 }]}
          >
            <Text style={{ color: colors.accent, fontSize: TYPE.body }}>Previous</Text>
          </TouchableOpacity>
          <View style={{ flexGrow: full ? 1.4 : 0, flexShrink: 1, flexBasis: full ? 0 : 54, alignItems: 'center' }}>
            {full && (
              <Text numberOfLines={1} style={{ fontSize: TYPE.small, color: colors.text }}>{song.title}</Text>
            )}
            <Text style={{ fontSize: TYPE.small, color: colors.neutral500, textAlign: 'center' }}>
              {place + 1} / {queue!.length}
            </Text>
          </View>
          <TouchableOpacity accessibilityRole="button"
            onPress={() => go(1)}
            disabled={place === queue!.length - 1}
            style={[styles.queueBtn, { borderColor: colors.divider, opacity: place === queue!.length - 1 ? 0.3 : 1 }]}
          >
            <Text style={{ color: colors.accent, fontSize: TYPE.body }}>Next</Text>
          </TouchableOpacity>
        </View>
      )}

      {!full && (
        <>
          <View style={{ height: menuHeight }} />
          <SongTabBar navigation={navigation} songId={songId} onUse={() => setChord(null)} />
        </>
      )}

      {menuOpen && (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
          <View style={[styles.menu, { backgroundColor: colors.surface, borderColor: colors.divider, borderRadius: radius.md }]}>
            {items.map((it) => (
              <TouchableOpacity accessibilityRole="button"
                key={it.label}
                onPress={() => {
                  if (!it.stay) setMenuOpen(false);
                  it.run();
                }}
                style={styles.menuItem}
              >
                <Text style={{ fontSize: TYPE.body, color: it.danger ? colors.danger : colors.text }}>{it.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Sitness .page-head: icon buttons sit edge to edge, their own padding gives the side margin.
  header: { paddingTop: LAYOUT.top, paddingHorizontal: 6, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 0 },
  iconBtn: { width: LAYOUT.iconButton, height: LAYOUT.iconButton, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  menu: {
    position: 'absolute',
    top: LAYOUT.top + LAYOUT.iconButton - 2,
    right: 10,
    borderWidth: 1,
    paddingVertical: 6,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  menuItem: { height: 44, paddingHorizontal: 16, justifyContent: 'center' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -20, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 18 },
  sungMark: { position: 'absolute', left: -11, top: 2, bottom: 2, width: 3, borderRadius: 2 },
  keyRow: { flexDirection: 'row', gap: 10, marginHorizontal: -20, paddingHorizontal: 20, paddingBottom: 18 },
  pagingHint: { position: 'absolute', left: 20, right: 20, borderWidth: 1, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16 },
  exitFull: {
    position: 'absolute',
    right: 12,
    width: LAYOUT.iconButton,
    height: LAYOUT.iconButton,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.85,
  },
  sizeGroup: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  sizeBtn: { width: 100, height: 44, alignItems: 'center', justifyContent: 'center' },
  thumbTrack: { position: 'absolute', right: 3, top: 0, bottom: 0, width: 3 },
  queueBtn: { flex: 1, height: 40, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

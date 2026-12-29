import React, { useCallback, useEffect, useState } from 'react';
import { View, FlatList, TouchableOpacity, Pressable, StyleSheet, BackHandler } from 'react-native';
import { Text, TextInput } from '../components/Typography';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { TYPE, ICON, LAYOUT } from '../theme/tokens';
import { getCollectionSongIds, getSongsByIds, getAllCollections, renameCollection, setCollectionOrder, setSongInCollection, Song } from '../db/Database';
import { BackChevronIcon, MoreIcon, PlusIcon } from '../components/Icons';
import { useToast } from '../components/Toast';
import { confirmThen, errorText, notify } from '../utils/notify';
import { deleteCollectionWithUndo } from '../utils/undoDelete';
import { getSongView } from '../utils/songView';
import { shareChoices } from '../share/share';
import { setHtml, setText, Sheet, sheetOf } from '../share/sheet';
import { onLibraryChanged } from '../utils/libraryEvents';

export default function CollectionDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { collectionId } = route.params;
  const { colors, radius, settings } = useTheme();
  const [songs, setSongs] = useState<Song[]>([]);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false); // each row shows its move and remove buttons
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareMenu, setShareMenu] = useState(false); // the menu shows the ways to share
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [newName, setNewName] = useState<string | null>(null); // the name being typed, null when not renaming
  const [loaded, setLoaded] = useState(false);
  const { showUndo, showMessage } = useToast();

  const load = useCallback(async () => {
    const ids = await getCollectionSongIds(collectionId);
    // getSongsByIds does not keep the order it is given, so put the songs back in the collection's order.
    const byId = new Map((await getSongsByIds(ids)).map((s) => [s.id as number, s]));
    setSongs(ids.map((id) => byId.get(id)).filter((s): s is Song => !!s));
    const cols = await getAllCollections();
    setName(cols.find((c) => c.id === collectionId)?.name || '');
    setLoaded(true);
  }, [collectionId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Reload when something changed elsewhere, such as Undo on a song deleted from here.
  useEffect(() => onLibraryChanged(load), [load]);

  // The Back key closes what is open on this screen before it leaves it.
  useEffect(() => {
    if (!menuOpen && !editing && newName === null) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpen) setMenuOpen(false);
      else if (newName !== null) setNewName(null);
      else setEditing(false);
      return true;
    });
    return () => sub.remove();
  }, [menuOpen, editing, newName]);

  const addSongs = () => navigation.navigate('AddSongs', { collectionId, name });

  const saveName = async () => {
    const next = (newName ?? '').trim();
    if (!next) return;
    try {
      await renameCollection(collectionId, next);
      setName(next);
      setNewName(null);
    } catch (e) {
      notify('Could not rename', errorText(e));
    }
  };

  const remove = async (song: Song) => {
    const order = songs.map((s) => s.id as number);
    const left = songs.filter((s) => s.id !== song.id);
    setSongs(left);
    if (left.length === 0) setEditing(false);
    try {
      await setSongInCollection(collectionId, song.id as number, false);
      showUndo(`Removed "${song.title}"`, async () => {
        // Back in, and back in its old place.
        await setSongInCollection(collectionId, song.id as number, true);
        const now = await getCollectionSongIds(collectionId);
        const rest = now.filter((id) => id !== song.id);
        rest.splice(Math.min(order.indexOf(song.id as number), rest.length), 0, song.id as number);
        await setCollectionOrder(collectionId, rest);
        load();
      });
    } catch (e) {
      notify('Could not remove the song', errorText(e));
      load();
    }
  };

  const onDelete = () =>
    confirmThen(`Delete "${name}"?`, 'Its songs stay in your library.', 'Delete', () => {
      deleteCollectionWithUndo({ id: collectionId, name }, showUndo)
        .then(() => navigation.goBack())
        .catch((e) => notify('Could not delete', errorText(e)));
    });

  type Item = { label: string; run: () => void; danger?: boolean; stay?: boolean };
  // Each song goes in as it is read on this device: its key, its capo, chords on or off.
  const openShare = async () => {
    const views = await Promise.all(songs.map((s) => getSongView(s.id as number)));
    setSheets(songs.map((s, i) => sheetOf(s, views[i].chordsOn ?? settings.defaultChordsOn)));
    setShareMenu(true);
  };
  const shareItems: Item[] = shareMenu ? shareChoices({ name, text: () => setText(name, sheets), html: () => setHtml(name, sheets) }, showMessage) : [];
  const menu: Item[] = shareMenu ? shareItems : [
    ...(songs.length > 0 ? [{ label: 'Reorder or remove songs', run: () => setEditing(true) }] : []),
    { label: 'Rename', run: () => setNewName(name) },
    ...(songs.length > 0 ? [{ label: 'Share or print', stay: true, run: openShare }] : []),
    { label: 'Delete collection', danger: true, run: onDelete },
  ];

  const queue = songs.map((s) => s.id as number);
  const open = (songId: number) => navigation.navigate('Detail', { songId, queue });

  const move = async (index: number, by: -1 | 1) => {
    const target = index + by;
    if (target < 0 || target >= songs.length) return;
    const next = [...songs];
    [next[index], next[target]] = [next[target], next[index]];
    setSongs(next); // Show the move at once; the save follows.
    try {
      await setCollectionOrder(collectionId, next.map((s) => s.id as number));
    } catch (e) {
      notify('Could not save the order', errorText(e));
      load();
    }
  };

  const textButton = (label: string, onPress: () => void) => (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
      <Text style={{ fontSize: TYPE.body, color: colors.accent }}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={{ paddingTop: LAYOUT.top, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center' }}>
        <TouchableOpacity accessibilityRole="button"
          onPress={() => navigation.goBack()}
          accessibilityLabel="Back"
          style={{ width: LAYOUT.iconButton, height: LAYOUT.iconButton, alignItems: 'center', justifyContent: 'center' }}
        >
          <BackChevronIcon color={colors.text} size={ICON.button} />
        </TouchableOpacity>
        <Text style={{ fontSize: TYPE.title, fontWeight: '500', color: colors.text, flex: 1 }} numberOfLines={1}>
          {name}
        </Text>
        {editing ? (
          textButton('Done', () => setEditing(false))
        ) : (
          <>
            {songs.length > 0 && textButton('Play', () => open(queue[0]))}
            <TouchableOpacity onPress={addSongs} accessibilityRole="button" accessibilityLabel="Add songs" style={styles.iconBtn}>
              <PlusIcon color={colors.accent} size={ICON.button} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => {
                setShareMenu(false);
                setMenuOpen(true);
              }} accessibilityRole="button" accessibilityLabel="More" style={styles.iconBtn}>
              <MoreIcon color={colors.accent} size={ICON.button} />
            </TouchableOpacity>
          </>
        )}
      </View>
      {newName !== null && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 20, paddingRight: 12, paddingTop: 10 }}>
          <TextInput
            autoFocus
            value={newName}
            onChangeText={setNewName}
            onSubmitEditing={saveName}
            returnKeyType="done"
            accessibilityLabel="Collection name"
            style={{
              flex: 1,
              minWidth: 0,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: TYPE.body,
              color: colors.text,
            }}
          />
          {textButton('Cancel', () => setNewName(null))}
          {textButton('Save', saveName)}
        </View>
      )}
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={songs}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 20, gap: 8 }}
        ListEmptyComponent={
          !loaded ? null : (
            <View style={{ alignItems: 'center', gap: 16, marginTop: 40 }}>
              <Text style={{ color: colors.neutral500 }}>No songs in this collection yet.</Text>
              <TouchableOpacity
                onPress={addSongs}
                accessibilityRole="button"
                style={{ backgroundColor: colors.accent, borderRadius: radius.md, height: LAYOUT.iconButton, paddingHorizontal: 28, justifyContent: 'center' }}
              >
                <Text style={{ fontSize: TYPE.body, color: colors.accent100 }}>Add songs</Text>
              </TouchableOpacity>
            </View>
          )
        }
        renderItem={({ item, index }) => (
          <TouchableOpacity
            onPress={() => (editing ? undefined : open(item.id as number))}
            activeOpacity={editing ? 1 : 0.2}
            style={{ backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <Text style={{ width: 22, fontSize: TYPE.small, color: colors.neutral500, textAlign: 'right' }}>{index + 1}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: TYPE.body, fontWeight: '500', color: colors.text }} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={{ fontSize: TYPE.small, color: colors.neutral500, marginTop: 2 }} numberOfLines={1}>
                {item.artist}
              </Text>
            </View>
            {editing && (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} up`}
                  disabled={index === 0}
                  onPress={() => move(index, -1)}
                  style={[styles.moveBtn, { borderColor: colors.divider, opacity: index === 0 ? 0.3 : 1 }]}
                >
                  <View style={{ transform: [{ rotate: '90deg' }] }}>
                    <BackChevronIcon color={colors.accent} size={ICON.button - 4} />
                  </View>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} down`}
                  disabled={index === songs.length - 1}
                  onPress={() => move(index, 1)}
                  style={[styles.moveBtn, { borderColor: colors.divider, opacity: index === songs.length - 1 ? 0.3 : 1 }]}
                >
                  <View style={{ transform: [{ rotate: '-90deg' }] }}>
                    <BackChevronIcon color={colors.accent} size={ICON.button - 4} />
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.title} from this collection`}
                  onPress={() => remove(item)}
                  style={[styles.moveBtn, { borderColor: colors.divider, marginLeft: 8 }]}
                >
                  <View style={{ transform: [{ rotate: '45deg' }] }}>
                    <PlusIcon color={colors.danger} size={ICON.button - 4} />
                  </View>
                </TouchableOpacity>
              </View>
            )}
          </TouchableOpacity>
        )}
      />
      {menuOpen && (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} />
          <View style={[styles.menu, { backgroundColor: colors.surface, borderColor: colors.divider, borderRadius: radius.md }]}>
            {menu.map((it) => (
              <TouchableOpacity
                key={it.label}
                accessibilityRole="button"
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
  container: { flex: 1 },
  iconBtn: { width: LAYOUT.iconButton, height: LAYOUT.iconButton, alignItems: 'center', justifyContent: 'center' },
  // The same menu as on the song screen.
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
  moveBtn: { width: 40, height: 36, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

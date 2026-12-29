import React, { useCallback, useMemo, useState } from 'react';
import { View, FlatList, TouchableOpacity } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Text, TextInput } from '../components/Typography';
import { useTheme } from '../theme/ThemeContext';
import { TYPE, LAYOUT } from '../theme/tokens';
import { getAllSongs, getCollectionSongIds, setSongInCollection, Song } from '../db/Database';
import { searchSongs } from '../utils/search';
import { errorText, notify } from '../utils/notify';

/** Picks songs for one collection. Every tap is saved at once; a song that is already in shows a tick, and a tap takes it out. */
export default function AddSongsScreen() {
  const navigation = useNavigation<any>();
  const { collectionId, name } = useRoute<any>().params as { collectionId: number; name: string };
  const { colors, radius } = useTheme();
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [members, setMembers] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    const all = await getAllSongs();
    setMembers(new Set(await getCollectionSongIds(collectionId)));
    setSongs(all.sort((a, b) => a.title.localeCompare(b.title)));
  }, [collectionId]);

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => notify('Could not open your songs', errorText(e)));
    }, [load])
  );

  const shown = useMemo(() => searchSongs(songs ?? [], query), [songs, query]);

  const toggle = async (id: number) => {
    const add = !members.has(id);
    setMembers((prev) => {
      const next = new Set(prev);
      if (add) next.add(id);
      else next.delete(id);
      return next;
    });
    try {
      await setSongInCollection(collectionId, id, add);
    } catch (e) {
      notify('Could not save the change', errorText(e));
      load().catch(() => {});
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: LAYOUT.top, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ flex: 1, color: colors.text, fontSize: TYPE.title, fontWeight: '500' }} numberOfLines={1}>
          Add to {name}
        </Text>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" style={{ height: LAYOUT.iconButton, paddingHorizontal: 8, justifyContent: 'center' }}>
          <Text style={{ color: colors.accent, fontSize: TYPE.body, fontWeight: '600' }}>Done</Text>
        </TouchableOpacity>
      </View>
      <TextInput accessibilityLabel="Search your songs"
        value={query}
        onChangeText={setQuery}
        placeholder="Search your songs"
        placeholderTextColor={colors.neutral500}
        autoCorrect={false}
        returnKeyType="search"
        style={{
          marginHorizontal: 20,
          marginTop: 10,
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          paddingHorizontal: 12,
          paddingVertical: 10,
          fontSize: TYPE.body,
          color: colors.text,
        }}
      />
      <FlatList
        data={shown}
        extraData={members}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 20, gap: 8 }}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          songs ? (
            <Text style={{ textAlign: 'center', color: colors.neutral500, marginTop: 40 }}>
              {query.trim() ? `Nothing found for "${query.trim()}".` : 'Your songbook is empty.'}
            </Text>
          ) : null
        }
        renderItem={({ item }) => {
          const checked = members.has(item.id as number);
          return (
            <TouchableOpacity
              onPress={() => toggle(item.id as number)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={`${item.title}, ${item.artist}`}
              aria-checked={checked}
              style={{ backgroundColor: colors.surface, borderRadius: radius.md, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: TYPE.body, fontWeight: '500', color: colors.text }} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={{ fontSize: TYPE.small, color: colors.neutral500, marginTop: 2 }} numberOfLines={1}>
                  {item.artist}
                </Text>
              </View>
              <Text style={{ color: checked ? colors.accent : colors.neutral500, fontSize: TYPE.title }}>{checked ? '\u2713' : '\u25CB'}</Text>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

import React, { useCallback, useEffect, useState } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { confirmThen, errorText, notify } from '../utils/notify';
import { deleteCollectionWithUndo } from '../utils/undoDelete';
import { onLibraryChanged } from '../utils/libraryEvents';
import { useToast } from '../components/Toast';
import { Text, TextInput } from '../components/Typography';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { TYPE, ICON } from '../theme/tokens';
import { useTabBarSpace } from '../components/TabBar';
import { getAllCollections, addCollection, getCollectionSongIds, Collection } from '../db/Database';
import { ChevronRightIcon } from '../components/Icons';
import ScreenHeader from '../components/ScreenHeader';

export default function CollectionsScreen() {
  const navigation = useNavigation<any>();
  const { colors, radius } = useTheme();
  const tabSpace = useTabBarSpace();
  const { showUndo } = useToast();
  const [collections, setCollections] = useState<(Collection & { count: number })[]>([]);
  const [name, setName] = useState('');

  const load = useCallback(async () => {
    const cols = await getAllCollections();
    const withCounts = await Promise.all(
      cols.map(async (c) => ({ ...c, count: (await getCollectionSongIds(c.id as number)).length }))
    );
    setCollections(withCounts);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Reload after Undo.
  useEffect(() => onLibraryChanged(load), [load]);

  // A new collection opens at once, ready for its songs.
  const onAdd = async () => {
    if (!name.trim()) return;
    const id = await addCollection(name.trim());
    setName('');
    navigation.navigate('CollectionDetail', { collectionId: id });
  };

  const onLongPress = (c: Collection) => {
    confirmThen(`Delete "${c.name}"?`, 'Its songs stay in your library.', 'Delete', () => {
      deleteCollectionWithUndo(c, showUndo).catch((e) => notify('Could not delete', errorText(e)));
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScreenHeader title="Collections" />
      <FlatList
        data={collections}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ padding: 20, paddingBottom: tabSpace + 12, gap: 8 }}
        renderItem={({ item }) => (
          <TouchableOpacity accessibilityRole="button"
            onPress={() => navigation.navigate('CollectionDetail', { collectionId: item.id })}
            onLongPress={() => onLongPress(item)}
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              padding: 14,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: TYPE.body, fontWeight: '500', color: colors.text }} numberOfLines={1}>{item.name}</Text>
              <Text style={{ fontSize: TYPE.small, color: colors.neutral500, marginTop: 2 }}>
                {item.count} {item.count === 1 ? 'song' : 'songs'}
              </Text>
            </View>
            <ChevronRightIcon color={colors.neutral500} size={ICON.small} />
          </TouchableOpacity>
        )}
        ListFooterComponent={
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <TextInput accessibilityLabel="New collection name"
              value={name}
              onChangeText={setName}
              onSubmitEditing={onAdd}
              returnKeyType="done"
              placeholder="New collection name"
              placeholderTextColor={colors.neutral500}
              style={{
                flex: 1,
                backgroundColor: colors.surface,
                borderRadius: radius.md,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: colors.text,
              }}
            />
            <TouchableOpacity accessibilityRole="button"
              onPress={onAdd}
              style={{
                borderWidth: 1,
                borderColor: colors.accent,
                borderRadius: radius.md,
                paddingHorizontal: 16,
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: colors.accent, fontWeight: '600' }}>Add</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({ container: { flex: 1 } });

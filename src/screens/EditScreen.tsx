import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Text, TextInput } from '../components/Typography';
import ChordInput from '../components/ChordInput';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { TYPE, ICON, LAYOUT } from '../theme/tokens';
import { getSong, updateSong, Song } from '../db/Database';
import { errorText, notify } from '../utils/notify';
import { StarIcon } from '../components/Icons';
import { inlineLine } from '../utils/chords';
import { tempoIsValid, TEMPO_ERROR } from '../utils/tempo';
import { useDiscardGuard } from '../utils/useDiscardGuard';

export default function EditScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { songId } = route.params;
  const { colors, radius } = useTheme();

  const [loadedSong, setLoadedSong] = useState<Song | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState('');
  const [mood, setMood] = useState('');
  const [language, setLanguage] = useState('');
  const [year, setYear] = useState('');
  const [key, setKey] = useState('');
  const [tempo, setTempo] = useState('');
  const [favorite, setFavoriteLocal] = useState(false);
  const [lyricsText, setLyricsText] = useState('');

  useEffect(() => {
    getSong(songId).then((s) => {
      if (!s) return;
      setLoadedSong(s);
      setTitle(s.title);
      setArtist(s.artist);
      setAlbum(s.album || '');
      setGenre(s.genre || '');
      setMood(s.mood || '');
      setLanguage(s.language || '');
      setYear(s.year || '');
      setKey(s.key || '');
      setTempo(s.tempo || '');
      setFavoriteLocal(!!s.favorite);
      // Songs saved with the old chord rows are folded into the lyrics as [chords].
      setLyricsText(s.lines.map(inlineLine).join('\n'));
    });
  }, [songId]);

  const s = loadedSong;
  const dirty =
    !!s &&
    (title !== s.title ||
      artist !== s.artist ||
      album !== (s.album || '') ||
      genre !== (s.genre || '') ||
      mood !== (s.mood || '') ||
      language !== (s.language || '') ||
      year !== (s.year || '') ||
      key !== (s.key || '') ||
      tempo !== (s.tempo || '') ||
      favorite !== !!s.favorite ||
      lyricsText !== s.lines.map(inlineLine).join('\n'));
  const markSaved = useDiscardGuard(dirty);

  if (!loadedSong) return null;

  const lines = lyricsText.split('\n');
  const handleLyricsChange = setLyricsText;


  const onSave = async () => {
    if (!title.trim() && !lyricsText.trim()) {
      notify('Nothing to save', 'Add a title or some lyrics first.');
      return;
    }
    if (!tempoIsValid(tempo)) {
      notify('Check the tempo', TEMPO_ERROR);
      return;
    }
    const newLines = lines.map((text) => ({ text, chord: '' }));
    try {
      await updateSong({
      id: songId,
      title: title.trim() || 'Untitled',
      artist: artist.trim() || 'Unknown Artist',
      album,
      genre,
      mood,
      language,
      year,
      key,
      tempo,
      favorite,
      lines: newLines,
    });
    } catch (e) {
      notify('Could not save your changes', errorText(e));
      return;
    }
    markSaved();
    navigation.goBack();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" onPress={() => navigation.goBack()}>
          <Text style={{ fontSize: TYPE.title, color: colors.accent }}>Cancel</Text>
        </TouchableOpacity>
        <Text style={{ flex: 1, textAlign: 'center', fontSize: TYPE.title, color: colors.text, fontWeight: '500' }}>Edit song</Text>
        <TouchableOpacity accessibilityRole="button" onPress={onSave}>
          <Text style={{ fontSize: TYPE.title, color: colors.accent }}>Save</Text>
        </TouchableOpacity>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: 220 }} keyboardShouldPersistTaps="handled">
          <Field label="Lyrics" colors={colors}>
            <ChordInput value={lyricsText} onChangeText={handleLyricsChange} placeholder="Paste or type the full lyrics…" />
          </Field>
          <Text style={{ fontSize: TYPE.tiny, color: colors.neutral500 }}>
            Add chords in square brackets, like Rem[Am7]ember me. The chord shows above the letter after it.
          </Text>

          <Divider colors={colors} />
          <Field label="Title" colors={colors}>
            <TextInput accessibilityLabel="Title" value={title} onChangeText={setTitle} style={inputStyle(colors, radius)} placeholderTextColor={colors.neutral500} />
          </Field>
          <TwoUp>
            <Field label="Artist" colors={colors}>
              <TextInput accessibilityLabel="Artist" value={artist} onChangeText={setArtist} style={inputStyle(colors, radius)} placeholderTextColor={colors.neutral500} />
            </Field>
            <Field label="Album" colors={colors}>
              <TextInput accessibilityLabel="Album" value={album} onChangeText={setAlbum} style={inputStyle(colors, radius)} placeholderTextColor={colors.neutral500} />
            </Field>
          </TwoUp>
          <TwoUp>
            <Field label="Genre" colors={colors}>
              <TextInput accessibilityLabel="Genre" value={genre} onChangeText={setGenre} style={inputStyle(colors, radius)} placeholderTextColor={colors.neutral500} />
            </Field>
            <Field label="Mood" colors={colors}>
              <TextInput accessibilityLabel="Mood" value={mood} onChangeText={setMood} style={inputStyle(colors, radius)} placeholderTextColor={colors.neutral500} />
            </Field>
          </TwoUp>
          <TwoUp>
            <Field label="Language" colors={colors}>
              <TextInput accessibilityLabel="Language" value={language} onChangeText={setLanguage} style={inputStyle(colors, radius)} placeholderTextColor={colors.neutral500} />
            </Field>
            <Field label="Year" colors={colors}>
              <TextInput accessibilityLabel="Year"
                value={year}
                onChangeText={setYear}
                style={inputStyle(colors, radius)}
                placeholderTextColor={colors.neutral500}
                keyboardType="number-pad"
              />
            </Field>
          </TwoUp>
          <TwoUp>
            <Field label="Key" colors={colors}>
              <TextInput accessibilityLabel="Key"
                value={key}
                onChangeText={setKey}
                placeholder="e.g. G, Am"
                style={inputStyle(colors, radius)}
                placeholderTextColor={colors.neutral500}
              />
            </Field>
            <Field label="Tempo (BPM)" colors={colors}>
              <TextInput accessibilityLabel="Tempo"
                value={tempo}
                onChangeText={(t: string) => setTempo(t.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                maxLength={3}
                placeholder="e.g. 96"
                placeholderTextColor={colors.neutral500}
                style={inputStyle(colors, radius)}
              />
            </Field>
          </TwoUp>

          <TouchableOpacity accessibilityRole="button"
            onPress={() => setFavoriteLocal((v) => !v)}
            style={{
              alignSelf: 'flex-start',
              borderWidth: 1,
              borderColor: colors.divider,
              borderRadius: radius.md,
              paddingVertical: 6,
              paddingHorizontal: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <StarIcon color={favorite ? colors.accent : colors.neutral500} filled={favorite} size={ICON.inline} />
            <Text style={{ fontSize: TYPE.label, color: colors.text }}>Favorite</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Field({ label, colors, children }: any) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ fontSize: TYPE.small, color: colors.neutral500 }}>{label}</Text>
      {children}
    </View>
  );
}
function TwoUp({ children }: any) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {React.Children.map(children, (c) => (
        <View style={{ flex: 1 }}>{c}</View>
      ))}
    </View>
  );
}
function Divider({ colors }: any) {
  return <View style={{ height: 1, backgroundColor: colors.divider, marginVertical: 4 }} />;
}
function inputStyle(colors: any, radius: any) {
  return { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, borderRadius: radius.md, padding: 10, color: colors.text, fontSize: TYPE.body };
}

const styles = StyleSheet.create({
  header: { paddingTop: LAYOUT.top, paddingHorizontal: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' },
});

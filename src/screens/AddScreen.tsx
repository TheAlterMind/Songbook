import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { Text, TextInput } from '../components/Typography';
import ChordInput from '../components/ChordInput';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { TYPE, LAYOUT } from '../theme/tokens';
import { addSong, getAllSongs, SongLine } from '../db/Database';
import { confirmThen, errorText, notify } from '../utils/notify';
import { looksLikeChordSheet, parseChordSheet, inlineLine } from '../utils/chords';
import { tempoIsValid, TEMPO_ERROR } from '../utils/tempo';
import { useDiscardGuard } from '../utils/useDiscardGuard';

export default function AddScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, radius } = useTheme();

  const [pasteText, setPasteText] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState('');
  const [mood, setMood] = useState('');
  const [language, setLanguage] = useState('');
  const [year, setYear] = useState('');
  const [key, setKey] = useState('');
  const [tempo, setTempo] = useState('');
  const [importedFrom, setImportedFrom] = useState('');

  const joinLines = (lines: SongLine[]) => lines.map(inlineLine).join('\n');
  const loadLines = (lines: SongLine[]) => setPasteText(joinLines(lines));

  useEffect(() => {
    const p: any = route.params || {};
    if (p.prefillLines) loadLines(p.prefillLines);
    else if (p.prefillLyrics) loadLines(p.prefillLyrics.split('\n').map((text: string) => ({ text, chord: '' })));
    if (p.prefillAlbum) setAlbum(p.prefillAlbum);
    if (p.prefillKey) setKey(p.prefillKey);
    setImportedFrom(p.importedFrom || '');
    if (p.prefillTitle) setTitle(p.prefillTitle);
    if (p.prefillArtist) setArtist(p.prefillArtist);
  }, [route.params]);

  // An import that was only looked at can be left without a question; anything typed or changed asks first.
  const p: any = route.params || {};
  const importedText = p.prefillLines ? joinLines(p.prefillLines) : p.prefillLyrics || '';
  const markSaved = useDiscardGuard(
    pasteText !== importedText ||
      title !== (p.prefillTitle || '') ||
      artist !== (p.prefillArtist || '') ||
      album !== (p.prefillAlbum || '') ||
      key !== (p.prefillKey || '') ||
      !!(genre || mood || language || year || tempo)
  );

  const onCancel = () => navigation.goBack();

  const save = async () => {
    const rawLines = pasteText.trim() ? pasteText.split('\n') : ['(no lyrics pasted yet)'];
    let id: number;
    try {
      id = await addSong({
      title: title.trim() || 'Untitled',
      artist: artist.trim() || 'Unknown Artist',
      album,
      genre,
      mood,
      language,
      year,
      key,
      tempo,
      favorite: false,
      lines: rawLines.map((text) => ({ text, chord: '' })),
    });
    } catch (e) {
      notify('Could not save the song', errorText(e));
      return;
    }
    markSaved();
    // Back from the new song returns to the list, not to the search or Add screens it was reached through.
    navigation.reset({ index: 1, routes: [{ name: 'Tabs' }, { name: 'Detail', params: { songId: id } }] });
  };

  // Warn before saving a song that is already in the library (same title and artist).
  const onSave = async () => {
    if (!title.trim() && !pasteText.trim()) {
      notify('Nothing to save', 'Add a title or some lyrics first.');
      return;
    }
    if (!tempoIsValid(tempo)) {
      notify('Check the tempo', TEMPO_ERROR);
      return;
    }
    const shownTitle = title.trim() || 'Untitled';
    const shownArtist = artist.trim() || 'Unknown Artist';
    try {
      const exists = (await getAllSongs()).some(
        (s) => s.title.trim().toLowerCase() === shownTitle.toLowerCase() && s.artist.trim().toLowerCase() === shownArtist.toLowerCase()
      );
      if (exists) {
        confirmThen('Already in your library', `"${shownTitle}" by ${shownArtist} is already saved. Add it again?`, 'Add anyway', save);
        return;
      }
    } catch {
      // if the check fails, just save
    }
    save();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" onPress={onCancel}>
          <Text style={{ fontSize: TYPE.title, color: colors.accent }}>Cancel</Text>
        </TouchableOpacity>
        <Text style={{ flex: 1, textAlign: 'center', fontSize: TYPE.title, color: colors.text, fontWeight: '500' }}>Add song</Text>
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
        <Text style={{ fontSize: TYPE.small, color: colors.neutral500 }}>Lyrics</Text>
        <ChordInput value={pasteText} onChangeText={setPasteText} minHeight={150} placeholder="Paste or type the full lyrics…" />
        {(() => {
          const canSplit = looksLikeChordSheet(pasteText);
          if (!importedFrom && !canSplit) return null;
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ flex: 1, fontSize: TYPE.small, color: colors.neutral500 }}>
                {importedFrom ? `From ${importedFrom}` : 'This looks like a chord sheet.'}
              </Text>
              {canSplit && (
                <TouchableOpacity accessibilityRole="button"
                  onPress={() => loadLines(parseChordSheet(pasteText))}
                  style={{ backgroundColor: colors.well, borderRadius: radius.md, paddingVertical: 6, paddingHorizontal: 12 }}
                >
                  <Text style={{ fontSize: TYPE.small, color: colors.text }}>Convert chords</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })()}
        <Divider colors={colors} />
        <Field label="Title" colors={colors}>
          <TextInput accessibilityLabel="Title"
            value={title}
            onChangeText={setTitle}
            placeholderTextColor={colors.neutral500}
            style={inputStyle(colors, radius)}
          />
        </Field>
        <TwoUp>
          <Field label="Artist" colors={colors}>
            <TextInput accessibilityLabel="Artist" value={artist} onChangeText={setArtist} placeholderTextColor={colors.neutral500} style={inputStyle(colors, radius)} />
          </Field>
          <Field label="Album" colors={colors}>
            <TextInput accessibilityLabel="Album" value={album} onChangeText={setAlbum} placeholderTextColor={colors.neutral500} style={inputStyle(colors, radius)} />
          </Field>
        </TwoUp>
        <TwoUp>
          <Field label="Genre" colors={colors}>
            <TextInput accessibilityLabel="Genre" value={genre} onChangeText={setGenre} placeholderTextColor={colors.neutral500} style={inputStyle(colors, radius)} />
          </Field>
          <Field label="Mood" colors={colors}>
            <TextInput accessibilityLabel="Mood" value={mood} onChangeText={setMood} placeholderTextColor={colors.neutral500} style={inputStyle(colors, radius)} />
          </Field>
        </TwoUp>
        <TwoUp>
          <Field label="Language" colors={colors}>
            <TextInput accessibilityLabel="Language" value={language} onChangeText={setLanguage} placeholderTextColor={colors.neutral500} style={inputStyle(colors, radius)} />
          </Field>
          <Field label="Year" colors={colors}>
            <TextInput accessibilityLabel="Year"
              value={year}
              onChangeText={setYear}
              keyboardType="number-pad"
              placeholderTextColor={colors.neutral500}
              style={inputStyle(colors, radius)}
            />
          </Field>
        </TwoUp>
        <TwoUp>
          <Field label="Key" colors={colors}>
            <TextInput accessibilityLabel="Key"
              value={key}
              onChangeText={setKey}
              placeholder="e.g. G, Am"
              placeholderTextColor={colors.neutral500}
              style={inputStyle(colors, radius)}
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

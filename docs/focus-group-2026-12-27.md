# Songbook focus group, 27 December 2026

## How it was run

- 13 AI personas, each in a separate browser session on the **web build** of `496b809`, with at most 14 minutes of testing each. Sample songs were public-domain or invented.
- These are **simulated users, not real ones**. Use the counts to decide where to look, not as user research.
- Not tested: the Android phone, the desktop app itself, sound, vibration, keep-awake, Google Drive sync, importing from Genius or Ultimate Guitar.
- A wide swipe could send the test browser "back" to a blank page, so swipe actions were under-tested.
- **Checked** column: `rig` = I reproduced it, `code` = I confirmed it in the source, `reported` = tester's word only.

## Verdict

Average **5.8 / 10**. Would keep using it: 1 yes, 12 maybe, 0 no.

| Tester | Who | Score | What held them back most |
|---|---|---|---|
| Nina | Beginner, empty library | 6 | Chords never explained |
| Oliver | Songwriter, desktop | 6 | Lost drafts |
| Kenji | 400-song collector, desktop | 4 | No backup or bulk import |
| Ray | Bassist | 6 | No bass tunings or per-song tempo |
| Marta | Multilingual | 6 | Long lines cut off, search |
| Priya | Accessibility, keyboard | 5 | Hidden Delete button reachable |
| Leo | Tries to break it, small phone | 7 | Export fails, landscape layout |
| Diego | Worship leader | 6 | No transpose or capo |
| Sam | Product designer | 7 (yes) | Dead ends, lost drafts |
| Marcus | Pub gigger | 6 | Full screen, instant delete |
| Aisha | Music teacher, tablet | 6 | Cannot share songs |
| Elena | Choir director, tablet | 6 | No share or print |
| Tom | 71, low vision, small screen | 5 | Fear of losing songs |

## What they liked

| Liked | Testers |
|---|---|
| Guitar tuner | 8 |
| Collections with Play (set lists) | 8 |
| Online lyric search | 7 |
| Chords shown above the lyrics | 7 |
| Undo after delete | 7 |
| Calm, readable song view and big text | 6 |
| Search that looks inside lyrics | 4 |
| "Convert chords" for pasted chord sheets | 3 |

## What they did not like

### Songs or typing can be lost

| Problem | Testers | Checked | Where |
|---|---|---|---|
| Cancel throws away a draft without asking | 8 | code | all |
| Delete in the song menu acts at once; Undo lasts 6 s; no "Recently deleted" | 5 | code | all |
| Invisible swipe buttons take keyboard focus: fresh load, Tab ×6, Enter deletes a song | 1 (Priya) | rig | web, so desktop too |
| Export library and Import from file fail | 6 | rig | web; desktop uses the same build (not run); Android not tested |

### Chords, text and search

| Problem | Testers | Checked | Where |
|---|---|---|---|
| Text size and the Chords switch reset on every open and on Next | 7 | code | all |
| Searching a phrase with a chord inside finds nothing ("wretch like me") | 4–5 | rig | all |
| Search is case-sensitive for letters outside A–Z and does not ignore accents | 1 | code | all |
| With chords on, a long line without spaces runs off screen (Japanese, Chinese) | 1 | rig | web; Android not checked |
| Spacing collapses on chord-only lines | 1–2 | code | all |
| Any bracket in a line of words is a chord (`[x2]`, `[spoken]`) | 3 | code | all |
| At interface size Largest on a small screen, the Chords switch is off screen | 1 (Tom) | rig | web and desktop only (the setting does not exist on Android) |

### Playing live

| Problem | Testers | Checked |
|---|---|---|
| No Previous or Next in full screen | 5 | code |
| Tapping the song title leaves the song | 1 | code |
| Metronome tempo goes back to 100; no per-song tempo | 2+ | code |
| Metronome in landscape: Start covers Tap tempo, sliders shrink to stubs | 2 | rig (web) |

### Library and collections

| Problem | Testers | Checked |
|---|---|---|
| Collection screen cannot add, rename or remove; delete is hidden behind long-press | 8 | code |
| Collection still misses a song after delete and Undo, until reopened | 1 | rig |
| The last played song is removed from the list, so it looks missing | 5 | code |
| Saving an empty form creates an "Untitled" song | 4 | code |
| Tuner and metronome are hard to find inside Settings | 5 | reported |

### Accessibility

| Problem | Checked |
|---|---|
| Switches have no accessible name | rig |
| Screen reader text mixes chord names into the words | rig (page text) |
| Light theme: the Last played card stays lavender whatever the accent | code |
| Light theme: faint accent colours; small targets such as Undo | reported |

## Improvements to what exists

1. Ask "Discard changes?" on Cancel, or keep drafts.
2. Confirm delete or keep Undo longer, and add "Recently deleted". Deleted songs already stay in the database, so this should be cheap.
3. Remember text size and chords for each song.
4. A slim Previous / Next bar in full screen.
5. Collections: add songs, rename and remove from the set itself.
6. Search that ignores chords, accents and case.
7. Keep the last played song in the list as well.
8. Put labels on icons and names on switches.

## Further development

| Feature | Testers asking |
|---|---|
| Transpose and capo (per song, ideally per set) | 11 |
| Auto-scroll | 7 |
| Share, print or export one song or a set (PDF, ChordPro, link) | 6 |
| Chord diagrams | 5 |
| Tempo stored with each song | 5 |
| Foot pedal or key paging | 4 |
| Bass, ukulele and violin tunings | 3 |
| Recently deleted | 3 |
| Two columns or a better wide layout | 2 |

Single requests: bulk folder import, tap-to-insert chords, lesson notes, song structure and rehearsal marks, a stage lock, language filter, duplicating a song or set, "Play next".

Note: the app had transpose until `a2247c0`, when the old chord editing was removed on request. The code can be recovered from git history.

## Suggested order (my recommendation)

| Step | Contents | Size |
|---|---|---|
| 1. Stop data loss | Delete safety, hidden buttons, discard prompt, empty save | small |
| 2. Fix chord and search bugs | Long lines, chord-only spacing, search across chords | small to medium |
| 3. Playing live | Remember size and chords, full-screen Next, tempo per song | medium |
| 4. Backup on web and desktop | Export and import | small to medium |
| 5. Collections | Add, rename, remove, refresh after Undo | medium |
| 6. Transpose and capo | Bring back and extend | medium |

## Appendix: each tester

**Nina** (beginner). Liked: finding lyrics, chords above words, tuner, simple collections. Problems: chords unexplained and only discoverable in the edit form; empty save; one big lyrics box is easy to overwrite; messy imported titles; library looks empty with only the last played card; sort menu ignores Escape; saw no visual metronome beat (other testers did). Ideas: chord picker, auto-scroll with tempo, beginner view with diagrams, practice mode.

**Oliver** (songwriter). Liked: chord display, wrapping, coloured editor, Undo, dark layout. Problems: drafts lost on Cancel; export; phrase search; `[spoken]` read as a chord; chord lines above words stay plain text; chords off by default and no hint when adding. Ideas: insert-chord button with live preview, section styling, show the key, sort by last edited, version history, share one song, voice memos.

**Kenji** (collector). Liked: Convert chords, duplicate warning, online search prefill, Undo, Play and Reorder. Problems: no backup or import; search misses lyrics with chords; no bulk import; ChordPro `{title:}` shows as lyrics; last played leaves the list; mouse swipe only opens, no multi-select; few keyboard shortcuts. Ideas: bulk import with review, ChordPro and text export, automatic backup, tags and bulk edit, printed songbook, "Add another" after Save.

**Ray** (bassist). Liked: tuner, metronome keeps running, tap tempo, set lists, slash chords. Problems: no bass tunings; tempo resets; no Next in full screen; landscape metronome; settings reset; chord-only spacing; bass tab wraps badly; key not shown in the song. Ideas: custom tunings, per-song tempo and time signature, count-in, bass view, unwrapped tab blocks, tempo +/- and typed entry.

**Marta** (multilingual). Liked: Convert on Cyrillic, rendering, accented title sorting, landscape, Undo, online search. Problems: long lines cut off; search and accents; chord inside a word hides it from search; chords misplaced over Japanese; last played vanishes; chord format never explained. Ideas: language filter, translation or romaji line, localised interface, lyrics font with script samples.

**Priya** (accessibility). Liked: text and interface size, named reorder buttons, lyric search, focus rings, tuner in words. Problems: hidden Delete reachable by Tab; screen reader text; unlabelled switches, stars and fields; many controls not exposed as buttons; faint light theme; small targets; no Next in full screen; menus do not close properly. Ideas: ukulele tuning, diagrams, auto-scroll, pedal paging, high-contrast theme.

**Leo** (breaks things). Liked: chords, survives junk and emoji, tuner, online search, sets, Undo, persistence. Problems: export; bracketed text vanishes while chords are off; empty save; Cancel; landscape overlap; random covers on empty songs; metronome runs unnoticed; duplicate collection names allowed. Ideas: per-song tempo, auto-scroll, share by link or QR, tap a chord for fingering.

**Diego** (worship leader). Liked: chords, Convert, set Play with counter, Undo, tunings. Problems: no transpose, key or tempo on the song; settings reset; long-press on a set goes straight to delete; no Next in full screen; no add or share in a set; phrase search; Convert only when adding; metronome has no ±1; double-tap hint hidden behind the Next bar. Ideas: transpose and capo per set, one-tap tempo, printable set list, duplicate last week's set, song order.

**Sam** (designer). Liked: reading view, Undo and duplicate warning, lyric search, coloured editor, tuner. Problems: technical export error; Cancel; library looks empty or misordered; empty save; collections are a dead end; unlabelled icons; light theme colours. Ideas: auto-scroll, diagrams, in-song toolbar with tempo, search result preview, section headers, title and artist above lyrics when adding, two-pane wide layout.

**Marcus** (gigger). Liked: readability, double-tap paging, online search, set Play, tuner. Problems: nothing but lyrics in full screen; instant delete, lost a song from a set; title tap leaves and Play restarts at song 1; settings reset; no key or capo shown; no add, remove or rename in a set; literal search with no "search online" on no results. Ideas: big full-screen Next, foot pedal, "Play next" for requests, stage lock, per-song tempo, recently deleted.

**Aisha** (teacher). Liked: readable chords, tuner, online search, set Play, lyric search, sorting. Problems: cannot share; export; no duplicate or transposed student copy; delete; drafts; collection count after Undo; tempo resets; wide margins in landscape. Ideas: share or print, student copies with simpler chords, lesson notes, diagrams, more tunings.

**Elena** (choir director). Liked: calm lyrics, reorderable programme, online search, `[Verse 1]` handled as a label, hint cards. Problems: no share or print; text size forgotten, maximum too small; no Next in full screen; a phrase search failed; six taps to add each song to a set; wrapped lines not indented; narrow column in landscape; Cancel; no confirmation after Export. Ideas: PDF booklet, read-only link or QR, singing order, rehearsal marks, non-song items, two columns.

**Tom** (low vision). Liked: large lyrics, "Name only" list, swipe never deletes by itself, clean full screen, dark theme, lyric search. Problems: lost two songs to instant delete; Chords switch off screen at Largest; titles and buttons cut to one or two letters at Largest; Cancel; settings reset; export; tuner does not fit; found no way to rename or delete a collection. Ideas: recently deleted, one "Easy reading" switch, a playing lock, auto-scroll or pedal, key and capo control.

> "The words are lovely and big, but I daren't touch anything for fear of losing a song, and making it bigger hid my chords." (Tom)

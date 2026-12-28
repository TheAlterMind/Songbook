import type { Song } from '../db/Database';
import { ChordPart, hasInlineChords, inlineLine, parseInlineChords } from '../utils/chords';
import { MAX_CAPO, MAX_TRANSPOSE, stepsOf, transposeLines } from '../utils/transpose';

/** A song as it is read on screen: in its key, for its capo, with or without chords. */
export type Sheet = { title: string; artist: string; capo: number; lines: string[] };

export function sheetOf(song: Song, withChords: boolean): Sheet {
  const written = song.lines.map(inlineLine);
  const chords = withChords && hasInlineChords(written.map((text) => ({ text })));
  const capo = chords ? stepsOf(song.capo, 0, MAX_CAPO) : 0;
  let lines = chords
    ? transposeLines(written, stepsOf(song.transpose, -MAX_TRANSPOSE, MAX_TRANSPOSE) - capo)
    // A line of chords alone would leave a hole.
    : written.map((text) => ({ text, plain: parseInlineChords(text).plain })).filter((l) => l.plain.trim() || !l.text.trim()).map((l) => l.plain);
  lines = lines.map((l) => l.replace(/\s+$/, ''));
  while (lines.length && !lines[0]) lines = lines.slice(1);
  while (lines.length && !lines[lines.length - 1]) lines = lines.slice(0, -1);
  return { title: song.title, artist: song.artist === 'Unknown Artist' ? '' : song.artist, capo, lines };
}

// ---------- plain text ----------

/** Text for a message. Chords stay in their [brackets], so it can be pasted into Songbook again. */
export function sheetText(sheet: Sheet): string {
  const head = [sheet.title, sheet.artist, sheet.capo ? `Capo ${sheet.capo}` : ''].filter(Boolean).join('\n');
  return `${head}\n\n${sheet.lines.join('\n').replace(/\n{3,}/g, '\n\n')}`;
}

export function setText(name: string, sheets: Sheet[]): string {
  const list = sheets.map((s, i) => `${i + 1}. ${s.title}${s.artist ? ` (${s.artist})` : ''}`).join('\n');
  return `${name}\n\n${list}\n\n${sheets.map((s) => `----------\n\n${sheetText(s)}`).join('\n\n')}`;
}

// ---------- pages ----------

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** About how wide text is in the page's font, in em. Only used to keep two chords from touching. */
function widthOf(text: string): number {
  let em = 0;
  for (const c of text) {
    if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c)) em += 1;
    else if (/[ijl.,'’!|:;IftrJ\s()[\]]/.test(c)) em += 0.3;
    else if (/[mwMWшщжюмыШЩЖЮМ@]/.test(c)) em += 0.8;
    else if (/[A-ZА-Я]/.test(c)) em += 0.67;
    else em += 0.52;
  }
  return em;
}
const CHORD_EM = 0.62; // the bold chord letters, a little on the wide side
const CHORD_GAP = 0.45;

/** One line. As on screen, the lyrics are never spread for the chords: a chord that would touch the last moves on. */
function lineHtml(line: string): string {
  const label = /^\s*\[([^\[\]]+)\]\s*$/.exec(line);
  const parsed = parseInlineChords(line);
  if (label && !parsed.hasChords) return `<p class="label">${escapeHtml(label[1])}</p>`;
  if (!parsed.hasChords) return `<p>${escapeHtml(line)}</p>`;

  if (!parsed.plain.replace(/\[[^\[\]]*\]/g, '').trim()) {
    // Chords alone, perhaps after a label such as [Intro].
    const parts = parsed.words.flat().map((p) => `${p.chord ? `<b>${escapeHtml(p.chord)}</b> ` : ''}${escapeHtml(p.text)}`);
    return `<p class="alone">${parts.join(' ')}</p>`;
  }

  let at = 0; // where the next part starts
  let free = 0; // where the last chord ends
  const part = (p: ChordPart) => {
    let chord = '';
    if (p.chord) {
      const shift = Math.max(0, free - at);
      free = at + shift + p.chord.length * CHORD_EM + CHORD_GAP;
      // Held by a joiner of no width in front of its letter, so it stays with it when the line wraps.
      chord = `<span class="at"><b${shift ? ` style="left:${shift.toFixed(2)}em"` : ''}>${escapeHtml(p.chord)}</b>&#8288;</span>`;
    }
    at += widthOf(p.text);
    return chord + escapeHtml(p.text);
  };
  const words = parsed.words.map((word) => {
    // A word breaks only when it could not fit on a line anyway (Japanese, Chinese).
    const long = word.reduce((n, p) => n + p.text.length, 0) > 24;
    return long ? word.map(part).join('') : `<span class="w">${word.map(part).join('')}</span>`;
  });
  return `<p class="chords">${words.join('<wbr>')}</p>`;
}

function songHtml(sheet: Sheet, number?: number): string {
  // Verses are kept on one page where they fit.
  const verses = sheet.lines
    .join('\n')
    .split(/\n\s*\n+/)
    .map((v) => `<div class="verse">${v.split('\n').map(lineHtml).join('')}</div>`)
    .join('');
  const about = [sheet.artist, sheet.capo ? `Capo ${sheet.capo}` : ''].filter(Boolean).map(escapeHtml).join(' &middot; ');
  return `<section><h1>${number ? `${number}. ` : ''}${escapeHtml(sheet.title)}</h1>${about ? `<p class="about">${about}</p>` : ''}${verses}</section>`;
}

const STYLE = `
@page { size: A4; margin: 18mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #000; background: #fff; font: 12pt/1.45 Roboto, "Segoe UI", Arial, sans-serif; }
section + section, .list + section { break-before: page; page-break-before: always; }
h1 { font-size: 18pt; line-height: 1.25; margin: 0; }
p { margin: 0; padding-left: 1.6em; text-indent: -1.6em; overflow-wrap: anywhere; }
.about { color: #444; margin: 2pt 0 0; }
.verse { margin-top: 13pt; break-inside: avoid; page-break-inside: avoid; }
.label { font-weight: 700; break-after: avoid; }
.chords { line-height: 2.6; }
.verse > .chords:first-child { margin-top: -0.5em; }
.w { white-space: pre; }
.at { position: relative; }
.at b { position: absolute; left: 0; bottom: 0.95em; line-height: 1.2; text-indent: 0; white-space: pre; }
.alone b { margin-right: 0.5em; }
ol { margin: 14pt 0 0; padding-left: 1.8em; }
li { margin-bottom: 5pt; }
li span { color: #444; }
`;

function page(title: string, body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;
}

export function sheetHtml(sheet: Sheet): string {
  return page(sheet.title, songHtml(sheet));
}

/** A booklet: the set list first, then every song on a page of its own. */
export function setHtml(name: string, sheets: Sheet[]): string {
  const list = sheets
    .map((s) => `<li>${escapeHtml(s.title)}${s.artist ? ` <span>${escapeHtml(s.artist)}</span>` : ''}${s.capo ? ` <span>&middot; Capo ${s.capo}</span>` : ''}</li>`)
    .join('');
  return page(name, `<div class="list"><h1>${escapeHtml(name)}</h1><ol>${list}</ol></div>${sheets.map((s, i) => songHtml(s, i + 1)).join('')}`);
}

const LANGUAGES: { code: string; name: string; also: string[] }[] = [
  { code: 'en-US', name: 'English', also: ['en', 'английски'] },
  { code: 'bg-BG', name: 'Bulgarian', also: ['bg', 'български'] },
  { code: 'de-DE', name: 'German', also: ['de', 'deutsch', 'немски'] },
  { code: 'fr-FR', name: 'French', also: ['fr', 'français', 'francais', 'френски'] },
  { code: 'es-ES', name: 'Spanish', also: ['es', 'español', 'espanol', 'испански'] },
  { code: 'it-IT', name: 'Italian', also: ['it', 'italiano', 'италиански'] },
  { code: 'pt-BR', name: 'Portuguese', also: ['pt', 'português', 'portugues'] },
  { code: 'ru-RU', name: 'Russian', also: ['ru', 'русский', 'руски'] },
  { code: 'uk-UA', name: 'Ukrainian', also: ['uk', 'українська'] },
  { code: 'sr-RS', name: 'Serbian', also: ['sr', 'српски', 'srpski'] },
  { code: 'el-GR', name: 'Greek', also: ['el', 'ελληνικά'] },
  { code: 'tr-TR', name: 'Turkish', also: ['tr', 'türkçe'] },
  { code: 'pl-PL', name: 'Polish', also: ['pl', 'polski'] },
  { code: 'nl-NL', name: 'Dutch', also: ['nl', 'nederlands'] },
  { code: 'ja-JP', name: 'Japanese', also: ['ja', '日本語'] },
  { code: 'ko-KR', name: 'Korean', also: ['ko', '한국어'] },
  { code: 'cmn-Hans-CN', name: 'Chinese', also: ['zh', '中文'] },
];

export type SungLanguage = { code: string; name: string };

const SCRIPTS: { letters: RegExp; codes: string[] }[] = [
  { letters: /[a-z\u00c0-\u024f]/gi, codes: ['en-US', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'pt-BR', 'sr-RS', 'tr-TR', 'pl-PL', 'nl-NL'] },
  { letters: /[\u0400-\u04ff]/g, codes: ['bg-BG', 'ru-RU', 'uk-UA', 'sr-RS'] },
  { letters: /[\u0370-\u03ff]/g, codes: ['el-GR'] },
  { letters: /[\uac00-\ud7af]/g, codes: ['ko-KR'] },
  { letters: /[\u3040-\u30ff\u4e00-\u9fff]/g, codes: ['ja-JP', 'cmn-Hans-CN'] },
];

/**
 * The language to listen for: what the song says it is, or else a guess from the alphabet most of its letters
 * belong to. A few stray letters do not count: pasted English lyrics often hide a Cyrillic a, e or o. For the same
 * reason a stated language that is not written in that alphabet is passed over.
 */
export function languageOf(stated: string | undefined, lyrics: string): SungLanguage {
  const pick = (code: string) => LANGUAGES.find((l) => l.code === code)!;
  const count = (letters: RegExp) => (lyrics.match(letters) ?? []).length;
  const script = SCRIPTS.reduce((best, s) => (count(s.letters) > count(best.letters) ? s : best));

  const said = (stated ?? '').trim().toLowerCase();
  const byName = said ? LANGUAGES.find((l) => l.name.toLowerCase() === said || l.also.includes(said)) : undefined;
  if (byName && script.codes.includes(byName.code)) return byName;

  if (script.codes[0] === 'bg-BG') {
    if (/[іїєґ]/i.test(lyrics)) return pick('uk-UA');
    if (/[ыэё]/i.test(lyrics)) return pick('ru-RU');
    if (/[јљњћђџ]/i.test(lyrics)) return pick('sr-RS');
  }
  if (script.codes[0] === 'ja-JP' && !/[\u3040-\u30ff]/.test(lyrics)) return pick('cmn-Hans-CN');
  return pick(script.codes[0]);
}

/** The entry of the phone's list that suits a language: the same region if it is there, or else any region. */
export function matchLocale(code: string, available: string[]): string | undefined {
  const plain = (c: string) => c.replace(/_/g, '-').toLowerCase();
  const base = plain(code).split('-')[0];
  return available.find((a) => plain(a) === plain(code)) ?? available.find((a) => plain(a).split('-')[0] === base);
}

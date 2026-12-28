import type { ChordPart } from './chords';

// Japanese and Chinese are written without spaces and may wrap after almost any character.
const CJK = '\\u3040-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff';
const OPEN = '「『（【〈《';
// Never first on a row: closing marks, small kana and the long-vowel mark.
const CLOSE = '、。，．！？」』）】〉》…ー々ぁぃぅぇぉっゃゅょァィゥェォッャュョ';
const HAS_CJK = new RegExp(`[${CJK}]`);
const CJK_PIECES = new RegExp(`[${OPEN}]*[${CJK}][${CLOSE}]*\\s*|[^${CJK}${OPEN}]+|[${OPEN}]+`, 'g');
// One visible character: a letter with the marks that sit on it.
const LETTERS = /(?:[\ud800-\udbff][\udc00-\udfff]|[^])[\u0300-\u036f\u0900-\u0903\u093a-\u094f\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\u200d\u3099\u309a\ufe0f\s]*/g;

/**
 * Splits one word into the pieces that a row may break between. An ordinary word stays whole, Japanese and Chinese
 * break between characters, and `everywhere` breaks a word that is wider than the screen at any letter.
 */
export function breakWord(word: ChordPart[], everywhere: boolean): ChordPart[][] {
  if (!everywhere && !word.some((p) => HAS_CJK.test(p.text))) return [word];
  const out: ChordPart[][] = [];
  let joinable = false; // the piece before may continue in the next part
  for (const part of word) {
    const pieces = part.text.match(everywhere ? LETTERS : CJK_PIECES) || [''];
    pieces.forEach((text, i) => {
      const piece = { chord: i === 0 ? part.chord : '', text };
      const solid = !everywhere && !HAS_CJK.test(text);
      if (out.length && (text === '' || (solid && joinable))) out[out.length - 1].push(piece);
      else out.push([piece]);
      joinable = solid;
    });
  }
  return out;
}

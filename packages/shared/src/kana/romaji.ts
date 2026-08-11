import { KANA, KANA_CHARACTERS, LONG_VOWEL_MARK, SOKUON, SYLLABIC_N } from "./table";

const VOWELS: ReadonlySet<string> = new Set(["a", "i", "u", "e", "o"]);
const SOKUON_SET: ReadonlySet<string> = new Set(SOKUON);
const SYLLABIC_N_SET: ReadonlySet<string> = new Set(SYLLABIC_N);

const ROMAJI_BY_KANA: ReadonlyMap<string, string> = new Map(
  KANA.flatMap((kana) => [
    [kana.hiragana, kana.romaji],
    [kana.katakana, kana.romaji],
  ]),
);

/** Longest key in the table, so the greedy match tries combinations (きゃ) before base kana (き). */
const LONGEST_KANA = Math.max(...[...ROMAJI_BY_KANA.keys()].map((kana) => kana.length));

type Match = { romaji: string; length: number };

const matchAt = (chars: readonly string[], index: number): Match | null => {
  const longest = Math.min(LONGEST_KANA, chars.length - index);
  for (let length = longest; length >= 1; length--) {
    const romaji = ROMAJI_BY_KANA.get(chars.slice(index, index + length).join(""));
    if (romaji !== undefined) return { romaji, length };
  }
  return null;
};

/** Whether a single character is kana — includes the small kana and っ, ん, ー. */
export const isKana = (character: string): boolean => KANA_CHARACTERS.has(character);

/**
 * Transliterates kana to romaji. This is not a phonetic transcription: おう stays `ou`, えい stays
 * `ei`, and the particle は stays `ha`, because the user is learning to read kana and the mapping
 * has to be predictable in both directions.
 *
 * Anything that is not kana — kanji, punctuation, latin — passes through untouched, so a reading
 * with a kanji nobody supplied furigana for degrades instead of throwing.
 */
export const kanaToRomaji = (input: string): string => {
  const chars = [...input];
  const out: string[] = [];

  let index = 0;
  while (index < chars.length) {
    const character = chars[index] ?? "";

    if (SOKUON_SET.has(character)) {
      const next = matchAt(chars, index + 1);
      const consonant = next?.romaji[0];
      // Hepburn doubles the following consonant, except that ち/ちゃ take `t`: まっちゃ is matcha.
      // A trailing っ, or one before a vowel, has no consonant to double and emits nothing.
      if (consonant !== undefined && !VOWELS.has(consonant)) {
        out.push(next?.romaji.startsWith("ch") === true ? "t" : consonant);
      }
      index += 1;
      continue;
    }

    if (SYLLABIC_N_SET.has(character)) {
      const next = matchAt(chars, index + 1);
      const following = next?.romaji[0];
      // `n'` only where `n` would be ambiguous — before a vowel or y (きんえん → kin'en). Before a
      // consonant it is plain `n`, so あんない is annai.
      const ambiguous = following !== undefined && (VOWELS.has(following) || following === "y");
      out.push(ambiguous ? "n'" : "n");
      index += 1;
      continue;
    }

    if (character === LONG_VOWEL_MARK) {
      const lastVowel = [...out.join("")].findLast((emitted) => VOWELS.has(emitted));
      if (lastVowel !== undefined) out.push(lastVowel);
      index += 1;
      continue;
    }

    const match = matchAt(chars, index);
    if (match !== null) {
      out.push(match.romaji);
      index += match.length;
      continue;
    }

    out.push(character);
    index += 1;
  }

  return out.join("");
};

/**
 * Characters in a reading that are not kana and not incidental (punctuation, spaces, latin,
 * digits) — in practice, kanji nobody gave furigana to. Used for a non-blocking warning; the
 * platform never refuses to store an incomplete entry.
 */
export const unreadCharacters = (reading: string): readonly string[] => {
  const incidental = /[\s\p{P}\p{S}\p{N}A-Za-z]/u;
  const unread = [...reading].filter(
    (character) => !isKana(character) && !incidental.test(character),
  );
  return [...new Set(unread)];
};

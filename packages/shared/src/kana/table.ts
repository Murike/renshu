/**
 * The canonical kana dataset. Three things read from it — the seeded practice deck,
 * `kanaToRomaji()`, and `isKana()` — so adding a kana means adding exactly one row here and
 * nothing else. See the `japanese-content-model` skill.
 */

export const KANA_GROUPS = ["gojuon", "dakuten", "handakuten", "yoon", "extended"] as const;
export type KanaGroup = (typeof KANA_GROUPS)[number];

export type Kana = {
  hiragana: string;
  katakana: string;
  /** Kana-to-romaji transliteration, not a phonetic transcription: は is `ha`, おう is `ou`. */
  romaji: string;
  group: KanaGroup;
  /** Consonant row of the gojūon grid; empty for the vowel row, `n` for syllabic ん. */
  row: string;
  /** `a` | `i` | `u` | `e` | `o`; empty for syllabic ん. */
  vowel: string;
  /**
   * Whether this becomes a seeded practice card. False in two cases: the romaji is ambiguous
   * with another kana (ぢ/づ share `ji`/`zu` with じ/ず, so a romaji prompt could not be answered),
   * and the foreign-sound `extended` combinations, which are not part of the base set the deck
   * covers. Both still need rows here so real text converts correctly — つづく must read `tsuzuku`.
   */
  inDeck: boolean;
};

type Cell = readonly [
  hiragana: string,
  katakana: string,
  romaji: string,
  row: string,
  vowel: string,
];

const block = (group: KanaGroup, inDeck: boolean, cells: readonly Cell[]): Kana[] =>
  cells.map(([hiragana, katakana, romaji, row, vowel]) => ({
    hiragana,
    katakana,
    romaji,
    group,
    row,
    vowel,
    inDeck,
  }));

export const KANA: readonly Kana[] = [
  ...block("gojuon", true, [
    ["あ", "ア", "a", "", "a"],
    ["い", "イ", "i", "", "i"],
    ["う", "ウ", "u", "", "u"],
    ["え", "エ", "e", "", "e"],
    ["お", "オ", "o", "", "o"],
    ["か", "カ", "ka", "k", "a"],
    ["き", "キ", "ki", "k", "i"],
    ["く", "ク", "ku", "k", "u"],
    ["け", "ケ", "ke", "k", "e"],
    ["こ", "コ", "ko", "k", "o"],
    ["さ", "サ", "sa", "s", "a"],
    ["し", "シ", "shi", "s", "i"],
    ["す", "ス", "su", "s", "u"],
    ["せ", "セ", "se", "s", "e"],
    ["そ", "ソ", "so", "s", "o"],
    ["た", "タ", "ta", "t", "a"],
    ["ち", "チ", "chi", "t", "i"],
    ["つ", "ツ", "tsu", "t", "u"],
    ["て", "テ", "te", "t", "e"],
    ["と", "ト", "to", "t", "o"],
    ["な", "ナ", "na", "n", "a"],
    ["に", "ニ", "ni", "n", "i"],
    ["ぬ", "ヌ", "nu", "n", "u"],
    ["ね", "ネ", "ne", "n", "e"],
    ["の", "ノ", "no", "n", "o"],
    ["は", "ハ", "ha", "h", "a"],
    ["ひ", "ヒ", "hi", "h", "i"],
    ["ふ", "フ", "fu", "h", "u"],
    ["へ", "ヘ", "he", "h", "e"],
    ["ほ", "ホ", "ho", "h", "o"],
    ["ま", "マ", "ma", "m", "a"],
    ["み", "ミ", "mi", "m", "i"],
    ["む", "ム", "mu", "m", "u"],
    ["め", "メ", "me", "m", "e"],
    ["も", "モ", "mo", "m", "o"],
    ["や", "ヤ", "ya", "y", "a"],
    ["ゆ", "ユ", "yu", "y", "u"],
    ["よ", "ヨ", "yo", "y", "o"],
    ["ら", "ラ", "ra", "r", "a"],
    ["り", "リ", "ri", "r", "i"],
    ["る", "ル", "ru", "r", "u"],
    ["れ", "レ", "re", "r", "e"],
    ["ろ", "ロ", "ro", "r", "o"],
    ["わ", "ワ", "wa", "w", "a"],
    ["を", "ヲ", "wo", "w", "o"],
    ["ん", "ン", "n", "n", ""],
  ]),

  ...block("dakuten", true, [
    ["が", "ガ", "ga", "g", "a"],
    ["ぎ", "ギ", "gi", "g", "i"],
    ["ぐ", "グ", "gu", "g", "u"],
    ["げ", "ゲ", "ge", "g", "e"],
    ["ご", "ゴ", "go", "g", "o"],
    ["ざ", "ザ", "za", "z", "a"],
    ["じ", "ジ", "ji", "z", "i"],
    ["ず", "ズ", "zu", "z", "u"],
    ["ぜ", "ゼ", "ze", "z", "e"],
    ["ぞ", "ゾ", "zo", "z", "o"],
    ["だ", "ダ", "da", "d", "a"],
    ["で", "デ", "de", "d", "e"],
    ["ど", "ド", "do", "d", "o"],
    ["ば", "バ", "ba", "b", "a"],
    ["び", "ビ", "bi", "b", "i"],
    ["ぶ", "ブ", "bu", "b", "u"],
    ["べ", "ベ", "be", "b", "e"],
    ["ぼ", "ボ", "bo", "b", "o"],
  ]),

  // Ambiguous with じ/ず — see the `inDeck` note above.
  ...block("dakuten", false, [
    ["ぢ", "ヂ", "ji", "d", "i"],
    ["づ", "ヅ", "zu", "d", "u"],
  ]),

  ...block("handakuten", true, [
    ["ぱ", "パ", "pa", "p", "a"],
    ["ぴ", "ピ", "pi", "p", "i"],
    ["ぷ", "プ", "pu", "p", "u"],
    ["ぺ", "ペ", "pe", "p", "e"],
    ["ぽ", "ポ", "po", "p", "o"],
  ]),

  ...block("yoon", true, [
    ["きゃ", "キャ", "kya", "k", "a"],
    ["きゅ", "キュ", "kyu", "k", "u"],
    ["きょ", "キョ", "kyo", "k", "o"],
    ["しゃ", "シャ", "sha", "s", "a"],
    ["しゅ", "シュ", "shu", "s", "u"],
    ["しょ", "ショ", "sho", "s", "o"],
    ["ちゃ", "チャ", "cha", "t", "a"],
    ["ちゅ", "チュ", "chu", "t", "u"],
    ["ちょ", "チョ", "cho", "t", "o"],
    ["にゃ", "ニャ", "nya", "n", "a"],
    ["にゅ", "ニュ", "nyu", "n", "u"],
    ["にょ", "ニョ", "nyo", "n", "o"],
    ["ひゃ", "ヒャ", "hya", "h", "a"],
    ["ひゅ", "ヒュ", "hyu", "h", "u"],
    ["ひょ", "ヒョ", "hyo", "h", "o"],
    ["みゃ", "ミャ", "mya", "m", "a"],
    ["みゅ", "ミュ", "myu", "m", "u"],
    ["みょ", "ミョ", "myo", "m", "o"],
    ["りゃ", "リャ", "rya", "r", "a"],
    ["りゅ", "リュ", "ryu", "r", "u"],
    ["りょ", "リョ", "ryo", "r", "o"],
    ["ぎゃ", "ギャ", "gya", "g", "a"],
    ["ぎゅ", "ギュ", "gyu", "g", "u"],
    ["ぎょ", "ギョ", "gyo", "g", "o"],
    ["じゃ", "ジャ", "ja", "z", "a"],
    ["じゅ", "ジュ", "ju", "z", "u"],
    ["じょ", "ジョ", "jo", "z", "o"],
    ["びゃ", "ビャ", "bya", "b", "a"],
    ["びゅ", "ビュ", "byu", "b", "u"],
    ["びょ", "ビョ", "byo", "b", "o"],
    ["ぴゃ", "ピャ", "pya", "p", "a"],
    ["ぴゅ", "ピュ", "pyu", "p", "u"],
    ["ぴょ", "ピョ", "pyo", "p", "o"],
  ]),

  // Ambiguous with じゃ/じゅ/じょ.
  ...block("yoon", false, [
    ["ぢゃ", "ヂャ", "ja", "d", "a"],
    ["ぢゅ", "ヂュ", "ju", "d", "u"],
    ["ぢょ", "ヂョ", "jo", "d", "o"],
  ]),

  // Foreign sounds. Not part of the base deck, but common in real katakana text, so they must
  // convert: ファイル is `fairu`, not `fuairu`.
  ...block("extended", false, [
    ["ふぁ", "ファ", "fa", "f", "a"],
    ["ふぃ", "フィ", "fi", "f", "i"],
    ["ふぇ", "フェ", "fe", "f", "e"],
    ["ふぉ", "フォ", "fo", "f", "o"],
    ["ゔぁ", "ヴァ", "va", "v", "a"],
    ["ゔぃ", "ヴィ", "vi", "v", "i"],
    ["ゔ", "ヴ", "vu", "v", "u"],
    ["ゔぇ", "ヴェ", "ve", "v", "e"],
    ["ゔぉ", "ヴォ", "vo", "v", "o"],
    ["てぃ", "ティ", "ti", "t", "i"],
    ["とぅ", "トゥ", "tu", "t", "u"],
    ["でぃ", "ディ", "di", "d", "i"],
    ["どぅ", "ドゥ", "du", "d", "u"],
    ["しぇ", "シェ", "she", "s", "e"],
    ["じぇ", "ジェ", "je", "z", "e"],
    ["ちぇ", "チェ", "che", "t", "e"],
    ["うぃ", "ウィ", "wi", "w", "i"],
    ["うぇ", "ウェ", "we", "w", "e"],
    ["うぉ", "ウォ", "wo", "w", "o"],
  ]),
];

/** Kana that carry no reading of their own — the converter handles each as a special case. */
export const SOKUON = ["っ", "ッ"] as const;
export const SYLLABIC_N = ["ん", "ン"] as const;
export const LONG_VOWEL_MARK = "ー";

/** Every individual kana character, including the small kana that only appear inside combinations. */
export const KANA_CHARACTERS: ReadonlySet<string> = new Set([
  ...KANA.flatMap((kana) => [...kana.hiragana, ...kana.katakana]),
  ...SOKUON,
  LONG_VOWEL_MARK,
]);

/** The seeded practice deck: one card per kana per script. */
export const deckKana = (): readonly Kana[] => KANA.filter((kana) => kana.inDeck);

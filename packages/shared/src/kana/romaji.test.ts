import { describe, expect, it } from "vitest";
import { isKana, kanaToRomaji, unreadCharacters } from "./romaji";

describe("kanaToRomaji", () => {
  it.each([
    ["あいうえお", "aiueo"],
    ["かきくけこ", "kakikukeko"],
    ["こんにちは", "konnichiha"],
    ["ひらがな", "hiragana"],
    ["カタカナ", "katakana"],
  ])("transliterates %s to %s", (kana, romaji) => {
    expect(kanaToRomaji(kana)).toBe(romaji);
  });

  describe("combinations", () => {
    it.each([
      ["きゃ", "kya"],
      ["しゅ", "shu"],
      ["ちょ", "cho"],
      ["じゃ", "ja"],
      ["きょう", "kyou"],
      ["トウキョウ", "toukyou"],
    ])("matches %s as one unit rather than two kana", (kana, romaji) => {
      expect(kanaToRomaji(kana)).toBe(romaji);
    });
  });

  describe("っ (sokuon)", () => {
    it.each([
      ["がっこう", "gakkou"],
      ["きっぷ", "kippu"],
      ["ざっし", "zasshi"],
      ["ヨーロッパ", "yooroppa"],
    ])("doubles the following consonant in %s", (kana, romaji) => {
      expect(kanaToRomaji(kana)).toBe(romaji);
    });

    // Hepburn writes まっちゃ as matcha, not maccha.
    it("uses t before ch", () => {
      expect(kanaToRomaji("まっちゃ")).toBe("matcha");
    });

    it("does not crash on a trailing っ", () => {
      expect(kanaToRomaji("あっ")).toBe("a");
    });
  });

  describe("ん", () => {
    it.each([
      ["あんない", "annai"],
      ["しんぶん", "shinbun"],
    ])("stays plain n before a consonant in %s", (kana, romaji) => {
      expect(kanaToRomaji(kana)).toBe(romaji);
    });

    it.each([
      ["きんえん", "kin'en"],
      ["しんゆう", "shin'yuu"],
      ["たんい", "tan'i"],
    ])("becomes n' where n would be ambiguous in %s", (kana, romaji) => {
      expect(kanaToRomaji(kana)).toBe(romaji);
    });

    it("handles a trailing ん", () => {
      expect(kanaToRomaji("にほん")).toBe("nihon");
    });
  });

  describe("ー (long vowel mark)", () => {
    it.each([
      ["ラーメン", "raamen"],
      ["コーヒー", "koohii"],
      ["ケーキ", "keeki"],
    ])("repeats the preceding vowel in %s", (kana, romaji) => {
      expect(kanaToRomaji(kana)).toBe(romaji);
    });

    it("emits nothing when there is no preceding vowel", () => {
      expect(kanaToRomaji("ー")).toBe("");
    });
  });

  describe("transliteration, not pronunciation", () => {
    // The particle は is pronounced "wa" but written は. We transliterate what is written, so the
    // mapping stays predictable — see the japanese-content-model skill.
    it("leaves the particle は as ha", () => {
      expect(kanaToRomaji("わたしは")).toBe("watashiha");
    });

    it("does not collapse long vowels spelled with う", () => {
      expect(kanaToRomaji("おう")).toBe("ou");
    });

    it("does not collapse えい", () => {
      expect(kanaToRomaji("えいが")).toBe("eiga");
    });
  });

  describe("non-kana input", () => {
    it("passes kanji through untouched", () => {
      expect(kanaToRomaji("今日はあつい")).toBe("今日haatsui");
    });

    it("preserves punctuation and spacing", () => {
      expect(kanaToRomaji("はい、そう。")).toBe("hai、sou。");
    });

    it("returns an empty string for empty input", () => {
      expect(kanaToRomaji("")).toBe("");
    });
  });

  describe("foreign-sound combinations", () => {
    it.each([
      ["ファイル", "fairu"],
      ["ティー", "tii"],
      ["チェック", "chekku"],
    ])("converts %s", (kana, romaji) => {
      expect(kanaToRomaji(kana)).toBe(romaji);
    });
  });
});

describe("isKana", () => {
  it.each(["あ", "ア", "ん", "ン", "っ", "ッ", "ゃ", "ャ", "ー", "ぱ", "ヴ"])(
    "recognises %s",
    (character) => {
      expect(isKana(character)).toBe(true);
    },
  );

  it.each(["今", "日", "A", "1", "、", " "])("rejects %s", (character) => {
    expect(isKana(character)).toBe(false);
  });
});

describe("unreadCharacters", () => {
  it("finds kanji left without a reading", () => {
    expect(unreadCharacters("今日はあつい")).toEqual(["今", "日"]);
  });

  it("returns nothing for an all-kana reading", () => {
    expect(unreadCharacters("きょうはあついです")).toEqual([]);
  });

  it("ignores punctuation, spaces, latin and digits", () => {
    expect(unreadCharacters("はい、 OK 100%。")).toEqual([]);
  });

  it("reports each character once", () => {
    expect(unreadCharacters("日日日")).toEqual(["日"]);
  });
});

import { describe, expect, it } from "vitest";
import { deckKana, KANA } from "./table";

const countOf = (group: string) => deckKana().filter((kana) => kana.group === group).length;

describe("KANA", () => {
  it("has no duplicate hiragana or katakana", () => {
    const hiragana = KANA.map((kana) => kana.hiragana);
    const katakana = KANA.map((kana) => kana.katakana);

    expect(new Set(hiragana).size).toBe(hiragana.length);
    expect(new Set(katakana).size).toBe(katakana.length);
  });

  it("gives every row of the gojūon grid its five vowels, bar the known gaps", () => {
    const gojuon = KANA.filter((kana) => kana.group === "gojuon");
    const byRow = new Map<string, string[]>();
    for (const kana of gojuon) {
      byRow.set(kana.row, [...(byRow.get(kana.row) ?? []), kana.vowel]);
    }

    // や has no yi/ye and わ has no wi/wu/we in modern Japanese; ん has no vowel at all.
    expect(byRow.get("y")).toEqual(["a", "u", "o"]);
    expect(byRow.get("w")).toEqual(["a", "o"]);
    expect(byRow.get("n")).toEqual(["a", "i", "u", "e", "o", ""]);
    for (const row of ["", "k", "s", "t", "h", "m", "r"]) {
      expect(byRow.get(row)).toEqual(["a", "i", "u", "e", "o"]);
    }
  });

  it("covers the full set of yōon combinations", () => {
    const yoon = KANA.filter((kana) => kana.group === "yoon" && kana.inDeck);

    // 11 consonants that take small ya/yu/yo, three combinations each.
    expect(yoon).toHaveLength(33);
    expect(new Set(yoon.map((kana) => kana.row)).size).toBe(11);
  });
});

describe("deckKana", () => {
  it("excludes kana whose romaji is ambiguous with another kana", () => {
    // A `romaji_to_kana` prompt of "ji" could not be answered if both じ and ぢ were cards.
    const deck = deckKana().map((kana) => kana.hiragana);

    expect(deck).toContain("じ");
    expect(deck).not.toContain("ぢ");
    expect(deck).not.toContain("づ");
  });

  it("excludes the foreign-sound combinations, which are not part of the base set", () => {
    expect(deckKana().every((kana) => kana.group !== "extended")).toBe(true);
  });

  /**
   * Careful about what this proves. Each row here becomes **two** seeded entries, one per script, so
   * unique romaji across rows means `(script, romaji)` identifies a card — not that a romaji alone
   * does. The prompt therefore has to carry the script; the seed-level test lives in the server's
   * `db.test.ts`, and an earlier version of this test overclaimed by naming that guarantee.
   */
  it("gives every deck kana a unique romaji, so (script, romaji) identifies a card", () => {
    const romaji = deckKana().map((kana) => kana.romaji);

    expect(new Set(romaji).size).toBe(romaji.length);
  });

  it("covers the base set: 46 gojūon, 18 dakuten, 5 handakuten, 33 yōon", () => {
    expect(countOf("gojuon")).toBe(46);
    expect(countOf("dakuten")).toBe(18);
    expect(countOf("handakuten")).toBe(5);
    expect(countOf("yoon")).toBe(33);
    expect(deckKana()).toHaveLength(102);
  });
});

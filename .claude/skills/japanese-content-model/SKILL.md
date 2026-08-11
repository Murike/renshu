---
name: japanese-content-model
description: How Japanese content is represented — segments, furigana, derived readings, romaji, and the focus range. Load when touching entry creation/editing, the segment editor, kana conversion, or anything that reads or writes an entry's text.
---

# Japanese content model

The rules below are invariants, not suggestions. They are enforced in `@renshu/shared` and tested
there. Breaking one produces data that is silently wrong — a reading that doesn't match the text,
a focus that points at the wrong word after a merge.

Background and reasoning: [ADR 0002](../../../docs/decisions/0002-furigana-as-mergeable-segments.md).

## Segments

An entry's text is an ordered list of segments. Each carries text; each _may_ carry a reading.

```ts
segments: [
  { text: "今日", reading: "きょう" }, // merged span — one reading over two characters
  { text: "は" }, // already kana, no reading needed
  { text: "暑", reading: "あつ" },
  { text: "い" },
];
```

The editor produces one segment per **grapheme** (`Intl.Segmenter` with `'ja'` and
`granularity: 'grapheme'` — not `split('')`, which breaks surrogate pairs and combining marks),
then the user merges adjacent segments into spans.

### Invariants

| Invariant                                                     | Consequence if broken                                           |
| ------------------------------------------------------------- | --------------------------------------------------------------- |
| `sourceText === segments.map(s => s.text).join('')`           | The stored text and its readings describe different strings     |
| `reading === segments.map(s => s.reading ?? s.text).join('')` | Romaji and the `romaji_to_kana` prompt go wrong                 |
| `romaji === kanaToRomaji(reading)`                            | Same, one step later                                            |
| Focus is `[focusStart, focusEnd)` over **segment indices**    | Merging shifts character offsets; the focus would silently move |

`reading` and `romaji` are **derived and then stored**. Derive them in `shared` so the browser's
live preview and the server's stored value cannot disagree. Never let the client post a reading the
server didn't recompute.

## Never detect kanji

There is no "is this a kanji, does it need furigana" logic anywhere in the write path. That is the
entire point of the model — the user decides, symbol by symbol.

`isKana()` exists, and has exactly one legitimate use: after deriving a reading, if it still
contains non-kana characters, attach a **warning** to the response. Warn, store anyway, never
reject. An incomplete entry is the user's prerogative.

## Romaji

`kanaToRomaji()` in `packages/shared/src/kana/` is greedy longest-match against the canonical kana
table, plus the rules a table can't express:

| Input        | Output       | Rule                                                                                                    |
| ------------ | ------------ | ------------------------------------------------------------------------------------------------------- |
| `きゃ`       | `kya`        | Yōon matched before the base kana — always try 2 characters first                                       |
| `がっこう`   | `gakkou`     | `っ`/`ッ` doubles the _following_ consonant                                                             |
| `あんない`   | `annai`      | `ん` before a consonant is plain `n` — `annai` has only one reading                                    |
| `きんえん`   | `kin'en`     | `n'` only where `n` would be ambiguous: before a vowel or `y`, `kinen` could be きねん                 |
| `まっちゃ`   | `matcha`     | `っ` before `ch` gives `t`, not `c` — Hepburn writes matcha, not maccha                                 |
| `ラーメン`   | `raamen`     | `ー` repeats the preceding vowel                                                                        |
| `こんにちは` | `konnichiha` | Transliteration, not pronunciation — particle `は` stays `ha`                                           |

That last row matters: this converts **kana to romaji**, it does not transcribe speech. `おう` stays
`ou`, `えい` stays `ei`, and the particle `は` stays `ha`. The user is learning to read kana, and a
round trip has to be predictable.

A trailing `っ` and any unknown character pass through unchanged rather than throwing.

## The kana table

`packages/shared/src/kana/table.ts` is the single source for the seeded deck, for
`kanaToRomaji()`, and for `isKana()`. Adding a kana means adding one row — never patch the
converter and the seed separately.

One field needs explaining: **`inDeck`** decides whether a row becomes a seeded practice card, and
it is false in two cases. ぢ/づ and ぢゃ/ぢゅ/ぢょ share their romaji with じ/ず and じゃ/じゅ/じょ,
so a `romaji_to_kana` prompt of `ji` would have two right answers and no way to tell which was
wanted. The `extended` group (ファ, ティ, ジェ …) covers foreign sounds that are not part of the base
set the deck promises. Both still need rows, because real pasted text contains them and has to
convert — つづく is `tsuzuku`, ファイル is `fairu`. A test asserts every deck kana has unique romaji.

## Focus

One focus per entry (ADR 0002). `focusText` is denormalised from the range for display and search;
recompute it whenever segments or the range change — never trust an incoming `focusText`.

Registering the same sentence twice with different focuses is the supported way to drill two
targets. That is intended, not a workaround.

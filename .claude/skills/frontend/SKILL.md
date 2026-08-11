---
name: frontend
description: Vue 3 conventions for the SPA, the API client, Japanese text rendering, and the segment editor's contract. Load when touching packages/web.
---

# Frontend

Vue 3 with `<script setup lang="ts">`, Vite, vue-router. No store library in v1 — composables plus
a typed API client are enough at this size. If you reach for Pinia, write an ADR saying what
composables couldn't do.

## Structure

```
packages/web/src/
  api/           typed fetch client; every response validated with a shared Zod schema
  components/    PascalCase.vue
  composables/   useX.ts
  views/         route-level components
  router.ts
```

## Rules

- **No business rules in the web app.** Readings, romaji, weighting, mode eligibility — all of it
  comes from `@renshu/shared` or the server. A rule implemented twice is a rule that will disagree
  with itself.
- **Validate responses** with the shared schemas. Trusting the server's shape is how a rename turns
  into a blank screen instead of an error.
- Props and emits are typed with `defineProps<T>()` / `defineEmits<T>()` — no runtime-only
  declarations.
- Keep components under ~200 lines. Beyond that, extract a composable rather than adding a section.

## Rendering Japanese

Use real `<ruby>` markup for furigana, not absolutely-positioned spans:

```html
<ruby>今日<rt>きょう</rt></ruby
>は<ruby>暑<rt>あつ</rt></ruby
>い
```

It's what the element is for, it survives copy-paste, and screen readers handle it.

Prompts must **not** leak the answer. In `focus_meaning` the sentence is shown _without_ furigana
on the focus — reading it is part of the exercise. Check every new prompt view for this.

Japanese text needs a bigger font size than Latin text at the same visual weight; kanji at 14px is
unreadable. Prompt text should be large.

## The segment editor

The one genuinely complex component (`components/SegmentEditor.vue`). Its contract:

1. Paste → split into one chip per **grapheme** via `Intl.Segmenter('ja', {granularity:'grapheme'})`.
   Never `split('')`.
2. Each chip has a reading input; empty means "no reading", not empty string.
3. Selecting **adjacent** chips and merging produces one chip carrying one reading (今日 → きょう).
   Merged chips can be split back. Non-adjacent selections cannot merge.
4. A separate pass selects the **focus range** over the same chips — contiguous, at least one chip.
5. The live preview renders the ruby text plus derived romaji, and shows a non-blocking warning when
   the derived reading still contains non-kana.

Derivations in the preview call the same `@renshu/shared` functions the server uses. That is the
whole reason `shared` is runtime-agnostic — see the `japanese-content-model` skill.

## Exercise UI

Prompt → **Reveal** → three grade buttons. Grading is only possible after revealing; make that
impossible in the UI, not merely discouraged.

The three buttons are equals — three deliberate choices, not "correct" plus two apologies. `partial`
is the most common honest answer and should be as easy to hit as `success`.

Keyboard: space to reveal, `1`/`2`/`3` to grade. Drilling is repetitive; a mouse round trip per card
is the difference between using this daily and not.
